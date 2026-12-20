//! Tome & Terminal — application shell.
//!
//! Business logic lives in the TypeScript frontend; this crate only hosts the window and the
//! native services (storage, keychain, file system) that are added phase by phase.

mod ai;
mod archive;
mod commands;
mod data_folder;
mod database;
mod files;
mod keys;
mod media;
mod paths;
mod pdf;
mod settings;
mod sheet_files;
mod smoke;
#[cfg(test)]
mod test_support;
mod windows;

use std::path::PathBuf;

use tauri::Manager;

use crate::paths::Paths;

/// Overrides both the configuration and the data folders (testing, portable use).
const HOME_VARIABLE: &str = "TOMETERMINAL_HOME";

pub fn run() {
    // ADR-008: GTK file dialogs only go through the XDG desktop portal when asked to.
    // Set before any thread exists.
    #[cfg(target_os = "linux")]
    if std::env::var_os("GTK_USE_PORTAL").is_none() {
        std::env::set_var("GTK_USE_PORTAL", "1");
    }

    let smoke = smoke::requested();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .on_window_event(windows::on_window_event)
        .register_asynchronous_uri_scheme_protocol(media::SCHEME, |context, request, responder| {
            let app = context.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                responder.respond(media::respond(&app.state::<Paths>(), request.uri().path()));
            });
        })
        .invoke_handler(tauri::generate_handler![
            commands::settings_load,
            commands::settings_save,
            commands::db_query,
            commands::db_batch,
            commands::db_backup,
            commands::list_campaigns,
            commands::delete_campaign,
            ai::ai_get,
            ai::ai_stream,
            ai::ai_cancel,
            keys::ai_key_status,
            keys::ai_key_save,
            keys::ai_key_clear,
            archive::copy_campaign,
            archive::export_campaign,
            archive::import_campaign,
            files::import_file,
            files::export_file,
            files::export_pdf,
            pdf::pick_pdf,
            sheet_files::keep_sheet,
            sheet_files::read_sheet,
            sheet_files::erase_sheets,
            media::pick_media,
            media::delete_media,
            data_folder::data_folder,
            data_folder::choose_data_folder,
            windows::detach_module,
            windows::focus_module,
            windows::close_module,
            windows::detached_modules,
            windows::set_window_title,
            smoke::is_smoke_test,
            smoke::app_ready,
            smoke::app_failed,
            smoke::smoke_step,
            smoke::smoke_pick_pdf,
            smoke::smoke_add_media,
            smoke::smoke_archive,
            smoke::smoke_ai,
            smoke::smoke_keychain
        ])
        .setup(move |app| {
            let chosen = std::env::var_os(HOME_VARIABLE).map(PathBuf::from);
            let temporary = (smoke && chosen.is_none()).then(smoke::home);
            let paths = match chosen.or_else(|| temporary.clone()) {
                Some(home) => Paths::new(home.clone(), home),
                None => Paths::new(app.path().app_config_dir()?, app.path().app_data_dir()?),
            };
            app.manage(paths);
            app.manage(ai::Streams::default());
            // The smoke test must not write into the keychain of whoever runs it.
            app.manage(if smoke {
                keys::Keys::in_memory()
            } else {
                keys::Keys::system()
            });
            if smoke {
                let handle = app.handle().clone();
                std::thread::spawn(move || smoke::run(handle, temporary.as_deref()));
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Tome & Terminal");
}
