//! Storage commands exposed to the webview.

use tauri::State;

use crate::database::{self, Row, Statement};
use crate::paths::Paths;
use crate::settings;

#[tauri::command]
pub fn settings_load(paths: State<'_, Paths>) -> Result<Option<String>, String> {
    settings::load(&paths.settings_file())
}

// Synchronous on purpose: writes of this small file then happen one at a time.
#[tauri::command]
pub fn settings_save(paths: State<'_, Paths>, contents: String) -> Result<(), String> {
    settings::save(&paths.settings_file(), &contents)
}

#[tauri::command(async)]
pub fn db_query(
    paths: State<'_, Paths>,
    campaign: String,
    statement: Statement,
) -> Result<Vec<Row>, String> {
    database::query(&paths.campaign_database(&campaign)?, &statement)
}

#[tauri::command(async)]
pub fn db_batch(
    paths: State<'_, Paths>,
    campaign: String,
    statements: Vec<Statement>,
) -> Result<(), String> {
    database::batch(&paths.campaign_database(&campaign)?, &statements)
}

#[tauri::command(async)]
pub fn db_backup(paths: State<'_, Paths>, campaign: String, version: u32) -> Result<(), String> {
    database::backup(&paths.campaign_database(&campaign)?, version)
}
