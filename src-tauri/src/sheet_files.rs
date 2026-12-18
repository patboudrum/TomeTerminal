//! The PDFs of the template library, kept in `sheets/` of the data folder (ADR-045). The page
//! sends the bytes it already holds and names the copy; it never names a path. Nothing here
//! knows which template a file belongs to: the library database does.

use std::fs::{self, File, OpenOptions};
use std::io::{ErrorKind, Read, Write};

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::State;

use crate::paths::Paths;
use crate::pdf::{check_pdf, frame, MAX_BYTES};

/// Writes a PDF as `sheets/<file>.pdf`, never over an existing one, and leaves nothing of a copy
/// that fails.
pub fn keep(paths: &Paths, file: &str, bytes: &[u8]) -> Result<(), String> {
    let target = paths.sheet_file(file)?;
    check_pdf(bytes).map_err(String::from)?;
    let folder = target.parent().ok_or("sheet without a folder")?;
    fs::create_dir_all(folder)
        .map_err(|error| format!("cannot create {}: {error}", folder.display()))?;
    let mut copy = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&target)
        .map_err(|error| format!("cannot write {}: {error}", target.display()))?;
    copy.write_all(bytes)
        .and_then(|()| copy.sync_all())
        .map_err(|error| {
            let _ = fs::remove_file(&target);
            format!("cannot write {}: {error}", target.display())
        })
}

/// What `pick_pdf` sends, with no name: `missing` for a file that is gone.
pub fn read(paths: &Paths, file: &str) -> Result<Vec<u8>, String> {
    let source = paths.sheet_file(file)?;
    let opened = File::open(&source).map_err(|error| match error.kind() {
        ErrorKind::NotFound => "missing".to_string(),
        _ => format!("cannot read {}: {error}", source.display()),
    })?;
    let mut bytes = Vec::new();
    opened
        .take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("cannot read {}: {error}", source.display()))?;
    check_pdf(&bytes).map_err(String::from)?;
    Ok(frame("", &bytes))
}

/// Erases PDFs for good. A file already gone is not an error; the others are erased all the same.
pub fn erase(paths: &Paths, files: &[String]) -> Result<(), String> {
    let mut failure = None;
    for file in files {
        let path = paths.sheet_file(file)?;
        match fs::remove_file(&path) {
            Ok(()) => {}
            Err(error) if error.kind() == ErrorKind::NotFound => {}
            Err(error) => failure = Some(format!("cannot delete {}: {error}", path.display())),
        }
    }
    failure.map_or(Ok(()), Err)
}

/// The bytes travel as the raw body of the call, the name of the copy in the `file` header.
// Async, as the other file commands: a copy must stay off the main thread.
#[tauri::command(async)]
pub fn keep_sheet(paths: State<'_, Paths>, request: Request<'_>) -> Result<(), String> {
    let file = request
        .headers()
        .get("file")
        .and_then(|value| value.to_str().ok())
        .ok_or("no file name")?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("the PDF must be sent as raw bytes".into());
    };
    keep(&paths, file, bytes)
}

#[tauri::command(async)]
pub fn read_sheet(paths: State<'_, Paths>, file: String) -> Result<Response, String> {
    read(&paths, &file).map(Response::new)
}

#[tauri::command(async)]
pub fn erase_sheets(paths: State<'_, Paths>, files: Vec<String>) -> Result<(), String> {
    erase(&paths, &files)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;

    const PDF: &[u8] = b"%PDF-1.7\n%%EOF";

    fn setup(name: &str) -> (TempDir, Paths) {
        let root = TempDir::new(name);
        let paths = Paths::new(root.path().join("config"), root.path().join("data"));
        (root, paths)
    }

    #[test]
    fn keeps_a_pdf_and_reads_it_back_framed_without_a_name() {
        let (root, paths) = setup("sheet-keep");
        keep(&paths, "abc-1", PDF).unwrap();
        assert_eq!(
            fs::read(root.path().join("data/sheets/abc-1.pdf")).unwrap(),
            PDF
        );
        assert_eq!(read(&paths, "abc-1").unwrap(), frame("", PDF));
    }

    #[test]
    fn never_overwrites_a_kept_pdf() {
        let (_root, paths) = setup("sheet-twice");
        keep(&paths, "a", PDF).unwrap();
        assert!(keep(&paths, "a", b"%PDF-1.4 other").is_err());
        assert_eq!(read(&paths, "a").unwrap(), frame("", PDF));
    }

    #[test]
    fn refuses_what_is_not_a_pdf_and_writes_nothing() {
        let (root, paths) = setup("sheet-refuse");
        assert_eq!(keep(&paths, "a", b"\x89PNG").unwrap_err(), "notPdf");
        assert!(!root.path().join("data/sheets/a.pdf").exists());
    }

    #[test]
    fn file_names_cannot_leave_the_sheets_folder() {
        let (_root, paths) = setup("sheet-names");
        for file in [
            "",
            "..",
            "../x",
            "a/b",
            "a\\b",
            "A",
            "a.b",
            "-a",
            &"a".repeat(65),
        ] {
            assert!(keep(&paths, file, PDF).is_err(), "{file:?}");
            assert!(read(&paths, file).is_err(), "{file:?}");
            assert!(erase(&paths, &[file.to_string()]).is_err(), "{file:?}");
        }
    }

    #[test]
    fn a_missing_file_is_named_and_erasing_it_is_not_an_error() {
        let (_root, paths) = setup("sheet-missing");
        assert_eq!(read(&paths, "none").unwrap_err(), "missing");
        erase(&paths, &["none".to_string()]).unwrap();
    }

    #[test]
    fn erases_the_files_it_is_given_and_no_other() {
        let (_root, paths) = setup("sheet-erase");
        for file in ["a", "b", "c"] {
            keep(&paths, file, PDF).unwrap();
        }
        erase(
            &paths,
            &["a".to_string(), "b".to_string(), "gone".to_string()],
        )
        .unwrap();
        assert_eq!(read(&paths, "a").unwrap_err(), "missing");
        assert_eq!(read(&paths, "b").unwrap_err(), "missing");
        assert!(read(&paths, "c").is_ok());
    }
}
