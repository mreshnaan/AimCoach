# Aim Coach

Personal Valorant aim coach: records your matches, finds every fight, works out why you won or lost it, and turns that into a training plan (Aim Coach drills + Aim Lab + Valorant practice).

## How it works

```
Valorant running ──► recorder (screen, GPU encoder) ──► recordings/*.mp4 + start time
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
| `recorder/` | `record.py`: waits for Valorant, records while it runs |
| `riot/` | `detect.js`: detects the signed-in player and pulls recent matches from the local Riot Client |
| `analyzer/` | Video analysis. `calibrate.py` saves HUD crops for tuning `hud_regions.py` |
| `app/` | The coaching app (browser) |
| `recordings/`, `clips/`, `data/` | Output (not in git) |

## Run

```
start-recorder.bat                                       # record automatically while Valorant runs
python recorder\record.py --test 5                       # check recording works
node riot\detect.js                                      # Riot Client open and signed in
python analyzer\calibrate.py recordings\<file>.mp4 --every 15
```

Needs: Python 3.10+ with `opencv-python numpy`, Node 18+, FFmpeg (path in `config.json`).

## Status

- [x] Coaching app: aim test, aim rank, mistakes, plan, Aim Lab log, AI coach
- [x] Recorder: auto start/stop with Valorant, NVENC 1080p60, fragmented MP4, size limit
- [x] Riot data: player detection + match history + per-fight timeline (needs a signed-in client to test)
- [ ] Calibrate HUD regions on a real match recording
- [ ] Fight finder: kill feed + ammo counter reading, one clip per kill/death
- [ ] Fight analysis: crosshair placement, misses, reaction time, moving while shooting
- [ ] Per-fight report in the app

## Rules this project keeps

- Screen recording and after-match analysis only. Never reads or changes game memory, never gives live in-game hints.
- The local Riot Client method is unofficial and for personal use. A public release needs a Riot production key with player opt-in.
- Riot login tokens are kept in memory only, never printed or saved.
