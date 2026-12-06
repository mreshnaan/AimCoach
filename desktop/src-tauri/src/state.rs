//! Shared app state: the database and paths, plus the analysis-running flag.
use std::sync::atomic::AtomicBool;
use std::sync::{Mutex, MutexGuard};

use chrono::{Local, NaiveDate};
use store::Store;

use crate::paths::Paths;

pub struct AppState {
    store: Mutex<Store>,
    pub paths: Paths,
    pub analysing: AtomicBool,
}

impl AppState {
    /// Opens the database; a brand-new one starts with the sample player so the screens are not empty.
    pub fn open(paths: Paths) -> anyhow::Result<AppState> {
        let mut store = Store::open(&paths.db)?;
        if store.settings().get(store::SAMPLE)?.is_none() {
            store.replace_state(&coach::sample::sample_state(today()))?;
        }
        Ok(AppState { store: Mutex::new(store), paths, analysing: AtomicBool::new(false) })
    }

    pub fn store(&self) -> MutexGuard<'_, Store> {
        self.store.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// The local date (day keys are local, never UTC).
pub fn today() -> NaiveDate {
    Local::now().date_naive()
}
