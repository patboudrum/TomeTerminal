//! The data folder, as shown and chosen on the settings screen. The dialog is opened from Rust,
//! so the webview gets no file-system or dialog permission of its own.

use std::fs;
use std::path::Path;

use serde::Serialize;
use tauri::{State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use crate::paths::Paths;

#[derive(Serialize)]
pub struct DataFolder {
    /// `None` when the configured folder is missing or the settings are unreadable.
    current: Option<String>,
    standard: String,
}

#[tauri::command]
pub fn data_folder(paths: State<'_, Paths>) -> DataFolder {
    DataFolder {
        current: paths.data_dir().ok().map(|dir| dir.display().to_string()),
        standard: paths.default_data_dir().display().to_string(),
    }
}

/// Asks the player for a folder; `None` when the dialog is cancelled. The frontend saves it.
#[tauri::command(async)]
pub fn choose_data_folder(window: WebviewWindow, title: String) -> Result<Option<String>, String> {
    let picked = window
        .dialog()
        .file()
        .set_title(title)
        .set_parent(&window)
        .blocking_pick_folder();
    let Some(picked) = picked else {
        return Ok(None);
    };
    let folder = picked.into_path().map_err(|error| error.to_string())?;
    ensure_writable(&folder)?;
    folder
        .into_os_string()
        .into_string()
        .map(Some)
        .map_err(|_| "the folder name is not valid Unicode".into())
}

fn ensure_writable(folder: &Path) -> Result<(), String> {
    let probe = folder.join(".tome-terminal-write-test");
    fs::write(&probe, b"")
        .and_then(|()| fs::remove_file(&probe))
        .map_err(|error| format!("cannot write in {}: {error}", folder.display()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;

    #[test]
    fn a_writable_folder_is_accepted_and_left_empty() {
        let root = TempDir::new("folder-writable");
        ensure_writable(root.path()).unwrap();
        assert_eq!(fs::read_dir(root.path()).unwrap().count(), 0);
    }

    #[test]
    fn a_folder_that_cannot_be_written_is_refused() {
        let root = TempDir::new("folder-refused");
        assert!(ensure_writable(&root.path().join("absent")).is_err());
    }
}
