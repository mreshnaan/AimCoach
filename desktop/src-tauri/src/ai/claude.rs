//! Claude Messages API over HTTPS with a streamed reply (no official Rust SDK, so raw HTTP + SSE).
use std::io::{BufRead, BufReader};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde::Deserialize;
use serde_json::{json, Value};

const URL: &str = "https://api.anthropic.com/v1/messages";
const API_VERSION: &str = "2026-10-21";
/// Server-side fallback to another model when a safety classifier declines.
const FALLBACK_BETA: &str = "server-side-fallback-2026-07-01";
pub const MODEL: &str = "claude-opus-5-5";
const MAX_TOKENS: u32 = 64_000;
/// Only the latest turns go back to Claude; older ones add cost, not much help.
const HISTORY_TURNS: usize = 20;

#[derive(Deserialize, Clone, Debug, PartialEq)]
pub struct ChatTurn {
    pub role: String,
    pub content: String,
}

/// The request body: instructions and the player's data as the system prompt, then the conversation.
pub fn request_body(system: &str, data: &Value, turns: &[ChatTurn]) -> Value {
    json!({
        "model": MODEL,
        "max_tokens": MAX_TOKENS,
        "stream": true,
        "fallbacks": "default",
        "output_config": { "effort": "medium" },
        "cache_control": { "type": "ephemeral" },
        "system": [
            { "type": "text", "text": system },
            { "type": "text", "text": format!("Student data (JSON): {data}") },
        ],
        "messages": recent(turns).iter().map(|t| json!({ "role": t.role, "content": t.content })).collect::<Vec<_>>(),
    })
}

/// The last turns, starting on a user turn, with only user/assistant roles and no empty text.
fn recent(turns: &[ChatTurn]) -> Vec<&ChatTurn> {
    let clean: Vec<&ChatTurn> = turns.iter()
        .filter(|t| (t.role == "user" || t.role == "assistant") && !t.content.trim().is_empty())
        .collect();
    let mut from = clean.len().saturating_sub(HISTORY_TURNS);
    while from < clean.len() && clean[from].role != "user" {
        from += 1;
    }
    clean[from..].to_vec()
}

/// One server-sent event that matters to the chat.
#[derive(Debug, PartialEq)]
pub enum Sse {
    Text(String),
    Stop(String),
    Error(String),
    Other,
}

pub fn parse_sse_line(line: &str) -> Sse {
    let Some(data) = line.strip_prefix("data:") else { return Sse::Other };
    let Ok(v) = serde_json::from_str::<Value>(data.trim()) else { return Sse::Other };
    match v["type"].as_str() {
        Some("content_block_delta") if v["delta"]["type"] == "text_delta" => {
            Sse::Text(v["delta"]["text"].as_str().unwrap_or_default().to_string())
        }
        Some("message_delta") => match v["delta"]["stop_reason"].as_str() {
            Some(reason) => Sse::Stop(reason.to_string()),
            None => Sse::Other,
        },
        Some("error") => Sse::Error(v["error"]["message"].as_str().unwrap_or("The coach hit an error.").to_string()),
        _ => Sse::Other,
    }
}

/// Sends the request and calls `on_text` with each piece of the reply. Stops early when `cancel` is set.
pub fn stream(key: &str, body: &Value, cancel: &AtomicBool, mut on_text: impl FnMut(&str)) -> anyhow::Result<()> {
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(15))
        .timeout_read(Duration::from_secs(300))
        .build();
    let response = agent.post(URL)
        .set("x-api-key", key)
        .set("anthropic-version", API_VERSION)
        .set("anthropic-beta", FALLBACK_BETA)
        .set("content-type", "application/json")
        .send_string(&body.to_string());
    let response = match response {
        Ok(r) => r,
        Err(ureq::Error::Status(code, r)) => anyhow::bail!(status_message(code, &r.into_string().unwrap_or_default())),
        Err(e) => anyhow::bail!("Couldn't reach Claude ({e}). Check your internet connection."),
    };
    for line in BufReader::new(response.into_reader()).lines() {
        if cancel.load(Ordering::Relaxed) {
            return Ok(());
        }
        match parse_sse_line(&line?) {
            Sse::Text(t) => on_text(&t),
            Sse::Stop(reason) if reason == "refusal" => anyhow::bail!("The coach declined to answer that one."),
            Sse::Error(message) => anyhow::bail!(message),
            Sse::Stop(_) | Sse::Other => {}
        }
    }
    Ok(())
}

/// A readable message for an HTTP error from the API.
pub fn status_message(code: u16, body: &str) -> String {
    let detail = serde_json::from_str::<Value>(body).ok()
        .and_then(|v| v["error"]["message"].as_str().map(str::to_string));
    match code {
        401 | 403 => "Claude rejected the API key. Check it in Settings.".into(),
        429 => "The coach needs a short break (rate limit). Try again in a minute.".into(),
        529 | 503 => "Claude is busy right now. Try again in a minute.".into(),
        _ => format!("Claude returned an error ({code}){}", detail.map(|d| format!(": {d}")).unwrap_or_default()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn turn(role: &str, content: &str) -> ChatTurn {
        ChatTurn { role: role.into(), content: content.into() }
    }

    #[test]
    fn body_has_model_streaming_system_data_and_messages() {
        let b = request_body("be a coach", &json!({ "aimScore": 541 }), &[turn("user", "hi")]);
        assert_eq!((b["model"].as_str(), b["stream"].as_bool()), (Some(MODEL), Some(true)));
        assert!(b["system"][1]["text"].as_str().unwrap().contains("541"));
        assert_eq!(b["messages"], json!([{ "role": "user", "content": "hi" }]));
    }

    #[test]
    fn history_is_trimmed_to_start_on_a_user_turn() {
        let mut turns = vec![turn("assistant", "hello"), turn("system", "x"), turn("user", " ")];
        for i in 0..15 {
            turns.push(turn("user", &format!("q{i}")));
            turns.push(turn("assistant", &format!("a{i}")));
        }
        let kept = recent(&turns);
        assert!(kept.len() <= HISTORY_TURNS);
        assert_eq!(kept[0].role, "user");
        assert_eq!(kept.last().unwrap().content, "a14");
    }

    #[test]
    fn parses_text_stop_and_error_events() {
        let text = r#"data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hi"}}"#;
        assert_eq!(parse_sse_line(text), Sse::Text("Hi".into()));
        let stop = r#"data: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}"#;
        assert_eq!(parse_sse_line(stop), Sse::Stop("end_turn".into()));
        let err = r#"data: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}"#;
        assert_eq!(parse_sse_line(err), Sse::Error("Overloaded".into()));
        assert_eq!(parse_sse_line("event: ping"), Sse::Other);
        let thinking = r#"data: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":""}}"#;
        assert_eq!(parse_sse_line(thinking), Sse::Other);
    }

    #[test]
    fn status_messages_are_readable() {
        assert!(status_message(401, "").contains("API key"));
        assert!(status_message(400, r#"{"error":{"message":"bad field"}}"#).contains("bad field"));
    }
}
