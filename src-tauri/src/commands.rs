//! Storage commands exposed to the webview. `campaign: None` addresses the library database.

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
    campaign: Option<String>,
    statement: Statement,
) -> Result<Vec<Row>, String> {
    database::query(&paths.database(campaign.as_deref())?, &statement)
}

#[tauri::command(async)]
pub fn db_batch(
    paths: State<'_, Paths>,
    campaign: Option<String>,
    statements: Vec<Statement>,
) -> Result<(), String> {
    database::batch(&paths.database(campaign.as_deref())?, &statements)
}

#[tauri::command(async)]
pub fn db_backup(
    paths: State<'_, Paths>,
    campaign: Option<String>,
    version: u32,
) -> Result<(), String> {
    database::backup(&paths.database(campaign.as_deref())?, version)
}

#[tauri::command(async)]
pub fn list_campaigns(paths: State<'_, Paths>) -> Result<Vec<String>, String> {
    paths.campaign_ids()
}

#[tauri::command(async)]
pub fn delete_campaign(paths: State<'_, Paths>, campaign: String) -> Result<(), String> {
    paths.delete_campaign(&campaign)
}
