//! Tome & Terminal — application shell.
//!
//! Business logic lives in the TypeScript frontend; this crate only hosts the window and the
//! native services (storage, keychain, file system) that are added phase by phase.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

/// Set by the frontend once the page, the CSP and the IPC bridge all work.
static FRONTEND_READY: AtomicBool = AtomicBool::new(false);

/// How long the CI smoke test waits for the frontend before failing.
const SMOKE_TIMEOUT: Duration = Duration::from_secs(30);

#[tauri::command]
fn app_ready() {
    FRONTEND_READY.store(true, Ordering::SeqCst);
}

/// `--smoke-test`: start, wait for the frontend to report ready, then exit 0 (or 1 on timeout).
fn smoke_test(app: tauri::AppHandle) {
    let deadline = Instant::now() + SMOKE_TIMEOUT;
    while Instant::now() < deadline {
        if FRONTEND_READY.load(Ordering::SeqCst) {
            println!("SMOKE_OK: window loaded and frontend ready");
            app.exit(0);
            return;
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    eprintln!("SMOKE_FAIL: frontend not ready after {SMOKE_TIMEOUT:?}");
    std::process::exit(1);
}

pub fn run() {
    let smoke = std::env::args().any(|a| a == "--smoke-test");
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![app_ready])
        .setup(move |app| {
            if smoke {
                let handle = app.handle().clone();
                std::thread::spawn(move || smoke_test(handle));
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Tome & Terminal");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frontend_flag_starts_unset_and_can_be_set() {
        assert!(!FRONTEND_READY.load(Ordering::SeqCst));
        app_ready();
        assert!(FRONTEND_READY.load(Ordering::SeqCst));
    }
}
