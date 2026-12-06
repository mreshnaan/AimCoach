//! An analyser result -> the store's clip row (summary columns + full JSON).
use std::path::Path;

use analyzer::clip::ClipResult;
use analyzer::clips::{clip_key, recorded_at};
use store::ClipRow;

pub fn clip_row(r: &ClipResult) -> anyhow::Result<ClipRow> {
    let path = Path::new(&r.file);
    Ok(ClipRow {
        key: clip_key(path),
        recorded_at: r.recorded_at.clone().unwrap_or_else(|| recorded_at(path).format("%Y-%m-%dT%H:%M:%S").to_string()),
        duration: r.duration,
        kills: r.kills.len() as u32,
        deaths: r.deaths.len() as u32,
        headshots: r.kills.iter().filter(|k| k.headshot).count() as u32,
        shots: r.shots_fired(),
        killer_agent: r.death_report.as_ref().and_then(|d| d.killer_agent.clone()),
        json: serde_json::to_string(r)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn summarises_a_result() {
        let r: ClipResult = serde_json::from_str(r#"{"file":"C:/clips/ab12_Valorant_12-07-2026_20-15-3-120.mp4",
            "duration":14.5,"kills":[{"t":1,"victim":"a","headshot":true},{"t":2,"victim":"b"}],
            "deaths":[{"t":3,"killer":"x"}],"shots":[{"t":1,"count":4,"firing_err":null,"movement_err":null}],
            "recorded_at":"2026-12-07T20:15:03"}"#).unwrap();
        let row = clip_row(&r).unwrap();
        assert_eq!(row.key, "Valorant_12-07-2026_20-15-3-120");
        assert_eq!((row.kills, row.headshots, row.deaths, row.shots), (2, 1, 1, 4));
        assert_eq!((row.recorded_at.as_str(), row.killer_agent), ("2026-12-07T20:15:03", None));
    }
}
