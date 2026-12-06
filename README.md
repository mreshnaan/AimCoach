# Aim Coach

Personal Valorant aim coach: records your matches, finds every fight, works out why you won or lost it, and turns that into a training plan (Aim Coach drills + Aim Lab + Valorant practice).

## How it works

```
Valorant running ──► desktop app recorder (FFmpeg, GPU encoder) ──► match video ──► analysed, then deleted
                                                              │
Riot Client (local, no key) ──► riot/detect.js ──► data/matches.json (kills/deaths with game time)
                                                              │
                                   analyzer: sync fights to video, cut a clip per fight,
                                   read kill feed + ammo, measure crosshair placement
                                                              │
                                   app/: coaching report, aim rank, daily plan
```

Syncing: each recording stores `start_epoch_ms`. Each kill from Riot data has
`gameStartMillis + timeSinceGameStartMillis`, so its moment in the video is roughly
`gameStart + gameMs - start_epoch_ms`. The kill feed then fixes the exact frame.

## Folders

| Folder | What |
|---|---|
| `desktop/` | The desktop app (Tauri + React): coach, drills, plan, AI coach, clips, full-match recorder |
| `crates/coach/`, `crates/store/` | Coaching logic and the SQLite database |
| `riot/` | `detect.js`: detects the signed-in player and pulls recent matches from the local Riot Client |
| `crates/analyzer/` | Video analysis in Rust: reads the HUD (kill feed, ammo, shooting error, death screen) with PaddleOCR models via ONNX Runtime |
| `app/` | The coaching app (browser) |
| `recordings/`, `clips/`, `data/` | Output (not in git) |

## Run

```
cd desktop && npm install && npx tauri dev               # the desktop app (Settings > Recording turns the recorder on)
node riot\detect.js                                      # Riot Client open and signed in
cargo build --release -p aimcoach-analyzer               # build the analyser once
target\release\aimcoach-analyze analyze                 # every Valorant clip in the Outplayed folder
target\release\aimcoach-analyze audit                   # check results for misreads
```

Needs: Rust 1.92+, FFmpeg (path in `config.json`), Node 18+.

## Status

- [x] Coaching app: aim test, aim rank, mistakes, plan, Aim Lab log, AI coach
- [x] Recorder (in the desktop app): auto start/stop with Valorant, NVENC/AMF/QSV/x264, fragmented MP4, analysed then deleted, matches kept in SQLite
- [x] Riot data: player detection + match history + per-fight timeline (needs a signed-in client to test)
- [ ] Calibrate HUD regions on a real match recording
- [x] Clip analyser (Rust): kill feed, headshots, ammo/shots, shooting error, death screen; tested on 421 Outplayed clips
- [ ] Fight analysis: crosshair placement, misses, reaction time, moving while shooting
- [ ] Per-fight report in the app

## Rules this project keeps

- Screen recording and after-match analysis only. Never reads or changes game memory, never gives live in-game hints.
- The local Riot Client method is unofficial and for personal use. A public release needs a Riot production key with player opt-in.
- Riot login tokens are kept in memory only, never printed or saved.
