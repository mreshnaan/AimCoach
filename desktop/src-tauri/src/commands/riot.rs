//! Riot Client stats (optional): sync the player's recent matches and list them.
use serde::Serialize;
use store::RiotMatch;
use tauri::{AppHandle, Manager, State as Tauri};

use crate::error::CmdResult;
use crate::riot::{self, parse, SyncReport};
use crate::state::AppState;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RiotView {
    /// The last synced player ("Name#TAG"), or None before the first sync.
    pub player: Option<String>,
    pub matches: Vec<RiotRow>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RiotRow {
    #[serde(flatten)]
    pub m: RiotMatch,
    pub rank: Option<String>,
}

#[tauri::command]
pub fn riot_matches(app: Tauri<AppState>, limit: usize) -> CmdResult<RiotView> {
    let store = app.store();
    let matches = store.riot_matches().list(limit)?.into_iter()
        .map(|m| RiotRow { rank: parse::tier_name(m.tier), m }).collect();
    Ok(RiotView { player: store.settings().get(riot::PLAYER_KEY)?, matches })
}

/// Network calls run off the UI thread.
#[tauri::command]
pub async fn riot_sync(handle: AppHandle) -> CmdResult<SyncReport> {
    let report = tauri::async_runtime::spawn_blocking(move || riot::sync(&handle.state::<AppState>())).await
        .map_err(|e| anyhow::anyhow!("sync stopped: {e}"))??;
    Ok(report)
}
