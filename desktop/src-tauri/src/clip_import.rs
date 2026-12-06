//! Loading analyser results (one JSON file per clip) into the database.
use std::path::{Path, PathBuf};

use analyzer::clip::ClipResult;
use analyzer::config::find_root;
use store::Store;

use crate::clip_row::clip_row;

/// Imports every `*.json` result in `dir`. Returns how many clips were imported; unreadable files are skipped.
pub fn import_dir(store: &Store, dir: &Path) -> anyhow::Result<usize> {
    let mut n = 0;
    for path in json_files(dir)? {
        let Ok(text) = std::fs::read_to_string(&path) else { continue };
        let Ok(result) = serde_json::from_str::<ClipResult>(&text) else { continue };
        store.clips().upsert(&clip_row(&result)?)?;
        n += 1;
    }
    Ok(n)
}

/// Folders that may already hold results: the app's own, and `data/analysis` of a source checkout.
pub fn known_dirs(app_dir: &Path) -> Vec<PathBuf> {
    let mut dirs = vec![app_dir.to_path_buf()];
    if let Some(root) = std::env::current_dir().ok().and_then(|d| find_root(&d).ok()) {
        dirs.push(root.join("data").join("analysis"));
    }
    dirs.into_iter().filter(|d| d.is_dir()).collect()
}

/// On a database with no clips yet, imports the results already on disk.
pub fn import_existing(store: &Store, app_dir: &Path) -> anyhow::Result<usize> {
    if store.clips().count()? > 0 {
        return Ok(0);
    }
    known_dirs(app_dir).iter().try_fold(0, |n, d| Ok(n + import_dir(store, d)?))
}

fn json_files(dir: &Path) -> anyhow::Result<Vec<PathBuf>> {
    Ok(std::fs::read_dir(dir)?.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "json")).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn imports_results_and_skips_broken_files() {
        let dir = std::env::temp_dir().join(format!("aimcoach-import-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("Valorant_12-07-2026_20-15-3-120.json"),
            r#"{"file":"Valorant_12-07-2026_20-15-3-120.mp4","duration":10.0}"#).unwrap();
        std::fs::write(dir.join("broken.json"), "{").unwrap();
        let store = Store::open_in_memory().unwrap();
        assert_eq!(import_existing(&store, &dir).unwrap() >= 1, true);
        assert_eq!(import_existing(&store, &dir).unwrap(), 0); // already has clips
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
