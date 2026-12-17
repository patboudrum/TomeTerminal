//! A campaign copied whole (ADR-037): duplicated in the data folder, or carried in a zip that
//! holds `manifest.json`, `campaign.sqlite` and `media/`. What the copy keeps is decided by the
//! frontend, which knows the schema; an archive from elsewhere is trusted with nothing.

use std::fs::{self, File};
use std::io::{Read, Seek, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

use serde::{Deserialize, Serialize};
use tauri::{State, WebviewWindow};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::database::{self, Statement};
use crate::files::{dialog, Filter};
use crate::media;
use crate::paths::{is_media_name, Paths};

const FORMAT: &str = "tome-terminal.campaign";
const VERSION: u64 = 1;
const MANIFEST: &str = "manifest.json";
const DATABASE: &str = "campaign.sqlite";
const MEDIA: &str = "media/";

const MAX_ENTRIES: usize = 10_000;
const MAX_MANIFEST_BYTES: u64 = 64 * 1024;
const MAX_DATABASE_BYTES: u64 = 512 * 1024 * 1024;
const MAX_TOTAL_BYTES: u64 = 4 * 1024 * 1024 * 1024;

/// Reasons an archive is refused, as the interface names them.
const NOT_ARCHIVE: &str = "notArchive";
const TOO_NEW: &str = "tooNew";
const TOO_LARGE: &str = "tooLarge";

/// What to do to the copy of a campaign.
#[derive(Deserialize)]
pub struct Plan {
    /// Run on the copy of the database, all or none.
    pub statements: Vec<Statement>,
    /// Names, in the copy, the media files that go with it.
    pub files: Statement,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    format: String,
    version: u64,
    #[serde(default)]
    name: String,
    #[serde(default)]
    exported_at: String,
}

struct Snapshot {
    files: Vec<String>,
    /// Named by the database, but not found: left out rather than blocking the copy.
    missing: usize,
}

fn failed(path: &Path) -> impl FnOnce(std::io::Error) -> String + '_ {
    move |error| format!("cannot write {}: {error}", path.display())
}

/// Removes a folder that only served to prepare something.
fn discard(folder: &Path) {
    let _ = fs::remove_dir_all(folder);
}

/// An empty folder of its own, whatever an earlier run left behind.
fn prepare(folder: &Path) -> Result<(), String> {
    discard(folder);
    fs::create_dir_all(folder).map_err(failed(folder))
}

/// Copies a campaign into `folder` and shapes the copy; the source is only read.
fn snapshot(paths: &Paths, campaign: &str, folder: &Path, plan: &Plan) -> Result<Snapshot, String> {
    let source = paths.database(Some(campaign))?;
    // Never creates the campaign that is being copied.
    if !source.is_file() {
        return Err(format!("no such campaign: {campaign:?}"));
    }
    prepare(folder)?;
    let copy = folder.join(DATABASE);
    database::copy(&source, &copy)?;
    database::batch(&copy, &plan.statements)?;
    database::compact(&copy)?;

    let mut files = Vec::new();
    let mut missing = 0;
    for row in database::query(&copy, &plan.files)? {
        let Some(file) = row.values().next().and_then(|value| value.as_str()) else {
            return Err("the list of media files is not made of names".into());
        };
        let Some(from) = paths
            .media_file(campaign, file)
            .ok()
            .filter(|path| path.is_file())
        else {
            missing += 1;
            continue;
        };
        let to = folder.join(MEDIA).join(file);
        fs::create_dir_all(folder.join(MEDIA)).map_err(failed(&to))?;
        fs::copy(&from, &to).map_err(failed(&to))?;
        files.push(file.to_owned());
    }
    Ok(Snapshot { files, missing })
}

/// Gives a prepared folder its place among the campaigns; never over an existing one.
fn settle(folder: &Path, campaign: &Path) -> Result<(), String> {
    if campaign.exists() {
        return Err(format!("already there: {}", campaign.display()));
    }
    if let Some(parent) = campaign.parent() {
        fs::create_dir_all(parent).map_err(failed(parent))?;
    }
    fs::rename(folder, campaign).map_err(failed(campaign))
}

