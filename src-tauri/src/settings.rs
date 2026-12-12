//! `settings.json`: the frontend owns its content, this module only reads and writes it safely.

use std::fs;
use std::io::ErrorKind;
use std::path::Path;

/// Contents of the file, or `None` when there is none yet.
pub fn load(file: &Path) -> Result<Option<String>, String> {
    match fs::read(file) {
        // Invalid UTF-8 is handed over as is: the frontend reports it as unreadable.
        // Some Windows editors add a byte order mark, which JSON parsers reject.
        Ok(bytes) => Ok(Some(
            String::from_utf8_lossy(&bytes)
                .trim_start_matches('\u{feff}')
                .to_owned(),
        )),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(format!("cannot read {}: {error}", file.display())),
    }
}

fn is_json_object(contents: &str) -> bool {
    matches!(
        serde_json::from_str::<serde_json::Value>(contents),
        Ok(serde_json::Value::Object(_))
    )
}

/// Replaces the file atomically. An unreadable existing file is kept as `settings.invalid.json`.
pub fn save(file: &Path, contents: &str) -> Result<(), String> {
    if !is_json_object(contents) {
        return Err("settings must be a JSON object".into());
    }
    let fail = |error: std::io::Error| format!("cannot write {}: {error}", file.display());
    if let Some(folder) = file.parent() {
        fs::create_dir_all(folder).map_err(fail)?;
    }
    if load(file)?.is_some_and(|previous| !is_json_object(&previous)) {
        fs::rename(file, file.with_extension("invalid.json")).map_err(fail)?;
    }
    let temporary = file.with_extension("json.tmp");
    fs::write(&temporary, contents).map_err(fail)?;
    fs::rename(&temporary, file).map_err(fail)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;

    #[test]
    fn saves_then_loads() {
        let root = TempDir::new("settings-roundtrip");
        let file = root.path().join("config").join("settings.json");
        assert_eq!(load(&file).unwrap(), None);
        save(&file, r#"{"skin":"parchment"}"#).unwrap();
        save(&file, r#"{"skin":"fantasy"}"#).unwrap();
        assert_eq!(load(&file).unwrap().unwrap(), r#"{"skin":"fantasy"}"#);
        assert!(!file.with_extension("json.tmp").exists());
    }

    #[test]
    fn ignores_a_byte_order_mark() {
        let root = TempDir::new("settings-bom");
        let file = root.path().join("settings.json");
        fs::write(&file, "\u{feff}{}").unwrap();
        assert_eq!(load(&file).unwrap().unwrap(), "{}");
    }

    #[test]
    fn keeps_an_unreadable_file_aside() {
        let root = TempDir::new("settings-corrupt");
        let file = root.path().join("settings.json");
        fs::write(&file, "{ broken").unwrap();
        save(&file, "{}").unwrap();
        assert_eq!(
            fs::read_to_string(root.path().join("settings.invalid.json")).unwrap(),
            "{ broken"
        );
    }

    #[test]
    fn refuses_anything_but_an_object() {
        let root = TempDir::new("settings-shape");
        let file = root.path().join("settings.json");
        assert!(save(&file, "[1]").is_err());
        assert!(save(&file, "nope").is_err());
        assert!(!file.exists());
    }
}
