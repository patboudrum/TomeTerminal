//! Detached windows: one module in its own window. Created from Rust, so the webview gets no
//! window permission of its own.

use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri::{Window, WindowEvent};

const MAIN: &str = "main";
const PREFIX: &str = "detached-";

/// Sent to the main window with the module of a detached window that was closed.
const CLOSED_EVENT: &str = "app:window-closed";

/// The window label of a module. Module names come from the webview and end up in a URL.
fn label(module: &str) -> Result<String, String> {
    let valid = (1..=32).contains(&module.len())
        && module
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte == b'-');
    if valid {
        Ok(format!("{PREFIX}{module}"))
    } else {
        Err(format!("invalid module name: {module:?}"))
    }
}

fn module_of(label: &str) -> Option<&str> {
    label.strip_prefix(PREFIX)
}

fn bring_forward(window: &WebviewWindow) -> Result<(), String> {
    window
        .unminimize()
        .and_then(|()| window.set_focus())
        .map_err(|error| error.to_string())
}

/// Opens the window of a module, or brings it forward when it is already open.
/// Async: creating a window from a synchronous command deadlocks on Windows.
#[tauri::command(async)]
pub fn detach_module(app: AppHandle, module: String, title: String) -> Result<(), String> {
    let label = label(&module)?;
    if let Some(window) = app.get_webview_window(&label) {
        return bring_forward(&window);
    }
    WebviewWindowBuilder::new(&app, label, WebviewUrl::App(module.into()))
        .title(title)
        .inner_size(760.0, 640.0)
        .min_inner_size(420.0, 360.0)
        .build()
        .map(|_| ())
        .map_err(|error| error.to_string())
}

/// Brings forward the window of a module, or the main window.
#[tauri::command]
pub fn focus_module(app: AppHandle, module: Option<String>) -> Result<(), String> {
    let label = match module {
        Some(module) => label(&module)?,
        None => MAIN.into(),
    };
    match app.get_webview_window(&label) {
        Some(window) => bring_forward(&window),
        None => Err(format!("no window: {label}")),
    }
}

#[tauri::command]
pub fn close_module(app: AppHandle, module: String) -> Result<(), String> {
    match app.get_webview_window(&label(&module)?) {
        Some(window) => window.close().map_err(|error| error.to_string()),
        None => Ok(()),
    }
}

/// The modules currently in their own window.
#[tauri::command]
pub fn detached_modules(app: AppHandle) -> Vec<String> {
    app.webview_windows()
        .keys()
        .filter_map(|label| module_of(label).map(String::from))
        .collect()
}

#[tauri::command]
pub fn set_window_title(window: WebviewWindow, title: String) -> Result<(), String> {
    window.set_title(&title).map_err(|error| error.to_string())
}

/// Closing the main window quits; closing a detached one tells the main window.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    if !matches!(event, WindowEvent::Destroyed) {
        return;
    }
    if window.label() == MAIN {
        window.app_handle().exit(0);
    } else if let Some(module) = module_of(window.label()) {
        // Fails only while the application is shutting down.
        let _ = window.app_handle().emit_to(MAIN, CLOSED_EVENT, module);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_module_name_gives_its_window_label_and_back() {
        let label = label("dice").unwrap();
        assert_eq!(label, "detached-dice");
        assert_eq!(module_of(&label), Some("dice"));
        assert_eq!(module_of(MAIN), None);
    }

    #[test]
    fn anything_but_a_plain_name_is_refused() {
        for name in ["", "Dice", "../x", "a/b", "a?b", &"a".repeat(33)] {
            assert!(label(name).is_err(), "{name:?} was accepted");
        }
    }
}