/// A second campaign made from one; returns how many media files were not found.
pub fn duplicate(paths: &Paths, source: &str, target: &str, plan: &Plan) -> Result<usize, String> {
    let campaign = paths.campaign_folder(target)?;
    let staging = paths.staging(target)?;
    let copied = snapshot(paths, source, &staging, plan)
        .and_then(|copied| settle(&staging, &campaign).map(|()| copied));
    discard(&staging);
    Ok(copied?.missing)
}

fn add_entry(
    zip: &mut ZipWriter<File>,
    name: &str,
    method: CompressionMethod,
    content: &mut impl Read,
) -> Result<(), String> {
    let options = SimpleFileOptions::default().compression_method(method);
    zip.start_file(name, options)
        .map_err(|error| error.to_string())?;
    std::io::copy(content, zip).map_err(|error| error.to_string())?;
    Ok(())
}

fn write_zip(
    destination: &Path,
    folder: &Path,
    files: &[String],
    manifest: &[u8],
) -> Result<(), String> {
    let mut zip = ZipWriter::new(File::create(destination).map_err(failed(destination))?);
    let deflated = CompressionMethod::Deflated;
    add_entry(&mut zip, MANIFEST, deflated, &mut &*manifest)?;
    let database = folder.join(DATABASE);
    let mut content = File::open(&database).map_err(failed(&database))?;
    add_entry(&mut zip, DATABASE, deflated, &mut content)?;
    for file in files {
        let path = folder.join(MEDIA).join(file);
        let mut content = File::open(&path).map_err(failed(&path))?;
        // Images are compressed already.
        let name = format!("{MEDIA}{file}");
        add_entry(&mut zip, &name, CompressionMethod::Stored, &mut content)?;
    }
    let mut written = zip.finish().map_err(|error| error.to_string())?;
    written.flush().map_err(failed(destination))?;
    written.sync_all().map_err(failed(destination))
}

/// Writes a campaign to a zip, leaving an existing file as it was if that fails. Returns how
/// many media files were not found.
pub fn export(
    paths: &Paths,
    campaign: &str,
    plan: &Plan,
    name: &str,
    exported_at: &str,
    destination: &Path,
) -> Result<usize, String> {
    static COUNT: AtomicU32 = AtomicU32::new(0);
    let count = COUNT.fetch_add(1, Ordering::Relaxed);
    let staging = paths.staging(&format!("export-{}-{count}", std::process::id()))?;
    let manifest = serde_json::to_vec(&Manifest {
        format: FORMAT.into(),
        version: VERSION,
        name: name.into(),
        exported_at: exported_at.into(),
    })
    .map_err(|error| error.to_string())?;
    let mut partial = destination.as_os_str().to_owned();
    partial.push(".part");
    let partial = PathBuf::from(partial);

    let written = snapshot(paths, campaign, &staging, plan).and_then(|copied| {
        write_zip(&partial, &staging, &copied.files, &manifest)?;
        fs::rename(&partial, destination).map_err(failed(destination))?;
        Ok(copied.missing)
    });
    discard(&staging);
    if written.is_err() {
        let _ = fs::remove_file(&partial);
    }
    written
}

/// Writes at most `limit` bytes of an entry, whatever size it claims to have.
fn extract(entry: &mut impl Read, target: &Path, limit: u64) -> Result<u64, String> {
    let mut file = File::create(target).map_err(failed(target))?;
    // A read error comes from a damaged archive, but cannot be told from a write error here.
    let written =
        std::io::copy(&mut entry.take(limit + 1), &mut file).map_err(|_| NOT_ARCHIVE.to_owned())?;
    if written > limit {
        return Err(TOO_LARGE.into());
    }
    Ok(written)
}

/// True when the content of a media file is the image its name says it is.
fn is_named_image(path: &Path, name: &str) -> Result<bool, String> {
    let mut head = Vec::new();
    File::open(path)
        .and_then(|file| file.take(12).read_to_end(&mut head))
        .map_err(failed(path))?;
    Ok(media::image_type(&head)
        .is_some_and(|(extension, _)| name.ends_with(&format!(".{extension}"))))
}

