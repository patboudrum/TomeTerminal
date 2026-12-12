//! Where the application reads and writes: `settings.json` in the configuration directory,
//! campaigns in the data directory, which the settings may move (`dataDir`).

use std::path::{Path, PathBuf};

pub struct Paths {
    config_dir: PathBuf,
    default_data_dir: PathBuf,
}

impl Paths {
    pub fn new(config_dir: PathBuf, default_data_dir: PathBuf) -> Self {
        Self {
            config_dir,
            default_data_dir,
        }
    }

    pub fn default_data_dir(&self) -> &Path {
        &self.default_data_dir
    }

    pub fn settings_file(&self) -> PathBuf {
        self.config_dir.join("settings.json")
    }

    /// The configured data directory, else the default one.
    ///
    /// A configured directory must already exist: creating it (say, on a drive that is not
    /// mounted) would silently show the player an empty library.
    pub fn data_dir(&self) -> Result<PathBuf, String> {
        let Some(contents) = crate::settings::load(&self.settings_file())? else {
            return Ok(self.default_data_dir.clone());
        };
        let settings: serde_json::Value = serde_json::from_str(&contents)
            .map_err(|error| format!("unreadable settings: {error}"))?;
        match settings.get("dataDir") {
            None | Some(serde_json::Value::Null) => Ok(self.default_data_dir.clone()),
            Some(serde_json::Value::String(dir)) => {
                let dir = PathBuf::from(dir);
                if dir.is_absolute() && dir.is_dir() {
                    Ok(dir)
                } else {
                    Err(format!("data directory not found: {}", dir.display()))
                }
            }
            Some(_) => Err("unreadable settings: dataDir is not a path".into()),
        }
    }

    /// Database file of a campaign, or the library (what belongs to no campaign) for `None`.
    pub fn database(&self, campaign: Option<&str>) -> Result<PathBuf, String> {
        match campaign {
            Some(id) => self.campaign_database(id),
            None => Ok(self.data_dir()?.join("library.sqlite")),
        }
    }

    /// Database file of a campaign (ADR-004: one folder and one SQLite file per campaign).
    fn campaign_database(&self, id: &str) -> Result<PathBuf, String> {
        // The identifier becomes a folder name: nothing that could leave `campaigns/`.
        let valid = !id.is_empty()
            && id.len() <= 64
            && id
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
        if !valid {
            return Err(format!("invalid campaign identifier: {id:?}"));
        }
        Ok(self
            .data_dir()?
            .join("campaigns")
            .join(id)
            .join("campaign.sqlite"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;
    use std::fs;

    fn paths(root: &TempDir) -> Paths {
        Paths::new(root.path().join("config"), root.path().join("data"))
    }

    fn write_settings(paths: &Paths, contents: &str) {
        fs::create_dir_all(paths.settings_file().parent().unwrap()).unwrap();
        fs::write(paths.settings_file(), contents).unwrap();
    }

    #[test]
    fn data_dir_defaults_without_settings_or_without_the_key() {
        let root = TempDir::new("paths-default");
        let paths = paths(&root);
        assert_eq!(paths.data_dir().unwrap(), root.path().join("data"));
        write_settings(&paths, r#"{"skin":"parchment","dataDir":null}"#);
        assert_eq!(paths.data_dir().unwrap(), root.path().join("data"));
    }

    #[test]
    fn data_dir_follows_an_existing_configured_folder() {
        let root = TempDir::new("paths-custom");
        let paths = paths(&root);
        let custom = root.path().join("synced");
        fs::create_dir_all(&custom).unwrap();
        write_settings(
            &paths,
            &serde_json::json!({ "dataDir": custom }).to_string(),
        );
        assert!(paths.database(Some("abc")).unwrap().starts_with(&custom));
    }

    #[test]
    fn a_missing_or_relative_data_dir_is_an_error() {
        let root = TempDir::new("paths-missing");
        let paths = paths(&root);
        let missing = root.path().join("unmounted");
        write_settings(
            &paths,
            &serde_json::json!({ "dataDir": missing }).to_string(),
        );
        assert!(paths.data_dir().is_err());
        assert!(!missing.exists());
        write_settings(&paths, r#"{"dataDir":"relative/folder"}"#);
        assert!(paths.data_dir().is_err());
    }

    #[test]
    fn unreadable_settings_do_not_fall_back_to_the_default_folder() {
        let root = TempDir::new("paths-corrupt");
        let paths = paths(&root);
        write_settings(&paths, "{ not json");
        assert!(paths.data_dir().is_err());
    }

    #[test]
    fn the_library_sits_at_the_root_of_the_data_folder() {
        let root = TempDir::new("paths-library");
        let paths = paths(&root);
        assert_eq!(
            paths.database(None).unwrap(),
            root.path().join("data").join("library.sqlite")
        );
    }

    #[test]
    fn campaign_identifiers_cannot_escape_the_campaigns_folder() {
        let root = TempDir::new("paths-id");
        let paths = paths(&root);
        for id in ["", "..", "../x", "a/b", "a\\b", "A", "a.b"] {
            assert!(paths.database(Some(id)).is_err(), "{id:?}");
        }
        assert!(paths.database(Some("my-campaign-2")).is_ok());
    }
}
