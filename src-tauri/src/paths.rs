//! Where the application reads and writes: `settings.json` in the configuration directory,
//! campaigns in the data directory, which the settings may move (`dataDir`).

use std::fs;
use std::io::ErrorKind;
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

    /// Identifiers of the campaigns found in the data folder, sorted.
    pub fn campaign_ids(&self) -> Result<Vec<String>, String> {
        let root = self.data_dir()?.join("campaigns");
        let entries = match fs::read_dir(&root) {
            Ok(entries) => entries,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
            Err(error) => return Err(format!("cannot read {}: {error}", root.display())),
        };
        let mut ids: Vec<String> = entries
            .flatten()
            .filter_map(|entry| entry.file_name().into_string().ok())
            .filter(|id| {
                self.campaign_database(id)
                    .is_ok_and(|database| database.is_file())
            })
            .collect();
        ids.sort();
        Ok(ids)
    }

    /// Erases the folder of a campaign, for good. A campaign already gone is not an error.
    pub fn delete_campaign(&self, id: &str) -> Result<(), String> {
        let folder = self.campaign_folder(id)?;
        match fs::remove_dir_all(&folder) {
            Ok(()) => Ok(()),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
            Err(error) => Err(format!("cannot delete {}: {error}", folder.display())),
        }
    }

    /// A file of the media folder of a campaign (ADR-035). The campaign must exist: a deleted
    /// one is never created again.
    pub fn media_file(&self, id: &str, file: &str) -> Result<PathBuf, String> {
        let database = self.campaign_database(id)?;
        if !database.is_file() {
            return Err(format!("no such campaign: {id:?}"));
        }
        if !is_media_name(file) {
            return Err(format!("invalid media file name: {file:?}"));
        }
        Ok(database.with_file_name("media").join(file))
    }

    /// A PDF of the template library (ADR-045): `sheets/<file>.pdf` in the data folder, which
    /// belongs to the player and not to a campaign. `file` is an identifier made by the page.
    pub fn sheet_file(&self, file: &str) -> Result<PathBuf, String> {
        if !is_identifier(file) || file.starts_with('-') || file.len() > 64 {
            return Err(format!("invalid sheet file name: {file:?}"));
        }
        Ok(self.data_dir()?.join("sheets").join(format!("{file}.pdf")))
    }

    /// The folder of a campaign, whether it exists or not.
    pub fn campaign_folder(&self, id: &str) -> Result<PathBuf, String> {
        let database = self.campaign_database(id)?;
        let folder = database.parent().ok_or("campaign without a folder")?;
        Ok(folder.to_path_buf())
    }

    /// Where a campaign is prepared before taking its place (ADR-037): beside `campaigns/`, so
    /// that it is never listed half made, and on the same file system, so that it moves at once.
    pub fn staging(&self, name: &str) -> Result<PathBuf, String> {
        if !is_identifier(name) || name.len() > 64 {
            return Err(format!("invalid identifier: {name:?}"));
        }
        Ok(self.data_dir()?.join(".staging").join(name))
    }

    /// Database file of a campaign (ADR-004: one folder and one SQLite file per campaign).
    fn campaign_database(&self, id: &str) -> Result<PathBuf, String> {
        // The identifier becomes a folder name: nothing that could leave `campaigns/`.
        if !is_identifier(id) || id.len() > 64 {
            return Err(format!("invalid campaign identifier: {id:?}"));
        }
        Ok(self
            .data_dir()?
            .join("campaigns")
            .join(id)
            .join("campaign.sqlite"))
    }
}

/// Names made by the application: a stem and a known extension, no separator.
pub fn is_media_name(file: &str) -> bool {
    file.len() <= 80
        && file.split_once('.').is_some_and(|(stem, extension)| {
            is_identifier(stem)
                && !stem.starts_with('-')
                && ["png", "jpg", "gif", "webp"].contains(&extension)
        })
}

/// Lowercase letters, digits and hyphens: safe as a name in any file system.
fn is_identifier(name: &str) -> bool {
    !name.is_empty()
        && name
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;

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

    fn campaign_file(paths: &Paths, id: &str) -> PathBuf {
        let file = paths.database(Some(id)).unwrap();
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(&file, b"").unwrap();
        file
    }

    #[test]
    fn lists_only_the_folders_that_hold_a_campaign() {
        let root = TempDir::new("paths-list");
        let paths = paths(&root);
        assert!(paths.campaign_ids().unwrap().is_empty());
        campaign_file(&paths, "b");
        campaign_file(&paths, "a");
        let campaigns = root.path().join("data").join("campaigns");
        fs::create_dir_all(campaigns.join("empty")).unwrap();
        fs::create_dir_all(campaigns.join("Not An Id")).unwrap();
        fs::write(campaigns.join("Not An Id").join("campaign.sqlite"), b"").unwrap();
        assert_eq!(paths.campaign_ids().unwrap(), ["a", "b"]);
    }

    #[test]
    fn deleting_a_campaign_erases_its_folder_and_nothing_else() {
        let root = TempDir::new("paths-delete");
        let paths = paths(&root);
        let gone = campaign_file(&paths, "gone");
        let kept = campaign_file(&paths, "kept");
        fs::write(gone.parent().unwrap().join("map.png"), b"x").unwrap();
        paths.delete_campaign("gone").unwrap();
        paths.delete_campaign("gone").unwrap();
        assert!(!gone.parent().unwrap().exists());
        assert!(kept.exists());
        for id in ["", "..", "../kept", "a/b"] {
            assert!(paths.delete_campaign(id).is_err(), "{id:?}");
        }
        assert!(kept.exists());
    }
}
