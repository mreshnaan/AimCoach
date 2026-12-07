# Aim Coach

Personal Valorant aim coach for Windows. It measures your aim with built-in drills, reads your matches from video, and turns both into a daily training plan (Aim Coach drills + Aim Lab + Valorant practice), with an AI coach to talk it through.

## What the app does

| Screen | What |
|---|---|
| Coach | Aim score and rank, your biggest mistakes and how to fix them, your Valorant match stats |
| Ask coach | Chat with Claude about your own numbers and routine (your Claude API key; written advice without one) |
| Train | 3D aim range: ball tasks (flick, precision, tracking, peek, spray control) with real guns and recoil, and the coach assessment |
| Plan | Today's training blocks, the week, your streak |
| Progress | Aim score over time, history, personal bests, Aim Lab log |
| Matches | Full matches from the built-in recorder (kept for good, video deleted after analysis), optional Riot Client stats |
| Clips | Outplayed clips, analysed in the background |
| Settings | Riot name, clip source and recorder, FFmpeg, Claude API key, import from the old browser app |

## How it works

```
Valorant running ──► recorder (FFmpeg ddagrab + GPU encoder) ──► match video ─┐
Outplayed clips ─────────────────────────────────────────────────────────────┤
                                                                              ▼
                    analyser (Rust): kill feed, headshots, ammo/shots, shooting error, death screen
                    via PaddleOCR models on ONNX Runtime ──► SQLite (video deleted after analysis)
                                                                              │
Riot Client (local session, no API key, optional) ──► exact ADR, rank, win/loss ┤
                                                                              ▼
                    coach (Rust): aim score, mistakes, daily plan ──► React UI, AI coach (Claude)
```

All data lives in one SQLite file: `%APPDATA%\local.aimcoach.desktop\aimcoach.db`. The Claude API key is kept in Windows Credential Manager.

## Folders

| Folder | What |
|---|---|
| `desktop/` | The app: Tauri 2 shell (`src-tauri/`) and React + TypeScript UI (`src/`) |
| `crates/analyzer/` | Video analysis; also a CLI (`aimcoach-analyze`) |
| `crates/coach/` | Coaching logic: scores, ranks, mistakes, plan |
| `crates/store/` | SQLite schema and repositories |
| `docs/superpowers/plans/` | Implementation plans |

## Install

Run the installer from `target/release/bundle/nsis/` (`Aim Coach_<version>_x64-setup.exe`). The app needs FFmpeg for analysis and recording: install it (`winget install Gyan.FFmpeg`) or set its path in Settings.

## Develop

```
cd desktop
npm install
npx tauri dev                       # run the app
npm test                            # UI tests (Vitest)
npx tauri build                     # installer
cargo test --workspace              # Rust tests (from the repo root)
```

Needs: Rust 1.92+, Node 18+, FFmpeg.

Weapon pack for the range (gun models, sounds, recoil, damage and movement tables) lives only on this computer in
`%APPDATA%\local.aimcoach.desktop\weapon-pack\`. Nothing from it is committed or bundled. The importer that built it was
removed (it is still in git history, before the commit that deleted `tools/`). Without the pack the range uses one
built-in rifle and you stand still.

Analyser CLI, for checking results on a folder of clips:

```
cargo build --release -p aimcoach-analyzer
target\release\aimcoach-analyze analyze    # every Valorant clip in the Outplayed folder (config.json)
target\release\aimcoach-analyze audit      # check results for misreads
```

## Status

- [x] Desktop app: coach, 3D aim range, plan, progress, AI coach, clips, settings
- [x] Clip analyser (Rust): tested on 421 Outplayed clips, within 1% of the original Python analyser
- [x] Built-in recorder: auto start/stop with Valorant, NVENC/AMF/QSV/x264, analysed then deleted, matches kept
- [x] Riot Client stats (optional): match history, ADR, rank, win/loss, fight timeline
- [ ] Split a recorded session into single matches using the Riot match times
- [x] Import any video; per-video report: fights, moving/spraying while shooting, top mistakes with range drills
- [ ] Fight analysis from the picture: crosshair placement, reaction time

## Rules this project keeps

- Screen recording and after-match analysis only. Never reads or changes game memory, never gives live in-game hints.
- The local Riot Client method is unofficial and for personal use. A public release needs a Riot production key with player opt-in.
- Riot login tokens are kept in memory only, never printed or saved.
- The AI coach gets your aim and match numbers, never your Riot name or your videos.
