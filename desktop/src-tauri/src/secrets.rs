//! The Claude API key, kept in Windows Credential Manager (encrypted per Windows user), never in the
//! database and never sent back to the UI.
use keyring::{Entry, Error};

const SERVICE: &str = "AimCoach";
const USER: &str = "claude-api-key";

fn entry() -> anyhow::Result<Entry> {
    Ok(Entry::new(SERVICE, USER)?)
}

pub fn api_key() -> anyhow::Result<Option<String>> {
    match entry()?.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e.into()),
    }
}

/// Saves a key, or removes it when `key` is empty.
pub fn set_api_key(key: &str) -> anyhow::Result<()> {
    let key = key.trim();
    if key.is_empty() {
        return match entry()?.delete_credential() {
            Ok(()) | Err(Error::NoEntry) => Ok(()),
            Err(e) => Err(e.into()),
        };
    }
    Ok(entry()?.set_password(key)?)
}
