//! The store against an in-memory database.
use chrono::NaiveDate;
use coach::model::{AimlabLog, DrillRun};
use coach::sample::sample_state;
use store::{schema, ClipRow, Store};

fn today() -> NaiveDate {
    NaiveDate::from_ymd_opt(2026, 12, 7).unwrap()
}

fn clip(key: &str, kills: u32) -> ClipRow {
    ClipRow {
        key: key.into(), recorded_at: "2026-12-01T20:00:00".into(), duration: 12.5, kills, deaths: 1, headshots: 1,
        shots: 9, killer_agent: Some("Jett".into()), json: "{}".into(),
    }
}

#[test]
fn new_database_is_migrated_and_empty() {
    let store = Store::open_in_memory().unwrap();
    assert_eq!(store.schema_version().unwrap(), schema::LATEST);
    let state = store.load_state().unwrap();
    assert!(state.tests.is_empty() && state.done.is_empty() && !state.sample);
}

#[test]
fn reopening_a_file_keeps_data_and_does_not_migrate_again() {
    let dir = std::env::temp_dir().join(format!("aimcoach-store-{}", std::process::id()));
    let path = dir.join("test.db");
    {
        let store = Store::open(&path).unwrap();
        store.logs().add(&AimlabLog { d: "2026-12-01".into(), task: "Gridshot".into(), score: 70000 }).unwrap();
    }
    let store = Store::open(&path).unwrap();
    assert_eq!((store.schema_version().unwrap(), store.logs().list().unwrap().len()), (schema::LATEST, 1));
    drop(store);
    std::fs::remove_dir_all(dir).ok();
}

#[test]
fn state_round_trips() {
    let mut store = Store::open_in_memory().unwrap();
    let sample = sample_state(today());
    store.replace_state(&sample).unwrap();
    assert_eq!(store.load_state().unwrap(), sample);
    // replacing again does not duplicate anything
    store.replace_state(&sample).unwrap();
    assert_eq!(store.load_state().unwrap(), sample);
}

#[test]
fn each_table_adds_and_lists() {
    let store = Store::open_in_memory().unwrap();
    store.drills().add(&DrillRun { d: "2026-12-02".into(), drill: "peek".into(), score: 540 }).unwrap();
    store.done().set("2026-12-02", "w1", true).unwrap();
    store.done().set("2026-12-02", "w1", true).unwrap();
    store.done().set("2026-12-02", "a1", true).unwrap();
    store.done().set("2026-12-02", "w1", false).unwrap();
    store.settings().set("player", "Eurus").unwrap();
    store.settings().set("player", "Eurus2").unwrap();
    assert_eq!(store.drills().list().unwrap()[0].score, 540);
    assert_eq!(store.done().for_day("2026-12-02").unwrap(), vec!["a1"]);
    assert_eq!(store.settings().get("player").unwrap().as_deref(), Some("Eurus2"));
    assert_eq!(store.settings().get("missing").unwrap(), None);
}

#[test]
fn logs_can_be_deleted_by_id() {
    let store = Store::open_in_memory().unwrap();
    let log = |score| AimlabLog { d: "2026-12-01".into(), task: "Gridshot".into(), score };
    let first = store.logs().add(&log(1)).unwrap();
    store.logs().add(&log(2)).unwrap();
    assert!(store.logs().delete(first).unwrap());
    assert!(!store.logs().delete(first).unwrap());
    let rows = store.logs().rows().unwrap();
    assert_eq!((rows.len(), rows[0].log.score), (1, 2));
}

#[test]
fn upserting_a_clip_key_twice_keeps_one_row() {
    let store = Store::open_in_memory().unwrap();
    store.clips().upsert(&clip("Valorant_12-1-2026_20-0-0-0", 1)).unwrap();
    store.clips().upsert(&clip("Valorant_12-1-2026_20-0-0-0", 3)).unwrap();
    store.clips().upsert(&clip("Valorant_12-2-2026_20-0-0-0", 0)).unwrap();
    assert_eq!(store.clips().count().unwrap(), 2);
    let t = store.clips().totals().unwrap();
    assert_eq!((t.clips, t.kills, t.headshots, t.deaths, t.shots), (2, 3, 2, 2, 18));
    let first = store.clips().list(10).unwrap().into_iter().find(|c| c.key.starts_with("Valorant_12-1")).unwrap();
    assert_eq!(first, clip("Valorant_12-1-2026_20-0-0-0", 3));
    assert_eq!(store.clips().json("Valorant_12-1-2026_20-0-0-0").unwrap(), Some(first.json));
    assert_eq!(store.clips().json("nope").unwrap(), None);
}

