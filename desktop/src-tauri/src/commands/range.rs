//! The 3D range's weapon pack: the gun table and the pack's files (models, textures, sounds).
use std::path::{Component, Path, PathBuf};

use serde_json::Value;
use tauri::ipc::Response;
use tauri::State as Tauri;

use crate::error::CmdResult;
use crate::state::AppState;

/// The imported gun table, or None when no pack has been imported (the range then uses its built-in guns).
#[tauri::command]
pub fn weapon_pack(app: Tauri<AppState>) -> CmdResult<Option<Value>> {
    let file = app.paths.weapon_pack.join("weapons.json");
    if !file.is_file() {
        return Ok(None);
    }
    Ok(Some(serde_json::from_str(&std::fs::read_to_string(file)?)?))
}

/// One file of the pack as raw bytes, e.g. "models/vandal.bin" or "sounds/vandal.ogg".
#[tauri::command]
pub fn weapon_pack_file(app: Tauri<AppState>, name: String) -> CmdResult<Response> {
    let path = inside(&app.paths.weapon_pack, &name)?;
    Ok(Response::new(std::fs::read(path)?))
}

/// `name` joined to `root`, refusing anything that could leave it (absolute paths, "..").
pub fn inside(root: &Path, name: &str) -> anyhow::Result<PathBuf> {
    let rel = Path::new(name);
    if name.is_empty() || !rel.components().all(|c| matches!(c, Component::Normal(_))) {
        anyhow::bail!("bad pack file name: {name}");
    }
    Ok(root.join(rel))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pack_files_stay_inside_the_pack() {
        let root = Path::new("C:/pack");
        assert_eq!(inside(root, "models/vandal.bin").unwrap(), root.join("models/vandal.bin"));
        for bad in ["../aimcoach.db", "C:/Windows/win.ini", "/etc/x", "models/../../x", ""] {
            assert!(inside(root, bad).is_err(), "{bad}");
        }
    }
}
