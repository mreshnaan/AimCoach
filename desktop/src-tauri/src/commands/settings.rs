//! Settings screen: app settings, the Claude API key and the import of the browser app's data.
use serde::Serialize;
use tauri::State as Tauri;

use crate::app_settings::AppSettings;
use crate::error::CmdResult;
use crate::secrets;
use crate::state::AppState;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsView {
    #[serde(flatten)]
    pub settings: AppSettings,
    /// Whether a Claude API key is saved (the key itself never leaves Rust).
    pub has_api_key: bool,
    /// The clip folder with %VARIABLES% expanded, and whether it exists.
    pub clip_dir: String,
    pub clip_dir_found: bool,
}

#[tauri::command]
pub fn get_settings(app: Tauri<AppState>) -> CmdResult<SettingsView> {
    let settings = AppSettings::load(&app.store())?;
    let dir = settings.clip_dir();
    Ok(SettingsView {
        has_api_key: secrets::api_key()?.is_some(),
        clip_dir: dir.display().to_string(),
        clip_dir_found: dir.is_dir(),
        settings,
    })
}

#[tauri::command]
pub fn set_settings(app: Tauri<AppState>, settings: AppSettings) -> CmdResult<()> {
    Ok(settings.save(&app.store())?)
}

/// Saves the Claude API key; an empty key removes it.
#[tauri::command]
pub fn set_api_key(key: String) -> CmdResult<()> {
    if !key.trim().is_empty() && !key.trim().starts_with("sk-ant-") {
        return Err(anyhow::anyhow!("that doesn't look like a Claude API key (it starts with sk-ant-)").into());
    }
    Ok(secrets::set_api_key(&key)?)
}

/// Replaces the coach data with the browser app's export. Returns (tests, logs) imported.
#[tauri::command]
pub fn import_browser_data(app: Tauri<AppState>, json: String) -> CmdResult<(usize, usize)> {
    Ok(store::import::browser_state(&mut app.store(), &json)?)
}
