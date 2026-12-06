# Desktop App (Plan 2a) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the browser app (`app/`, plain JS + localStorage) with a Windows desktop app: Tauri 2 shell, React UI, coaching logic and storage in Rust, and the Rust clip analyser built in.

**Architecture:** Three Rust crates and one UI package. `crates/coach` holds the pure coaching logic (scores, ranks, diagnosis, daily plan), ported from `app/js` and checked against the JS outputs. `crates/store` owns a SQLite database (rusqlite, bundled) with one repository per table. `desktop/src-tauri` is the thin shell: Tauri commands per feature, shared state, the analyser runner on a background thread with progress events. `desktop/ui` is React + Vite + TypeScript with Tailwind and shadcn/ui; one Zustand store per feature talks to Rust only through `lib/api.ts`.

**Tech Stack:** Rust 1.100, Tauri 2, rusqlite (bundled SQLite), serde, chrono; React 19, Vite, TypeScript, Tailwind CSS 4, shadcn/ui, Zustand, Vitest.

**Not in this plan:** 2b AI coach (Claude API with the user's key), 2c clip import (Outplayed folder watcher + built-in recorder, switchable), 2d Riot match data (port of `riot/detect.js`), 3 per-fight report.

## Global Constraints

- Every source file under 300 lines (Rust and TS/TSX); one React component per file; shared helpers in `lib/` / `util` modules. SOLID: one responsibility per module, features depend on interfaces (`lib/api.ts`, Rust traits), not on storage details.
- Data lives in SQLite owned by Rust (`%APPDATA%\AimCoach\aimcoach.db`). React never stores user data itself; `localStorage` only for UI preferences (last tab).
- The coach logic must give the same results as `app/js` on the sample player (reference: `crates/coach/tests/fixtures/js_reference.json`, produced by `tools/coach_reference.mjs`).
- Analysis results keep the analyser's JSON schema; the app imports them into SQLite.
- The aim drills keep plain canvas code with a `requestAnimationFrame` loop; mouse positions and timers never go through React state.
- Existing user data from the browser app can be imported (its `aimcoach.v1` JSON state).
- Look: the current dark theme (colours from `app/css/style.css`) as Tailwind/shadcn theme tokens.

---

## File Structure

```
crates/coach/src/   lib.rs, model.rs (Test, Skills, RawDrills, DrillRun, AimlabLog, MatchStats, State),
                    data.rs (RANKS, SKILLS, LIBRARY, drill names), score.rs (skills_from_raw, overall, rank),
                    diagnose/{mod.rs, flick.rs, peek.rs, matches.rs} (Mistake list), plan.rs (plan_for, streak),
                    dates.rs (day keys, weekday)
crates/store/src/   lib.rs (Store: open + migrate), schema.rs (migrations), repo/{tests.rs, drills.rs, logs.rs,
                    done.rs, settings.rs, clips.rs}, import.rs (browser-app JSON -> tables)
desktop/src-tauri/  Cargo.toml, tauri.conf.json, src/{main.rs, state.rs, error.rs,
                    commands/{coach.rs, plan.rs, progress.rs, train.rs, clips.rs, settings.rs}}
desktop/ui/src/     main.tsx, App.tsx, lib/{api.ts, types.ts, format.ts, dates.ts},
                    stores/{useCoach.ts, usePlan.ts, useProgress.ts, useClips.ts, useSettings.ts},
                    components/ui/* (shadcn), components/{AppNav.tsx, RankEmblem.tsx, SkillBars.tsx, StatTile.tsx},
                    features/coach/*, features/plan/*, features/progress/*, features/train/{engine/*.ts, RangeCanvas.tsx, ...},
                    features/clips/*, features/settings/*
```

---

### Task 1: Coach crate: model, data, scores

**Files:** create `crates/coach/{Cargo.toml, src/lib.rs, src/model.rs, src/data.rs, src/score.rs, src/dates.rs}`, `crates/coach/tests/fixtures/js_reference.json` (from `node tools/coach_reference.mjs`); add `crates/coach` to the workspace.

**Interfaces (produces):** `Skill` enum (Flick, Precision, Tracking, Reaction, Placement) serialised lower-case; `Skills = BTreeMap<Skill, u32>`; `RawDrills { flick, precision: Option<ClickStats>, tracking: Option<TrackStats>, peek: Option<PeekStats> }` with the JS field names; `skills_from_raw(&RawDrills) -> Skills`; `overall(&Skills) -> u32`; `rank_index(u32) -> usize`; `RANKS: [(u32, &str, &str); 9]`; `LIBRARY: fn(Skill) -> &'static Drill`; `sample_state(today: NaiveDate) -> State`.

- [ ] Port `data.js` and `sample.js` to `data.rs` / `model.rs` (serde field names identical to the JS state so imports work).
- [ ] Test first: `sample_state` latest test gives skills {flick 655, precision 420, tracking 529, reaction 586, placement 516}, overall 541, rank Gold (values from the JS reference).
- [ ] Implement `score.rs` (the SCORE formulas, `clamp01`, rounding like `Math.round`), run `cargo test -p aimcoach-coach`, commit.

### Task 2: Coach crate: diagnosis and daily plan

**Files:** `crates/coach/src/diagnose/{mod.rs, flick.rs, peek.rs, matches.rs}`, `crates/coach/src/plan.rs`.

**Interfaces:** `Mistake { skill: Option<Skill>, sev: f64, title, saw, why }`; `diagnose(&State) -> Vec<Mistake>` (sorted by sev desc); `weakest(&State) -> [Skill; 2]`; `Block { id, src: Source, name, mins, note, target }`; `plan_for(&State, NaiveDate) -> DayPlan { title, focus, blocks }`; `current_streak(&State, today) -> u32`; `training_days(&State, today, 28) -> u32`.

- [ ] Test first against the JS reference: weakest = [precision, placement]; mistakes titles and severities (3 decimals) in the same order; `plan_for` Monday..Sunday of 2026-12-07 gives the same titles and block names.
- [ ] Port `diagnose.js` (one file per mistake family) and `plan.js` logic (no HTML), `cargo test`, commit.

### Task 3: Store crate: SQLite schema and repositories

**Files:** `crates/store/src/{lib.rs, schema.rs, import.rs, repo/*.rs}`.

**Interfaces:** `Store::open(path) -> Result<Store>` (creates, migrates with `PRAGMA user_version`); repos: `tests()`, `drills()`, `logs()`, `done()`, `settings()`, `clips()` each with `list/add/delete` as needed; `Store::load_state() -> coach::State`; `clips().upsert(&ClipResult)`, `clips().list(limit) -> Vec<ClipRow>` (columns: key, recorded_at, duration, kills, deaths, headshots, shots, killer_agent + full JSON); `import::browser_state(&Store, json: &str)`.

- [ ] Tests first with an in-memory database: migrate twice is a no-op; add/list each table; `load_state` round-trips `sample_state`; upserting the same clip key twice keeps one row; importing the browser JSON fills every table.
- [ ] Implement, `cargo test -p aimcoach-store`, commit.

### Task 4: Tauri shell and commands

**Files:** `desktop/src-tauri/*` (created with `npm create tauri-app@latest` settings: React + TypeScript + Vite, then trimmed).

**Interfaces (commands, all `Result<T, AppError>` serialised as `{ message }`):** `coach_report() -> CoachReport { test, overall, rank, next_rank, mistakes, weakest }`; `plan_day(date) -> DayPlan + done ids`; `set_done(date, block_id, done)`; `progress() -> { tests, logs, drills, streak, training_days }`; `add_log(task, score)`; `save_test(raw)`; `save_drill(drill, score)`; `match_stats() / set_match_stats(...)`; `clips(limit)`; `analyse_clips()` (background thread using `analyzer::runner`, emits `analysis-progress` events and upserts each result); `import_browser_data(json)`.

- [ ] Add `desktop/src-tauri` to the root workspace `members` (one shared `target/`; a separate Tauri target dir would rebuild ONNX Runtime and Tauri again, several GB). Remove the `[profile.*]` sections the template adds (profiles live in the root `Cargo.toml`).
- [ ] Each command is a few lines calling `coach`/`store`/`analyzer`; state = `Mutex<Store>` + config paths. Unit-test the command helpers that build `CoachReport` (pure functions) in `commands/coach.rs`.
- [ ] `cargo build -p aimcoach-desktop`, commit.

### Task 5: UI foundation

**Files:** `desktop/ui/*`: Vite + React + TS, Tailwind 4, `npx shadcn@latest init`, components (button, card, tabs, input, select, checkbox, table, progress, tooltip, dialog, sonner), theme tokens from `app/css/style.css`, `lib/api.ts` (typed `invoke` wrappers, one per command), `lib/types.ts` (mirrors Rust types), `App.tsx` with tab navigation (Coach, Train, Plan, Progress, Clips, Settings) and the last tab in localStorage.

- [ ] Vitest test for `lib/format.ts` and `lib/dates.ts` (pct, msec, dayKey are local-time, weekday Monday=0).
- [ ] `npm run build` passes with no type errors; `npm run tauri dev` opens the window with the nav; commit.

### Task 6: Coach and Plan screens

**Files:** `features/coach/{CoachPage.tsx, RankCard.tsx, MistakeList.tsx, MatchStatsForm.tsx}`, `components/{RankEmblem.tsx, SkillBars.tsx}`, `stores/useCoach.ts`; `features/plan/{PlanPage.tsx, WeekStrip.tsx, BlockList.tsx, StreakGrid.tsx}`, `stores/usePlan.ts`.

- [ ] Stores load through `api.*` and refresh after each change; components are presentational (props in, events out).
- [ ] Vitest + Testing Library: `MistakeList` renders the "Fix first" badge on the first item; `BlockList` toggling calls `onToggle(id, checked)`.
- [ ] Check in the running app against the old app side by side (same sample data after import); commit.

### Task 7: Progress screen

**Files:** `features/progress/{ProgressPage.tsx, ScoreChart.tsx, HistoryTable.tsx, BestsTable.tsx, AimlabLogForm.tsx}`, `stores/useProgress.ts`.

- [ ] Read the `dataviz` skill before writing the chart. Chart of aim score per test over time; tables for history, personal bests, Aim Lab log.
- [ ] Test the log form validation (task required, score > 0); commit.

### Task 8: Train screen (aim drills)

**Files:** `features/train/engine/{phases.ts, flick.ts, precision.ts, tracking.ts, peek.ts, draw.ts, stats.ts}` (port of `range.js` / `range-draw.js`, plain TS, no React), `features/train/{TrainPage.tsx, RangeCanvas.tsx, DrillPicker.tsx, ResultCard.tsx}`.

- [ ] Engine unit tests (Vitest): stats from a list of shots (accuracy, mean time, sd, over/under), the same numbers as `range.js` gives for the same inputs.
- [ ] `RangeCanvas` owns the canvas and the animation loop through refs; it reports finished runs with `onFinish(raw)`, which saves via `api.saveTest` / `api.saveDrill`.
- [ ] Play each drill in the app; commit.

### Task 9: Clips screen and analysis

**Files:** `features/clips/{ClipsPage.tsx, ClipTable.tsx, AnalyseButton.tsx}`, `stores/useClips.ts`.

- [ ] "Analyse new clips" calls `api.analyseClips()`; progress events update a progress bar; the table lists clips with kills, deaths, headshots, shots, killer agent.
- [ ] First run imports the existing `data/analysis/*.json` results into SQLite (command `import_analysis_dir`), so no re-analysis is needed.
- [ ] Commit.

### Task 10: Settings, import, packaging, retire the browser app

- [ ] Settings page: player name, Outplayed folder, FFmpeg path (stored in SQLite `settings`, seeded from `config.json`), "Import data from the browser app" (paste or open the exported JSON).
- [ ] `tauri.conf.json`: bundle the OCR models as resources; the analyser finds them through the resource dir.
- [ ] `npm run tauri build` produces an installer; install, run, analyse a few clips.
- [ ] Delete `app/` once the new app shows the same data; update README; commit.
