//! Settings screen: app settings and the import of the browser app's data.
use tauri::State as Tauri;

use crate::app_settings::AppSettings;
use crate::error::CmdResult;
use crate::state::AppState;

#[tauri::command]
pub fn get_settings(app: Tauri<AppState>) -> CmdResult<AppSettings> {
    Ok(AppSettings::load(&app.store())?)
}

#[tauri::command]
pub fn set_settings(app: Tauri<AppState>, settings: AppSettings) -> CmdResult<()> {
    Ok(settings.save(&app.store())?)
}

/// Replaces the coach data with the browser app's export. Returns (tests, logs) imported.
#[tauri::command]
pub fn import_browser_data(app: Tauri<AppState>, json: String) -> CmdResult<(usize, usize)> {
    Ok(store::import::browser_state(&mut app.store(), &json)?)
}
