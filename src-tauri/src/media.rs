//! Pictures and maps of a campaign, kept in `campaigns/<id>/media/` (ADR-035). The page never
//! names a path on the way in: the player picks files in a native dialog and they are copied.
//! On the way out, `media://` serves a file of that folder and nothing else.

use std::fs::{self, File, OpenOptions};
use std::io::{ErrorKind, Read, Write};
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::http::{header, Response, StatusCode};
use tauri::{State, WebviewWindow};

use crate::files::{dialog, Filter};
use crate::paths::Paths;

pub const SCHEME: &str = "media";

/// Generous for a large map, and low enough to be read at once.
pub const MAX_BYTES: u64 = 50 * 1024 * 1024;

#[derive(Serialize, Debug, PartialEq)]
pub struct Added {
    /// Name of the copy in the media folder.
    file: String,
    /// Name of the picked file, without its extension.
    name: String,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Refused {
    name: String,
    /// `tooLarge`, `notImage` or `unreadable`.
    reason: &'static str,
}

#[derive(Serialize, Debug, Default)]
pub struct Imported {
    added: Vec<Added>,
    refused: Vec<Refused>,
}

/// Extension and content type, from the first bytes: the name of a file proves nothing.
pub fn image_type(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some(("png", "image/png"))
    } else if bytes.starts_with(b"\xff\xd8\xff") {
        Some(("jpg", "image/jpeg"))
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some(("gif", "image/gif"))
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        Some(("webp", "image/webp"))
    } else {
        None
    }
}

fn read_image(source: &Path) -> Result<(Vec<u8>, &'static str), &'static str> {
    let file = File::open(source).map_err(|_| "unreadable")?;
    let mut bytes = Vec::new();
    // Bounded while reading: the size of a file can change, or not be known.
    file.take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "unreadable")?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err("tooLarge");
    }
    let (extension, _) = image_type(&bytes).ok_or("notImage")?;
    Ok((bytes, extension))
}

/// Never over an existing file, and nothing left of a copy that fails.
fn write_new(file: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut copy = OpenOptions::new().write(true).create_new(true).open(file)?;
    copy.write_all(bytes).inspect_err(|_| {
        let _ = fs::remove_file(file);
    })
}

/// Copies pictures into the media folder of a campaign, as `<batch>-<rank>.<extension>`.
/// Those that cannot be are named with the reason; the others are copied all the same.
pub fn add(
    paths: &Paths,
    campaign: &str,
    batch: &str,
    sources: &[PathBuf],
) -> Result<Imported, String> {
    // Checks the campaign and the batch before anything is written.
    paths.media_file(campaign, &format!("{batch}-0.png"))?;
    let mut imported = Imported::default();
    for (rank, source) in sources.iter().enumerate() {
        let name = source
            .file_stem()
            .map(|stem| stem.to_string_lossy().into_owned())
            .unwrap_or_default();
        match read_image(source) {
            Ok((bytes, extension)) => {
                let file = format!("{batch}-{rank}.{extension}");
                let target = paths.media_file(campaign, &file)?;
                let folder = target.parent().ok_or("media without a folder")?;
                fs::create_dir_all(folder)
                    .and_then(|()| write_new(&target, &bytes))
                    .map_err(|error| format!("cannot write {}: {error}", target.display()))?;
                imported.added.push(Added { file, name });
            }
            Err(reason) => imported.refused.push(Refused { name, reason }),
        }
    }
    Ok(imported)
}

/// Erases a media file for good. A file already gone is not an error.
pub fn remove(paths: &Paths, campaign: &str, file: &str) -> Result<(), String> {
    let path = paths.media_file(campaign, file)?;
    match fs::remove_file(&path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        Err(error) => Err(format!("cannot delete {}: {error}", path.display())),
    }
}

fn load(paths: &Paths, request: &str) -> Option<(Vec<u8>, &'static str)> {
    // `convertFileSrc` encodes the whole path, and names hold nothing else it would encode.
    let request = request.strip_prefix('/')?.replace("%2F", "/");
    let (campaign, file) = request.split_once('/')?;
    let bytes = fs::read(paths.media_file(campaign, file).ok()?).ok()?;
    let (_, content_type) = image_type(&bytes)?;
    Some((bytes, content_type))
}

/// The answer to `media://localhost/<campaign>/<file>`.
pub fn respond(paths: &Paths, request: &str) -> Response<Vec<u8>> {
    let response = Response::builder()
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        // A file that was erased must not live on in a cache.
        .header(header::CACHE_CONTROL, "no-store");
    match load(paths, request) {
        Some((bytes, content_type)) => response
            .header(header::CONTENT_TYPE, content_type)
            .body(bytes),
        None => response.status(StatusCode::NOT_FOUND).body(Vec::new()),
    }
    .expect("valid response")
}

