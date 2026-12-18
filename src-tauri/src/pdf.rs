//! PDF sheets the player picks in a native dialog (ADR-044): the page gets the name and the bytes
//! of the file, never a path, and checks nothing but what it shows.

use std::fs::File;
use std::io::Read;
use std::path::Path;

use tauri::ipc::Response;
use tauri::WebviewWindow;

use crate::files::{dialog, Filter};

/// A character sheet is a few megabytes; 16 MB already takes some 740 MB in the webview (spike
/// 0.3). Low enough to be read at once, far above any sheet.
pub const MAX_BYTES: u64 = 64 * 1024 * 1024;

/// PDF 1.7 (ISO 32000-1, 7.5.2) accepts junk before the header, within the first kilobyte.
const HEADER_WINDOW: usize = 1024;

/// `tooLarge` or `notPdf` for what cannot be a PDF: the name of a file proves nothing.
pub fn check_pdf(bytes: &[u8]) -> Result<(), &'static str> {
    if bytes.len() as u64 > MAX_BYTES {
        return Err("tooLarge");
    }
    let head = &bytes[..bytes.len().min(HEADER_WINDOW + 5)];
    if !head.windows(5).any(|window| window == b"%PDF-") {
        return Err("notPdf");
    }
    Ok(())
}

/// Read what a file holds if it is a PDF: `tooLarge`, `notPdf` or `unreadable` otherwise.
fn read_pdf(path: &Path) -> Result<Vec<u8>, &'static str> {
    let file = File::open(path).map_err(|_| "unreadable")?;
    let mut bytes = Vec::new();
    // Bounded while reading: the size of a file can change, or not be known.
    file.take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "unreadable")?;
    check_pdf(&bytes)?;
    Ok(bytes)
}

/// What crosses to the page: the length of the name (4 bytes, big-endian), the name, then the
/// file. One binary message, where JSON would turn each byte into a number.
pub fn frame(name: &str, bytes: &[u8]) -> Vec<u8> {
    let name = name.as_bytes();
    let mut framed = Vec::with_capacity(4 + name.len() + bytes.len());
    framed.extend_from_slice(&(name.len() as u32).to_be_bytes());
    framed.extend_from_slice(name);
    framed.extend_from_slice(bytes);
    framed
}

/// An empty answer when the dialog is closed without a choice.
// Async, as the other dialogs: a blocking dialog must stay off the main thread.
#[tauri::command(async)]
pub fn pick_pdf(
    window: WebviewWindow,
    title: String,
    filters: Vec<Filter>,
) -> Result<Response, String> {
    let Some(picked) = dialog(&window, title, &filters).blocking_pick_file() else {
        return Ok(Response::new(Vec::new()));
    };
    let path = picked.into_path().map_err(|_| "unreadable")?;
    Ok(Response::new(load(&path)?))
}

/// What the page receives for a file: its name, then its bytes.
pub fn load(path: &Path) -> Result<Vec<u8>, &'static str> {
    let name = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(frame(&name, &read_pdf(path)?))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;
    use std::fs;

    fn read(folder: &TempDir, bytes: &[u8]) -> Result<Vec<u8>, &'static str> {
        let path = folder.path().join("sheet.pdf");
        fs::write(&path, bytes).unwrap();
        read_pdf(&path)
    }

    #[test]
    fn reads_a_pdf_even_with_junk_before_its_header() {
        let folder = TempDir::new("pdf-read");
        let plain = b"%PDF-1.7\n%%EOF";
        assert_eq!(read(&folder, plain).unwrap(), plain);
        let mut junk = vec![b' '; 1000];
        junk.extend_from_slice(plain);
        assert_eq!(read(&folder, &junk).unwrap(), junk);
    }

    #[test]
    fn refuses_what_is_not_a_pdf() {
        let folder = TempDir::new("pdf-refuse");
        assert_eq!(read(&folder, b"").unwrap_err(), "notPdf");
        assert_eq!(read(&folder, b"\x89PNG\r\n\x1a\n").unwrap_err(), "notPdf");
        // The header, but too far in.
        let mut late = vec![b' '; 2000];
        late.extend_from_slice(b"%PDF-1.7");
        assert_eq!(read(&folder, &late).unwrap_err(), "notPdf");
        assert_eq!(
            read_pdf(&folder.path().join("missing.pdf")).unwrap_err(),
            "unreadable"
        );
    }

    #[test]
    fn refuses_a_file_beyond_the_limit() {
        let folder = TempDir::new("pdf-size");
        let limit = MAX_BYTES as usize;
        let mut file = b"%PDF-1.7".to_vec();
        file.resize(limit, b' ');
        assert_eq!(read(&folder, &file).unwrap().len(), limit);
        file.push(b' ');
        assert_eq!(read(&folder, &file).unwrap_err(), "tooLarge");
    }

    #[test]
    fn loads_the_name_of_the_file_and_its_bytes() {
        let folder = TempDir::new("pdf-load");
        let path = folder.path().join("Élodie.pdf");
        fs::write(&path, b"%PDF-1.7").unwrap();
        assert_eq!(load(&path).unwrap(), frame("Élodie.pdf", b"%PDF-1.7"));
        assert_eq!(
            load(&folder.path().join("none.pdf")).unwrap_err(),
            "unreadable"
        );
    }

    #[test]
    fn frames_the_name_before_the_file() {
        let framed = frame("Élodie.pdf", b"%PDF-");
        let name = "Élodie.pdf".as_bytes();
        assert_eq!(framed[..4], (name.len() as u32).to_be_bytes());
        assert_eq!(&framed[4..4 + name.len()], name);
        assert_eq!(&framed[4 + name.len()..], b"%PDF-");
    }
}
