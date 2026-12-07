//! Where the app keeps its files, and where it finds the OCR models.
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

pub struct Paths {
    pub db: PathBuf,
    /// One JSON file per analysed clip (the analyser's output).
    pub analysis: PathBuf,
    pub models: PathBuf,
    /// The weapon pack: gun table, models, textures and sounds (kept on this computer only).
    pub weapon_pack: PathBuf,
}

impl Paths {
    pub fn resolve(app: &AppHandle) -> anyhow::Result<Paths> {
        let data = app.path().app_data_dir()?;
        Ok(Paths {
            db: data.join("aimcoach.db"), analysis: data.join("analysis"), models: models_dir(app),
            weapon_pack: data.join("weapon-pack"),
        })
    }
}

/// Bundled models in an installed app, the source tree's models in development.
fn models_dir(app: &AppHandle) -> PathBuf {
    let bundled = app.path().resource_dir().map(|d| d.join("models"));
    match bundled {
        Ok(dir) if has_models(&dir) => dir,
        _ => analyzer::ocr::default_models_dir(),
    }
}

fn has_models(dir: &Path) -> bool {
    std::fs::read_dir(dir).map(|rd| rd.flatten().any(|e| e.path().extension().is_some_and(|x| x == "onnx"))).unwrap_or(false)
}