/// `None` when the player gives up.
// Async, as the other dialogs: a blocking dialog must stay off the main thread.
#[tauri::command(async)]
pub fn pick_media(
    window: WebviewWindow,
    paths: State<'_, Paths>,
    title: String,
    filters: Vec<Filter>,
    campaign: String,
    batch: String,
) -> Result<Option<Imported>, String> {
    let Some(picked) = dialog(&window, title, &filters).blocking_pick_files() else {
        return Ok(None);
    };
    let sources = picked
        .into_iter()
        .map(|file| file.into_path().map_err(|error| error.to_string()))
        .collect::<Result<Vec<_>, _>>()?;
    add(&paths, &campaign, &batch, &sources).map(Some)
}

#[tauri::command(async)]
pub fn delete_media(paths: State<'_, Paths>, campaign: String, file: String) -> Result<(), String> {
    remove(&paths, &campaign, &file)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;

    const PNG: &[u8] = b"\x89PNG\r\n\x1a\nrest";

    fn setup(name: &str) -> (TempDir, Paths) {
        let root = TempDir::new(name);
        let paths = Paths::new(root.path().join("config"), root.path().join("data"));
        let database = paths.database(Some("c")).unwrap();
        fs::create_dir_all(database.parent().unwrap()).unwrap();
        fs::write(database, b"").unwrap();
        (root, paths)
    }

    fn source(root: &TempDir, name: &str, bytes: &[u8]) -> PathBuf {
        let path = root.path().join(name);
        fs::write(&path, bytes).unwrap();
        path
    }

    #[test]
    fn recognizes_images_by_their_content() {
        for (bytes, extension) in [
            (PNG, "png"),
            (b"\xff\xd8\xff\xe0".as_slice(), "jpg"),
            (b"GIF89a.", "gif"),
            (b"GIF87a.", "gif"),
            (b"RIFF0000WEBPVP8 ", "webp"),
        ] {
            assert_eq!(image_type(bytes).unwrap().0, extension);
        }
        for bytes in [b"".as_slice(), b"RIFF0000WAVE", b"<svg/>", b"%PDF-1.7"] {
            assert_eq!(image_type(bytes), None);
        }
    }

    #[test]
    fn copies_the_images_and_names_the_others() {
        let (root, paths) = setup("media-add");
        let sources = [
            source(&root, "Old map.jpeg", PNG),
            source(&root, "notes.png", b"just text"),
            root.path().join("gone.png"),
        ];
        let imported = add(&paths, "c", "batch", &sources).unwrap();
        assert_eq!(
            imported.added,
            [Added {
                file: "batch-0.png".into(),
                name: "Old map".into()
            }]
        );
        let reasons: Vec<_> = imported.refused.iter().map(|r| r.reason).collect();
        assert_eq!(reasons, ["notImage", "unreadable"]);
        let copy = paths.media_file("c", "batch-0.png").unwrap();
        assert_eq!(fs::read(copy).unwrap(), PNG);
        // Never over an existing file.
        assert!(add(&paths, "c", "batch", &sources).is_err());
    }

    #[test]
    fn refuses_a_file_beyond_the_limit() {
        let (root, paths) = setup("media-size");
        let large = root.path().join("large.png");
        let file = File::create(&large).unwrap();
        file.set_len(MAX_BYTES + 1).unwrap();
        let imported = add(&paths, "c", "b", &[large]).unwrap();
        assert!(imported.added.is_empty());
        assert_eq!(imported.refused[0].reason, "tooLarge");
    }

    #[test]
    fn never_creates_a_campaign_or_leaves_its_media_folder() {
        let (root, paths) = setup("media-confined");
        let picked = [source(&root, "a.png", PNG)];
        assert!(add(&paths, "gone", "b", &picked).is_err());
        assert!(!root.path().join("data/campaigns/gone").exists());
        for batch in ["", "../x", "a/b", "A"] {
            assert!(add(&paths, "c", batch, &picked).is_err(), "{batch:?}");
        }
        for file in ["../campaign.sqlite", "campaign.sqlite", "a/b.png", ".png"] {
            assert!(remove(&paths, "c", file).is_err(), "{file:?}");
        }
    }

    #[test]
    fn serves_a_media_file_until_it_is_removed() {
        let (root, paths) = setup("media-serve");
        add(&paths, "c", "b", &[source(&root, "a.png", PNG)]).unwrap();
        for request in ["/c%2Fb-0.png", "/c/b-0.png"] {
            let served = respond(&paths, request);
            assert_eq!(served.status(), StatusCode::OK, "{request}");
            assert_eq!(served.headers()[header::CONTENT_TYPE], "image/png");
            assert_eq!(served.body(), PNG);
        }
        for request in [
            "",
            "/",
            "/c",
            "/c%2F..%2Fcampaign.sqlite",
            "/..%2Fc%2Fb-0.png",
            "/other%2Fb-0.png",
        ] {
            let refused = respond(&paths, request);
            assert_eq!(refused.status(), StatusCode::NOT_FOUND, "{request}");
        }
        remove(&paths, "c", "b-0.png").unwrap();
        remove(&paths, "c", "b-0.png").unwrap();
        assert_eq!(
            respond(&paths, "/c/b-0.png").status(),
            StatusCode::NOT_FOUND
        );
    }
}
