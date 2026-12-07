//! Ask coach screen: a chat with Claude about the player's own data; written advice without an API key.
use std::sync::atomic::{AtomicU64, Ordering};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State as Tauri};

use crate::ai::claude::{self, ChatTurn};
use crate::ai::{advice, context};
use crate::error::CmdResult;
use crate::evidence::Gathered;
use crate::secrets;
use crate::state::{today, AppState};

pub const REPLY_EVENT: &str = "coach-reply";

static NEXT_ID: AtomicU64 = AtomicU64::new(1);

/// One piece of a streamed reply. `done` marks the end (with `error` when it failed).
#[derive(Serialize, Clone)]
pub struct Reply {
    pub id: u64,
    pub text: String,
    pub done: bool,
    pub error: Option<String>,
}

/// `advice` is set when there is no API key: the written answer, no events follow.
#[derive(Serialize)]
pub struct AskStart {
    pub id: u64,
    pub advice: Option<String>,
}

#[tauri::command]
pub fn ask_coach(handle: AppHandle, app: Tauri<AppState>, turns: Vec<ChatTurn>) -> CmdResult<AskStart> {
    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let (state, clips, gathered) = {
        let store = app.store();
        (store.load_state()?, store.clips().totals()?, Gathered::load(&store)?)
    };
    let day = today();
    let Some(key) = secrets::api_key()? else {
        return Ok(AskStart { id, advice: Some(advice::written_advice(&state, &gathered.evidence(), day)) });
    };
    if app.asking.swap(true, Ordering::SeqCst) {
        return Err(anyhow::anyhow!("the coach is still answering").into());
    }
    app.stop_asking.store(false, Ordering::SeqCst);
    let body = claude::request_body(context::SYSTEM, &context::student_data(&state, &clips, &gathered, day), &turns);
    std::thread::spawn(move || {
        let app = handle.state::<AppState>();
        let send = |text: String, done: bool, error: Option<String>| {
            let _ = handle.emit(REPLY_EVENT, Reply { id, text, done, error });
        };
        let result = claude::stream(&key, &body, &app.stop_asking, |t| send(t.to_string(), false, None));
        app.asking.store(false, Ordering::SeqCst);
        send(String::new(), true, result.err().map(|e| format!("{e:#}")));
    });
    Ok(AskStart { id, advice: None })
}

/// Stops the reply being streamed (what arrived so far stays).
#[tauri::command]
pub fn stop_coach(app: Tauri<AppState>) {
    app.stop_asking.store(true, Ordering::SeqCst);
}
