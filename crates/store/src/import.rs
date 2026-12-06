//! Import of the browser app's saved state (its `aimcoach.v1` localStorage JSON).
use anyhow::{bail, Context, Result};
use coach::State;

use crate::Store;

/// Replaces the coach data with the browser app's state. Returns how many tests and logs were imported.
pub fn browser_state(store: &mut Store, json: &str) -> Result<(usize, usize)> {
    let state: State = serde_json::from_str(json).context("not an AimCoach browser export")?;
    if state.sample {
        bail!("this export only holds the made-up sample player, not your data");
    }
    store.replace_state(&state)?;
    Ok((state.tests.len(), state.logs.len()))
}
