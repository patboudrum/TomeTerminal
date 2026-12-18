//! Files the player picks to import from or export to, in a native dialog: the page gets the
//! contents and the name of a file, never a path.

use std::fs::{self, File};
use std::io::Read;
use std::path::Path;

use serde::{Deserialize, Serialize};
use tauri::ipc::{InvokeBody, Request};
use tauri::WebviewWindow;
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder};

use crate::pdf::check_pdf;

/// Far above any table file, and low enough to be read at once.
const MAX_IMPORT_BYTES: u64 = 5 * 1024 * 1024;
const TOO_LARGE: &str = "tooLarge";

/// What Windows-1252 puts from 0x80 to 0x9F; elsewhere it follows Unicode.
const WINDOWS_1252: [char; 32] = [
    '€', '\u{81}', '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', '\u{8d}', 'Ž', '\u{8f}',
    '\u{90}', '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', '\u{9d}', 'ž', 'Ÿ',
];

#[derive(Deserialize)]
pub struct Filter {
    name: String,
    extensions: Vec<String>,
}

#[derive(Serialize)]
pub struct PickedFile {
    name: String,
    contents: String,
}

pub fn dialog(
    window: &WebviewWindow,
    title: String,
    filters: &[Filter],
) -> FileDialogBuilder<tauri::Wry> {
    let mut dialog = window.dialog().file().set_title(title).set_parent(window);
    for filter in filters {
        let extensions: Vec<&str> = filter.extensions.iter().map(String::as_str).collect();
        dialog = dialog.add_filter(&filter.name, &extensions);
    }
    dialog
}

/// UTF-8, or else Windows-1252: what spreadsheets still write on Windows.
fn decode(bytes: Vec<u8>) -> String {
    String::from_utf8(bytes).unwrap_or_else(|error| {
        error
            .into_bytes()
            .into_iter()
            .map(|byte| match byte {
                0x80..=0x9f => WINDOWS_1252[usize::from(byte - 0x80)],
                _ => char::from(byte),
            })
            .collect()
    })
}

fn read_text(path: &Path) -> Result<String, String> {
    let file = File::open(path).map_err(|error| error.to_string())?;
    let mut bytes = Vec::new();
    // Bounded while reading: the size of a file can change, or not be known.
    file.take(MAX_IMPORT_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    if bytes.len() as u64 > MAX_IMPORT_BYTES {
        return Err(TOO_LARGE.into());
    }
    Ok(decode(bytes))
}

// Async, as the folder dialog: a blocking dialog must stay off the main thread.
#[tauri::command(async)]
pub fn import_file(
    window: WebviewWindow,
    title: String,
    filters: Vec<Filter>,
) -> Result<Option<PickedFile>, String> {
    let Some(picked) = dialog(&window, title, &filters).blocking_pick_file() else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|error| error.to_string())?;
    let name = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(Some(PickedFile {
        name,
        contents: read_text(&path)?,
    }))
}

#[tauri::command(async)]
pub fn export_file(
    window: WebviewWindow,
    title: String,
    file_name: String,
    filters: Vec<Filter>,
    contents: String,
) -> Result<bool, String> {
    let picked = dialog(&window, title, &filters)
        .set_file_name(file_name)
        .blocking_save_file();
    let Some(picked) = picked else {
        return Ok(false);
    };
    let path = picked.into_path().map_err(|error| error.to_string())?;
    fs::write(path, contents).map_err(|error| error.to_string())?;
    Ok(true)
}

/// Header values travel as ASCII: the page sends them percent-encoded (UTF-8), this reads them.
fn unescape(text: &str) -> Result<String, String> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' {
            let digits = text
                .get(index + 1..index + 3)
                .and_then(|pair| u8::from_str_radix(pair, 16).ok())
                .ok_or("bad escape in a header")?;
            out.push(digits);
            index += 3;
        } else {
            out.push(bytes[index]);
            index += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "a header is not text".to_string())
}

fn header(request: &Request<'_>, name: &str) -> Result<String, String> {
    let value = request
        .headers()
        .get(name)
        .and_then(|value| value.to_str().ok())
        .ok_or_else(|| format!("no {name} header"))?;
    unescape(value)
}

/// Saves a PDF the page made (a sheet written flat to be printed): the bytes are the raw body of
/// the call, the title of the dialog and the suggested name are headers. False when the player
/// gives up. The page never names a path.
#[tauri::command(async)]
pub fn export_pdf(window: WebviewWindow, request: Request<'_>) -> Result<bool, String> {
    let title = header(&request, "title")?;
    let file_name = header(&request, "file-name")?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("the PDF must be sent as raw bytes".into());
    };
    check_pdf(bytes).map_err(String::from)?;
    let filters = [Filter {
        name: "PDF".into(),
        extensions: vec!["pdf".into()],
    }];
    let picked = dialog(&window, title, &filters)
        .set_file_name(file_name)
        .blocking_save_file();
    let Some(picked) = picked else {
        return Ok(false);
    };
    let path = picked.into_path().map_err(|error| error.to_string())?;
    fs::write(path, bytes).map_err(|error| error.to_string())?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;

    fn written(folder: &TempDir, bytes: &[u8]) -> Result<String, String> {
        let path = folder.path().join("file.csv");
        fs::write(&path, bytes).unwrap();
        read_text(&path)
    }

    #[test]
    fn reads_percent_encoded_headers() {
        assert_eq!(unescape("plain.pdf").unwrap(), "plain.pdf");
        assert_eq!(
            unescape("%C3%89lodie%20%E2%80%94%20fiche.pdf").unwrap(),
            "Élodie — fiche.pdf"
        );
        assert!(unescape("%zz").is_err());
        assert!(unescape("abc%4").is_err());
        assert!(unescape("%FF").is_err());
    }

    #[test]
    fn reads_utf8_and_windows_1252() {
        let folder = TempDir::new("import-encodings");
        assert_eq!(written(&folder, "Été".as_bytes()).unwrap(), "Été");
        assert_eq!(written(&folder, b"\xc9t\xe9 \x96 \x9c").unwrap(), "Été – œ");
    }

    #[test]
    fn refuses_a_file_beyond_the_limit() {
        let folder = TempDir::new("import-size");
        let limit = MAX_IMPORT_BYTES as usize;
        assert_eq!(written(&folder, &vec![b'a'; limit]).unwrap().len(), limit);
        assert_eq!(
            written(&folder, &vec![b'a'; limit + 1]).unwrap_err(),
            TOO_LARGE
        );
    }
}