#[test]
fn imports_the_browser_app_export() {
    let json = r#"{"v":1,"sample":false,"upd":3,
        "tests":[{"d":"2026-12-01","skills":{"flick":600,"precision":400,"tracking":500,"reaction":550,"placement":450},
                  "raw":{"tracking":{"on":0.5}}}],
        "drills":[{"d":"2026-12-02","drill":"flick","score":610}],
        "logs":[{"d":"2026-12-02","task":"Microshot","score":41000}],
        "val":{"rank":"Silver","hs":"21","adr":"","kd":1.1,"dpi":"","sens":""},
        "done":{"2026-12-02":["w1","w2"]}}"#;
    let mut store = Store::open_in_memory().unwrap();
    assert_eq!(store::import::browser_state(&mut store, json).unwrap(), (1, 1));
    let s = store.load_state().unwrap();
    assert_eq!((s.tests.len(), s.drills.len(), s.logs.len(), s.done["2026-12-02"].len()), (1, 1, 1, 2));
    assert_eq!((s.val.rank.as_deref(), s.val.hs, s.val.dpi), (Some("Silver"), Some(21.0), None));
    assert!(store::import::browser_state(&mut store, "[1,2]").is_err());
    let sample = serde_json::to_string(&sample_state(today())).unwrap();
    assert!(store::import::browser_state(&mut store, &sample).is_err());
}

#[test]
fn a_match_goes_from_recording_to_analysed_and_keeps_its_numbers() {
    use store::{MatchResult, MatchStatus};
    let store = Store::open_in_memory().unwrap();
    let m = store.matches();
    let id = m.start("2026-12-07T20:00:00", "C:/rec/a.mp4").unwrap();
    let other = m.start("2026-12-07T21:00:00", "C:/rec/b.mp4").unwrap();
    assert_eq!(m.unfinished().unwrap().len(), 2);

    m.ended(id, "2026-12-07T20:35:00", 2100.0).unwrap();
    assert_eq!(m.get(id).unwrap().unwrap().status, MatchStatus::Analysing);
    let result = MatchResult { kills: 18, deaths: 12, headshots: 5, shots: 400, json: "{}".into() };
    m.analysed(id, &result).unwrap();
    m.video_removed(id).unwrap();
    m.failed(other, "no video").unwrap();

    let row = m.get(id).unwrap().unwrap();
    assert_eq!((row.status, row.kills, row.video), (MatchStatus::Done, 18, None));
    assert!(m.unfinished().unwrap().is_empty());
    assert_eq!(m.results(10).unwrap(), vec!["{}".to_string()]);
    let t = m.totals().unwrap();
    assert_eq!((t.matches, t.kills, t.deaths, t.seconds), (1, 18, 12, 2100.0));
    assert_eq!(m.list(10).unwrap()[0].id, other);

    m.requeue(other).unwrap();
    assert_eq!(m.unfinished().unwrap()[0].id, other);
    assert!(m.delete(other).unwrap());
    assert!(m.ended(other, "x", 1.0).is_err());
}

#[test]
fn riot_matches_are_kept_once_per_id_newest_first() {
    use store::RiotMatch;
    let store = Store::open_in_memory().unwrap();
    let r = store.riot_matches();
    let m = |id: &str, ms: i64, kills: u32| RiotMatch { match_id: id.into(), started_ms: ms, kills, won: true, ..Default::default() };
    r.upsert(&m("a", 1_000, 10), "{}").unwrap();
    r.upsert(&m("b", 2_000, 20), "{}").unwrap();
    r.upsert(&m("a", 1_000, 12), "{}").unwrap();
    let list = r.list(10).unwrap();
    assert_eq!(list.iter().map(|x| (x.match_id.as_str(), x.kills)).collect::<Vec<_>>(), [("b", 20), ("a", 12)]);
    assert!(r.has("a").unwrap() && !r.has("c").unwrap());
    assert!(list[0].won);
}