fn check_manifest<R: Read + Seek>(zip: &mut ZipArchive<R>) -> Result<(), String> {
    let entry = zip.by_name(MANIFEST).map_err(|_| NOT_ARCHIVE)?;
    let mut json = Vec::new();
    entry
        .take(MAX_MANIFEST_BYTES)
        .read_to_end(&mut json)
        .map_err(|_| NOT_ARCHIVE)?;
    let manifest: Manifest = serde_json::from_slice(&json).map_err(|_| NOT_ARCHIVE)?;
    match manifest.format.as_str() {
        FORMAT if manifest.version <= VERSION => Ok(()),
        FORMAT => Err(TOO_NEW.into()),
        _ => Err(NOT_ARCHIVE.into()),
    }
}

/// Unpacks into an empty folder. Only the expected names are taken, so none can lead outside.
fn unpack(source: &Path, folder: &Path) -> Result<(), String> {
    let file = File::open(source).map_err(|error| error.to_string())?;
    let mut zip = ZipArchive::new(file).map_err(|_| NOT_ARCHIVE)?;
    if zip.len() > MAX_ENTRIES {
        return Err(TOO_LARGE.into());
    }
    check_manifest(&mut zip)?;
    let mut total = 0;
    for index in 0..zip.len() {
        let mut entry = zip.by_index(index).map_err(|_| NOT_ARCHIVE)?;
        let name = entry.name().map_err(|_| NOT_ARCHIVE)?.into_owned();
        // Folder entries, as other tools write them when a zip is made again by hand.
        if name == MANIFEST || name == MEDIA {
            continue;
        }
        total += match name.strip_prefix(MEDIA) {
            None if name == DATABASE => {
                extract(&mut entry, &folder.join(DATABASE), MAX_DATABASE_BYTES)?
            }
            Some(file) if is_media_name(file) => {
                fs::create_dir_all(folder.join(MEDIA)).map_err(failed(folder))?;
                let target = folder.join(MEDIA).join(file);
                let written = extract(&mut entry, &target, media::MAX_BYTES)?;
                if !is_named_image(&target, file)? {
                    return Err(NOT_ARCHIVE.into());
                }
                written
            }
            _ => return Err(NOT_ARCHIVE.into()),
        };
        if total > MAX_TOTAL_BYTES {
            return Err(TOO_LARGE.into());
        }
    }
    let database = folder.join(DATABASE);
    if !database.is_file() || database::check(&database).is_err() {
        return Err(NOT_ARCHIVE.into());
    }
    Ok(())
}

/// Makes a new campaign folder from an archive, or nothing at all.
pub fn import(paths: &Paths, source: &Path, target: &str) -> Result<(), String> {
    let campaign = paths.campaign_folder(target)?;
    let staging = paths.staging(target)?;
    let imported = prepare(&staging)
        .and_then(|()| unpack(source, &staging))
        .and_then(|()| settle(&staging, &campaign));
    discard(&staging);
    imported
}

#[tauri::command(async)]
pub fn copy_campaign(
    paths: State<'_, Paths>,
    source: String,
    target: String,
    plan: Plan,
) -> Result<usize, String> {
    duplicate(&paths, &source, &target, &plan)
}

/// `None` when the player gives up, else how many media files were not found.
// Async, as the other dialogs: a blocking dialog must stay off the main thread.
#[allow(clippy::too_many_arguments)]
#[tauri::command(async)]
pub fn export_campaign(
    window: WebviewWindow,
    paths: State<'_, Paths>,
    campaign: String,
    plan: Plan,
    name: String,
    exported_at: String,
    title: String,
    file_name: String,
    filters: Vec<Filter>,
) -> Result<Option<usize>, String> {
    let picked = dialog(&window, title, &filters)
        .set_file_name(file_name)
        .blocking_save_file();
    let Some(picked) = picked else {
        return Ok(None);
    };
    let destination = picked.into_path().map_err(|error| error.to_string())?;
    export(&paths, &campaign, &plan, &name, &exported_at, &destination).map(Some)
}

/// False when the player gives up.
#[tauri::command(async)]
pub fn import_campaign(
    window: WebviewWindow,
    paths: State<'_, Paths>,
    title: String,
    filters: Vec<Filter>,
    target: String,
) -> Result<bool, String> {
    let Some(picked) = dialog(&window, title, &filters).blocking_pick_file() else {
        return Ok(false);
    };
    let source = picked.into_path().map_err(|error| error.to_string())?;
    import(&paths, &source, &target).map(|()| true)
}

#[cfg(test)]
mod tests;
