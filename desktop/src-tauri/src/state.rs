//! Shared app state: the database and paths, plus the analysis and coach-reply flags.
use std::sync::atomic::AtomicBool;
use std::sync::{Mutex, MutexGuard};

use chrono::{Local, NaiveDate};
use store::Store;

use crate::paths::Paths;

pub struct AppState {
    store: Mutex<Store>,
    pub paths: Paths,
    pub analysing: AtomicBool,
    /// A coach reply is streaming; set `stop_asking` to end it early.
    pub asking: AtomicBool,
    pub stop_asking: AtomicBool,
}

impl AppState {
    /// Opens the database. Only real data is shown: a sample player left by an earlier version is removed.
    pub fn open(paths: Paths) -> anyhow::Result<AppState> {
        let mut store = Store::open(&paths.db)?;
        crate::sample_cleanup::clear_sample(&mut store)?;
        crate::clip_import::import_existing(&store, &paths.analysis)?;
        Ok(AppState { store: Mutex::new(store), paths, analysing: AtomicBool::new(false),
            asking: AtomicBool::new(false), stop_asking: AtomicBool::new(false) })
    }

    pub fn store(&self) -> MutexGuard<'_, Store> {
        self.store.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// The local date (day keys are local, never UTC).
pub fn today() -> NaiveDate {
    Local::now().date_naive()
}
