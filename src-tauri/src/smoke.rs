//! `--smoke-test`: start, wait for the frontend to report ready, then exit 0 (or 1).
//! The frontend also exercises the storage layer, in a temporary folder.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::State;

use crate::archive::{self, Plan};
use crate::media::{self, Imported};
use crate::paths::Paths;

/// How long the smoke test waits for the frontend before failing.
///
/// Each step of the frontend reports how long it took (`SMOKE_STEP`): the CI log shows how much
/// of this is left.
const TIMEOUT: Duration = Duration::from_secs(120);

/// Set by the frontend: `Ok` once everything works, `Err` with what failed.
static OUTCOME: Mutex<Option<Result<(), String>>> = Mutex::new(None);

pub fn requested() -> bool {
    std::env::args().any(|a| a == "--smoke-test")
}

/// Folder that keeps the smoke test away from the player's settings and campaigns.
pub fn home() -> PathBuf {
    std::env::temp_dir().join(format!("tome-terminal-smoke-{}", std::process::id()))
}

#[tauri::command]
pub fn is_smoke_test() -> bool {
    requested()
}

#[tauri::command]
pub fn app_ready() {
    report(Ok(()));
}

#[tauri::command]
pub fn app_failed(message: String) {
    eprintln!("frontend error: {message}");
    report(Err(message));
}

/// Under `--smoke-test` only: the frontend says how long one of its steps took.
#[tauri::command]
pub fn smoke_step(name: String, milliseconds: u64) {
    if requested() {
        println!("SMOKE_STEP {name}: {milliseconds} ms");
    }
}

/// Under `--smoke-test` only, in place of the file dialog: sends back a PDF of the page's own
/// the way `pick_pdf` does, from a file written and read like a picked one.
#[tauri::command(async)]
pub fn smoke_pick_pdf(name: String, bytes: Vec<u8>) -> Result<tauri::ipc::Response, String> {
    if !requested() {
        return Err("only for the smoke test".into());
    }
    let folder = std::env::temp_dir().join(format!("tome-terminal-pdf-{}", std::process::id()));
    std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    let source = folder.join(name);
    let loaded = std::fs::write(&source, bytes)
        .map_err(|error| error.to_string())
        .and_then(|()| crate::pdf::load(&source).map_err(String::from));
    let _ = std::fs::remove_dir_all(folder);
    loaded.map(tauri::ipc::Response::new)
}

/// Under `--smoke-test` only, in place of the file dialog: imports a picture of our own.
#[tauri::command(async)]
pub fn smoke_add_media(
    paths: State<'_, Paths>,
    campaign: String,
    batch: String,
) -> Result<Imported, String> {
    if !requested() {
        return Err("only for the smoke test".into());
    }
    let source = std::env::temp_dir().join(format!("tome-terminal-{}.png", std::process::id()));
    std::fs::write(&source, include_bytes!("../icons/32x32.png"))
        .map_err(|error| error.to_string())?;
    let imported = media::add(&paths, &campaign, &batch, std::slice::from_ref(&source));
    let _ = std::fs::remove_file(source);
    imported
}

/// Under `--smoke-test` only, in place of the file dialogs: exports a campaign to a temporary
/// zip and imports it as `target`.
#[tauri::command(async)]
pub fn smoke_archive(
    paths: State<'_, Paths>,
    campaign: String,
    target: String,
    plan: Plan,
) -> Result<(), String> {
    if !requested() {
        return Err("only for the smoke test".into());
    }
    let file = std::env::temp_dir().join(format!("tome-terminal-{}.zip", std::process::id()));
    let done = archive::export(&paths, &campaign, &plan, "smoke", "", &file)
        .and_then(|_| archive::import(&paths, &file, &target));
    let _ = std::fs::remove_file(file);
    done
}

fn report(outcome: Result<(), String>) {
    if let Ok(mut slot) = OUTCOME.lock() {
        slot.get_or_insert(outcome);
    }
}

fn outcome() -> Option<Result<(), String>> {
    OUTCOME.lock().ok().and_then(|slot| slot.clone())
}

pub fn run(app: tauri::AppHandle, temporary_home: Option<&Path>) {
    let deadline = Instant::now() + TIMEOUT;
    let mut result = None;
    while result.is_none() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(200));
        result = outcome();
    }
    if let Some(folder) = temporary_home {
        let _ = std::fs::remove_dir_all(folder);
    }
    match result {
        Some(Ok(())) => {
            println!("SMOKE_OK: window loaded, frontend and storage ready");
            app.exit(0);
        }
        Some(Err(message)) => {
            eprintln!("SMOKE_FAIL: {message}");
            std::process::exit(1);
        }
        None => {
            eprintln!("SMOKE_FAIL: frontend not ready after {TIMEOUT:?}");
            std::process::exit(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_report_wins() {
        assert_eq!(outcome(), None);
        app_failed("boom".into());
        app_ready();
        assert_eq!(outcome(), Some(Err("boom".into())));
    }
}
