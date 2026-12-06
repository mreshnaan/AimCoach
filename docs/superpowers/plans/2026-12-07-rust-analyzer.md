# Rust Analyser Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Python clip analyser (`analyzer/*.py`) with a Rust library + command-line tool that reads the same Outplayed Valorant clips and writes the same JSON results, so no Python is needed.

**Architecture:** One Rust crate, `crates/analyzer`, in a Cargo workspace at the repo root. Frames come from the installed FFmpeg through a pipe (raw BGR). Text is read with the same PaddleOCR v4 ONNX models RapidOCR uses, run through the `ort` crate, with RapidOCR's pre/post-processing ported line by line. The HUD readers, kill feed logic and death screen parser are straight ports of `hud.py`, `readers.py` and `clip.py`. Python stays as the reference until the Rust output matches it on the 30 sample clips; then it is removed.

**Tech Stack:** Rust 2021 (toolchain 1.100), `ort` 2.0.0-rc.15 (ONNX Runtime 1.31, binaries downloaded at build time), `imageproc` 0.27 (contours, homography), `image` 0.25 (PNG), `regex`, `serde`/`serde_json`, `clap` 4, `chrono`, `anyhow`, `windows-sys` (process priority). FFmpeg/ffprobe 9.1 from `config.json`.

**Later plans (not in this one):** Plan 2: Tauri desktop app with React + Vite + TypeScript + Zustand + shadcn/ui, coaching logic (diagnose, plan, rank) moved into a Rust `coach` crate, and the analyser called from the app. Plan 3: per-fight report screen.

## Global Constraints

- Output JSON per clip keeps the Python schema exactly: `file, duration, kills[{t,victim,headshot}], deaths[{t,killer,headshot?}], shots[{t,count,firing_err,movement_err}], death_report{t,killer_agent,killer,opponents[{name,dealt,taken,you_killed,killed_you}]}|null, feed[{t,killer,victim,killer_team,victim_team,headshot,conf}], ocr_calls, recorded_at`.
- Results go to `data/analysis/<clip file stem>.json`; a clip counts as done when any result has the same clip key (`Valorant_<M>-<D>-<YYYY>_<h>-<m>-<s>-<ms>`).
- Only Valorant clips: a file whose name or parent path contains "valorant" (case-insensitive). Other games are skipped and counted.
- Screen recording analysis only. Never read or change game memory.
- OCR models: `ch_PP-OCRv4_det_infer.onnx`, `ch_PP-OCRv4_rec_infer.onnx` (Apache-2.0, from `rapidocr_onnxruntime` 1.4.4). The character list is read from the rec model's `character` metadata.
- Sampling: 10 frames per second (`step = round(fps / 10)`), `t = round(index / fps, 2)`.
- Analysis runs below normal process priority on Windows.
- Parity acceptance: on the 30 clips in `data/samples`, at least 27 clips have identical kills, deaths and death-report killer agent to the Python reference, and total kills / deaths / shots each within 3%.
- Every source file under 300 lines, tests included (check: `Get-ChildItem crates -Recurse -Include *.rs | ? { (Get-Content $_).Count -ge 300 }` prints nothing). Reusable helpers live in their own modules. SOLID: one responsibility per module; the analysis depends on traits, not on concrete OCR/video.

## Structure rules (added 2026-12-07, override the file layout in the tasks below)

The code blocks in each task stay valid; they are placed in these files instead:

| Plan file | Split into |
|---|---|
| `src/image.rs` | `src/image/mod.rs` (Bgr, Gray, crop, HSV, in_range), `src/image/resize.rs` (taps, cubic weights, resize), `src/image/template.rs` (`match_ccoeff_normed_max`, moved out of hud) |
| `src/readers.rs` | `src/readers/mod.rs` (types + re-exports), `names.rs` (norm, same_name, is_name, agent_name), `feed.rs` (killfeed, merge_feed), `numbers.rs` (magazine, degrees), `report.rs` (death_report); each with its own `#[cfg(test)]` tests |
| `src/hud.rs` | `src/hud/mod.rs` (Region, crop, text_mask, changed), `src/hud/colour.rs` (row_fill, feed_bars, has_red_bar, team masks, team_at, white), `src/hud/headshot.rs` |
| `src/ocr/mod.rs` | adds `pub trait TextReader { fn read(&mut self, crop: &Bgr, detail: bool) -> Result<Vec<OcrItem>>; fn read_one(&mut self, crop: &Bgr) -> Result<String>; }`, implemented by `Ocr`; `lines()` moves to `src/ocr/lines.rs` |
| `src/clip.rs` | `src/clip/mod.rs` (`analyse(path, player, reader, tools)` = probe + frames + `analyse_frames`), `src/clip/result.rs` (ClipResult, Kill, Death, Shot), `src/clip/watch.rs` (Watch, FeedWatch), `src/clip/frames.rs` (`analyse_frames<R: TextReader>(frames: impl Iterator<Item = Result<(usize, Bgr)>>, info: &VideoInfo, player: &str, reader: &mut R)`: the per-frame loop, testable with synthetic frames and a fake reader) |
| CLI worker pool | `src/runner.rs`: `analyse_all(clips: Vec<PathBuf>, opts: &RunOptions, on_done: impl FnMut(RunEvent))`, reused by the desktop app in Plan 2; `src/bin/aimcoach-analyze/main.rs` (args, dispatch) and `src/bin/aimcoach-analyze/print.rs` (audit and parity output) |

---

## File Structure

```
Cargo.toml                                  workspace
crates/analyzer/
  Cargo.toml
  models/ch_PP-OCRv4_det_infer.onnx         copied from the RapidOCR package (Task 1)
  models/ch_PP-OCRv4_rec_infer.onnx
  templates/headshot.png                    moved from analyzer/templates
  src/lib.rs                                module list, re-exports
  src/image.rs                              Bgr/Gray images, crop, HSV, in_range, cv2-equivalent resizes
  src/difflib.rs                            Python difflib.SequenceMatcher.ratio()
  src/readers.rs                            OCR text -> values (port of readers.py)
  src/hud.rs                                HUD regions and colour tests (port of hud.py)
  src/ocr/mod.rs                            Ocr engine: read(), read_one(), lines()
  src/ocr/geom.rs                           min-area rectangles, box scoring, box expansion, rotated crops
  src/ocr/det.rs                            text detection (DB model + post-processing)
  src/ocr/rec.rs                            text recognition (CRNN model + CTC decoding)
  src/video.rs                              ffprobe info + ffmpeg frame pipe
  src/config.rs                             config.json, repo root, %VAR% expansion
  src/clips.rs                              clip discovery, clip key, recording time
  src/clip.rs                               analyse one clip -> ClipResult (port of clip.py)
  src/audit.rs                              misread checks over saved results (port of audit.py)
  src/parity.rs                             compare Rust results with the Python reference
  src/bin/aimcoach-analyze.rs               CLI: analyze | audit | parity
  tests/fixtures/                           crops + expected values from Python (Task 1)
  tests/image_ops.rs, tests/hud_fixtures.rs, tests/ocr_fixtures.rs, tests/video.rs
tools/make_fixtures.py                      one-off: dumps fixtures + reference JSON (deleted in Task 11)
```

---

### Task 1: Reference data from the Python analyser

Fixtures freeze what the Python code reads today, so every Rust component can be tested against it.

**Files:**
- Create: `tools/make_fixtures.py`
- Create: `crates/analyzer/models/*.onnx` (copies), `crates/analyzer/templates/headshot.png` (copy)
- Create (generated): `crates/analyzer/tests/fixtures/crops/*.png`, `crates/analyzer/tests/fixtures/expected.json`, `crates/analyzer/tests/fixtures/frames/*.png`, `data/reference/*.json`

**Interfaces:**
- Produces: `expected.json` with schema
  `{"cases":[{"id":str,"crops":{"killfeed":file,"killfeed_tall":file,"mag":file,"fire_err":file,"move_err":file,"report":file},"feed_bars":[[top,height]...],"red_bar":bool,"text_mask":str(3072 chars of 0/1),"read_killfeed":[[text,x,y,conf]...],"read_report":[[text,x,y,conf]...]|null,"read_one":{"mag":str,"fire_err":str,"move_err":str},"team_at":[[x,y,"ally"|"enemy"|null]...],"headshot":[[x,y,bool]...]}],"frames":[{"clip":str,"index":int,"file":str}]}`
  and `data/reference/<stem>.json` = Python results for each clip in `data/samples`.

- [ ] **Step 1: Write the fixture script**

```python
"""One-off: freeze what the Python analyser reads, as fixtures for the Rust port.

Usage: .venv\\Scripts\\python tools\\make_fixtures.py
Writes crates/analyzer/tests/fixtures/ and data/reference/. Deleted with the Python analyser (Task 11).
"""
import json
import shutil
import sys
from pathlib import Path

import cv2

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "analyzer"))
import clip  # noqa: E402
import clips  # noqa: E402
import hud  # noqa: E402
import ocr  # noqa: E402

FIX = ROOT / "crates" / "analyzer" / "tests" / "fixtures"
SAMPLES = ROOT / "data" / "samples"
REGIONS = ["killfeed", "killfeed_tall", "mag", "fire_err", "move_err", "report"]
FRAME_CLIPS = 3  # full frames saved for the video decoder test (about 1.5 MB each)


def frame_at(cap, index):
    cap.set(cv2.CAP_PROP_POS_FRAMES, index)
    ok, frame = cap.read()
    return frame if ok else None


def case(frame, cid):
    crops = {r: hud.crop(frame, r) for r in REGIONS}
    names = {}
    for r, c in crops.items():
        names[r] = f"{cid}_{r}.png"
        cv2.imwrite(str(FIX / "crops" / names[r]), c)
    kf, tall, rep = crops["killfeed"], crops["killfeed_tall"], crops["report"]
    items = ocr.read(kf)
    red = hud.has_red_bar(rep)
    return {
        "id": cid, "crops": names,
        "feed_bars": [list(b) for b in hud.feed_bars(kf)],
        "red_bar": bool(red),
        "text_mask": "".join("1" if v else "0" for v in hud.text_mask(kf).ravel()),
        "read_killfeed": [[t, x, y, c] for t, x, y, c in items],
        "read_report": [[t, x, y, c] for t, x, y, c in ocr.read(rep, detail=True)] if red else None,
        "read_one": {r: ocr.read_one(crops[r]) for r in ("mag", "fire_err", "move_err")},
        "team_at": [[x, y, hud.team_at(kf, x, y)] for _, x, y, _ in items],
        "headshot": [[x, y, bool(hud.headshot(tall, x, y))] for _, x, y, _ in items],
    }


def main():
    (FIX / "crops").mkdir(parents=True, exist_ok=True)
    (FIX / "frames").mkdir(parents=True, exist_ok=True)
    models = ROOT / "crates" / "analyzer" / "models"
    models.mkdir(parents=True, exist_ok=True)
    pkg = Path(sys.prefix) / "Lib" / "site-packages" / "rapidocr_onnxruntime" / "models"
    for m in ("ch_PP-OCRv4_det_infer.onnx", "ch_PP-OCRv4_rec_infer.onnx"):
        shutil.copy2(pkg / m, models / m)
    tpl = ROOT / "crates" / "analyzer" / "templates"
    tpl.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / "analyzer" / "templates" / "headshot.png", tpl / "headshot.png")

    found, _ = clips.find([SAMPLES])
    cases, frames = [], []
    for n, path in enumerate(found):
        cap = cv2.VideoCapture(str(path))
        count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        picks = [count // 4, count // 2, 3 * count // 4]
        for idx in range(0, count, 3):  # first settled death screen, if any
            f = frame_at(cap, idx)
            if f is not None and hud.has_red_bar(hud.crop(f, "report")):
                picks.append(min(count - 1, idx + 30))
                break
        for idx in picks:
            f = frame_at(cap, idx)
            if f is not None:
                cases.append(case(f, f"{path.stem[:8]}_{idx}"))
        if n < FRAME_CLIPS:
            f = frame_at(cap, 30)
            name = f"{path.stem[:8]}_f30.png"
            cv2.imwrite(str(FIX / "frames" / name), f)
            frames.append({"clip": path.name, "index": 30, "file": name})
        cap.release()
        print(f"{path.name[:40]}: {len(picks)} cases", flush=True)
    (FIX / "expected.json").write_text(json.dumps({"cases": cases, "frames": frames}, ensure_ascii=False, indent=1),
                                       encoding="utf-8")

    ref = ROOT / "data" / "reference"
    ref.mkdir(parents=True, exist_ok=True)
    cfg = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
    for path in found:
        res = clip.analyse(path, cfg["player_name"]).to_dict()
        res["recorded_at"] = clips.recorded_at(path).isoformat(timespec="seconds")
        (ref / f"{path.stem}.json").write_text(json.dumps(res, indent=1, ensure_ascii=False), encoding="utf-8")
        print("reference", path.name[:40], flush=True)


if __name__ == "__main__":
    main()
```

- [ ] **Step 2: Run it**

Run: `.venv\Scripts\python tools\make_fixtures.py`
Expected: about 30 lines `...: 3 cases` or `4 cases`, then 30 `reference ...` lines; `crates/analyzer/tests/fixtures/expected.json` exists with ~100 cases; `data/reference/` holds 30 JSON files.

- [ ] **Step 3: Check the fixture contents**

Run: `.venv\Scripts\python -c "import json;d=json.load(open('crates/analyzer/tests/fixtures/expected.json',encoding='utf-8'));c=d['cases'];print(len(c),sum(x['red_bar'] for x in c),sum(len(x['read_killfeed']) for x in c))"`
Expected: about 100 cases, at least 10 with a red bar, at least 100 kill feed words. If fewer than 10 red bars, add more death-screen picks (step through more indices) before going on: the death screen parser needs them.

- [ ] **Step 4: Commit**

```bash
git add tools/make_fixtures.py crates/analyzer/models crates/analyzer/templates crates/analyzer/tests/fixtures
git commit -m "test: freeze Python analyser readings as fixtures for the Rust port"
```

---

### Task 2: Workspace and image operations

**Files:**
- Create: `Cargo.toml`, `crates/analyzer/Cargo.toml`, `crates/analyzer/src/lib.rs`, `crates/analyzer/src/image.rs`
- Test: `crates/analyzer/tests/image_ops.rs`
- Modify: `.gitignore` (add `target/`)

**Interfaces:**
- Produces:
  - `pub struct Bgr { pub w: usize, pub h: usize, pub data: Vec<u8> }` (B,G,R bytes; also used for HSV with H,S,V in channels 0,1,2)
  - `pub struct Gray { pub w: usize, pub h: usize, pub data: Vec<u8> }`
  - `Bgr::new(w,h)`, `Bgr::load_png(&Path) -> Result<Bgr>`, `Bgr::is_empty()`, `Bgr::px(x,y) -> [u8;3]`, `Bgr::crop(x0,y0,x1,y1) -> Bgr`, `Bgr::to_hsv() -> Bgr`, `Bgr::resize_linear(w,h)`, `Bgr::resize_cubic(w,h)`, `Bgr::pad_vertical(pad) -> Bgr`, `Bgr::from_gray(&Gray) -> Bgr`, `Bgr::channel(c) -> Gray`
  - `Gray::new(w,h)`, `Gray::from_luma_png(&[u8]) -> Result<Gray>`, `Gray::resize_linear(w,h)`, `Gray::resize_area(w,h)`
  - `pub fn in_range(hsv: &Bgr, lo: [u8;3], hi: [u8;3]) -> Gray` (255 inside, 0 outside)

- [ ] **Step 1: Workspace files**

`Cargo.toml`:
```toml
[workspace]
resolver = "2"
members = ["crates/analyzer"]

[profile.release]
codegen-units = 1
lto = true
opt-level = 3

[profile.dev.package."*"]
opt-level = 2
```

`crates/analyzer/Cargo.toml`:
```toml
[package]
name = "aimcoach-analyzer"
version = "0.1.0"
edition = "2021"
publish = false

[lib]
name = "analyzer"

[dependencies]
anyhow = "1"
chrono = { version = "0.4", default-features = false, features = ["clock"] }
clap = { version = "4", features = ["derive"] }
image = { version = "0.25", default-features = false, features = ["png"] }
imageproc = { version = "0.27", default-features = false }
ort = "=2.0.0-rc.15"
regex = "1"
serde = { version = "1", features = ["derive"] }
serde_json = "1"

[target.'cfg(windows)'.dependencies]
windows-sys = { version = "0.59", features = ["Win32_Foundation", "Win32_System_Threading"] }
```

`crates/analyzer/src/lib.rs`:
```rust
//! Aim Coach clip analyser: reads Valorant HUD text from Outplayed clips.
pub mod image;
```

Append `target/` to `.gitignore`.

- [ ] **Step 2: Write the failing tests** (expected values were measured with cv2 5.1)

`crates/analyzer/tests/image_ops.rs`:
```rust
use analyzer::image::{in_range, Bgr, Gray};

fn bgr(w: usize, h: usize, px: &[[u8; 3]]) -> Bgr {
    Bgr { w, h, data: px.iter().flatten().copied().collect() }
}

fn close(a: &[u8], b: &[u8]) {
    assert_eq!(a.len(), b.len());
    for (i, (x, y)) in a.iter().zip(b).enumerate() {
        assert!((*x as i32 - *y as i32).abs() <= 1, "pixel {i}: {x} vs {y}");
    }
}

#[test]
fn hsv_matches_opencv() {
    let img = bgr(6, 1, &[[255, 255, 255], [0, 0, 255], [40, 200, 30], [200, 180, 20], [90, 90, 90], [30, 60, 250]]);
    let hsv = img.to_hsv();
    let want: Vec<u8> = [[0, 0, 255], [0, 255, 255], [62, 217, 200], [93, 229, 200], [0, 0, 90], [4, 224, 250]]
        .iter().flatten().copied().collect();
    assert_eq!(hsv.data, want);
}

#[test]
fn in_range_is_inclusive() {
    let hsv = bgr(2, 1, &[[10, 60, 185], [10, 61, 185]]);
    assert_eq!(in_range(&hsv, [0, 0, 185], [180, 60, 255]).data, vec![255, 0]);
}

#[test]
fn linear_resize_matches_opencv() {
    let g = Gray { w: 3, h: 2, data: vec![0, 50, 100, 150, 200, 250] };
    close(&g.resize_linear(5, 3).data, &[0, 20, 50, 80, 100, 75, 95, 125, 155, 175, 150, 170, 200, 230, 250]);
    let b = Gray { w: 6, h: 6, data: (0..36).map(|v| (v * 7) as u8).collect() };
    close(&b.resize_linear(4, 3).data, &[23, 33, 44, 54, 107, 117, 128, 138, 191, 201, 212, 222]);
}

#[test]
fn cubic_resize_matches_opencv() {
    let img = bgr(3, 2, &[[0; 3], [50; 3], [100; 3], [150; 3], [200; 3], [250; 3]]);
    let out = img.resize_cubic(6, 4).channel(0);
    close(&out.data, &[0, 0, 18, 51, 75, 89, 29, 44, 67, 101, 124, 139, 111, 126, 149, 183, 206, 221, 161, 175, 199,
                       232, 255, 255]);
}

#[test]
fn area_resize_matches_opencv() {
    let b = Gray { w: 6, h: 6, data: (0..36).map(|v| (v * 7) as u8).collect() };
    close(&b.resize_area(4, 3).data, &[23, 33, 44, 54, 107, 117, 128, 138, 191, 201, 212, 222]);
}

#[test]
fn crop_clamps_like_numpy() {
    let img = Bgr::new(4, 4);
    let c = img.crop(2, 3, 10, 10);
    assert_eq!((c.w, c.h), (2, 1));
}
```

- [ ] **Step 3: Run to see them fail**

Run: `cargo test -p aimcoach-analyzer --test image_ops`
Expected: compile errors (`to_hsv`, `resize_linear` ... not found).

- [ ] **Step 4: Implement `crates/analyzer/src/image.rs`**

```rust
//! 8-bit images and the OpenCV operations the analyser uses, giving the same numbers as cv2
//! (resizes within 1 grey level: OpenCV uses fixed-point maths, this uses f32 with the same taps).
use std::path::Path;

use anyhow::{Context, Result};

/// A 3-channel image, row-major, OpenCV channel order (B, G, R). HSV images reuse it with H, S, V.
#[derive(Clone, Debug, PartialEq)]
pub struct Bgr {
    pub w: usize,
    pub h: usize,
    pub data: Vec<u8>,
}

/// A 1-channel image. Masks use 0 and 255.
#[derive(Clone, Debug, PartialEq)]
pub struct Gray {
    pub w: usize,
    pub h: usize,
    pub data: Vec<u8>,
}

impl Bgr {
    pub fn new(w: usize, h: usize) -> Self {
        Bgr { w, h, data: vec![0; w * h * 3] }
    }

    pub fn load_png(path: &Path) -> Result<Bgr> {
        let rgb = ::image::open(path).with_context(|| format!("open {}", path.display()))?.to_rgb8();
        let (w, h) = (rgb.width() as usize, rgb.height() as usize);
        let mut data = rgb.into_raw();
        for p in data.chunks_exact_mut(3) {
            p.swap(0, 2);
        }
        Ok(Bgr { w, h, data })
    }

    pub fn is_empty(&self) -> bool {
        self.w == 0 || self.h == 0
    }

    pub fn px(&self, x: usize, y: usize) -> [u8; 3] {
        let i = (y * self.w + x) * 3;
        [self.data[i], self.data[i + 1], self.data[i + 2]]
    }

    /// Rows y0..y1, columns x0..x1, clamped to the image like a numpy slice.
    pub fn crop(&self, x0: usize, y0: usize, x1: usize, y1: usize) -> Bgr {
        let (x1, y1) = (x1.min(self.w), y1.min(self.h));
        let (x0, y0) = (x0.min(x1), y0.min(y1));
        let w = x1 - x0;
        let mut data = Vec::with_capacity(w * (y1 - y0) * 3);
        for y in y0..y1 {
            let s = (y * self.w + x0) * 3;
            data.extend_from_slice(&self.data[s..s + w * 3]);
        }
        Bgr { w, h: y1 - y0, data }
    }

    /// cv2.COLOR_BGR2HSV for 8-bit images (H 0..180), with OpenCV's fixed-point tables.
    pub fn to_hsv(&self) -> Bgr {
        const SHIFT: i32 = 12;
        let mut data = Vec::with_capacity(self.data.len());
        for p in self.data.chunks_exact(3) {
            let (b, g, r) = (p[0] as i32, p[1] as i32, p[2] as i32);
            let v = b.max(g).max(r);
            let diff = v - b.min(g).min(r);
            let s = if v == 0 { 0 } else {
                let sdiv = ((255 << SHIFT) as f64 / v as f64).round_ties_even() as i32;
                (diff * sdiv + (1 << (SHIFT - 1))) >> SHIFT
            };
            let h = if diff == 0 { 0 } else {
                let hdiv = ((180 << SHIFT) as f64 / (6.0 * diff as f64)).round_ties_even() as i32;
                let raw = if v == r { g - b } else if v == g { b - r + 2 * diff } else { r - g + 4 * diff };
                let h = (raw * hdiv + (1 << (SHIFT - 1))) >> SHIFT;
                if h < 0 { h + 180 } else { h }
            };
            data.extend_from_slice(&[h as u8, s as u8, v as u8]);
        }
        Bgr { w: self.w, h: self.h, data }
    }

    pub fn resize_linear(&self, w: usize, h: usize) -> Bgr {
        Bgr { w, h, data: resize(&self.data, self.w, self.h, 3, w, h, Kernel::Linear) }
    }

    pub fn resize_cubic(&self, w: usize, h: usize) -> Bgr {
        Bgr { w, h, data: resize(&self.data, self.w, self.h, 3, w, h, Kernel::Cubic) }
    }

    /// Black rows added above and below (cv2.copyMakeBorder with BORDER_CONSTANT 0).
    pub fn pad_vertical(&self, pad: usize) -> Bgr {
        let mut data = vec![0; pad * self.w * 3];
        data.extend_from_slice(&self.data);
        data.extend(std::iter::repeat(0).take(pad * self.w * 3));
        Bgr { w: self.w, h: self.h + 2 * pad, data }
    }

    pub fn from_gray(g: &Gray) -> Bgr {
        Bgr { w: g.w, h: g.h, data: g.data.iter().flat_map(|&v| [v, v, v]).collect() }
    }

    pub fn channel(&self, c: usize) -> Gray {
        Gray { w: self.w, h: self.h, data: self.data.chunks_exact(3).map(|p| p[c]).collect() }
    }
}

impl Gray {
    pub fn new(w: usize, h: usize) -> Self {
        Gray { w, h, data: vec![0; w * h] }
    }

    pub fn from_luma_png(bytes: &[u8]) -> Result<Gray> {
        let g = ::image::load_from_memory(bytes)?.to_luma8();
        Ok(Gray { w: g.width() as usize, h: g.height() as usize, data: g.into_raw() })
    }

    pub fn resize_linear(&self, w: usize, h: usize) -> Gray {
        Gray { w, h, data: resize(&self.data, self.w, self.h, 1, w, h, Kernel::Linear) }
    }

    pub fn resize_area(&self, w: usize, h: usize) -> Gray {
        Gray { w, h, data: resize(&self.data, self.w, self.h, 1, w, h, Kernel::Area) }
    }
}

/// cv2.inRange on an HSV image: 255 where every channel is within [lo, hi].
pub fn in_range(hsv: &Bgr, lo: [u8; 3], hi: [u8; 3]) -> Gray {
    let data = hsv.data.chunks_exact(3)
        .map(|p| if (0..3).all(|c| p[c] >= lo[c] && p[c] <= hi[c]) { 255 } else { 0 })
        .collect();
    Gray { w: hsv.w, h: hsv.h, data }
}

#[derive(Clone, Copy)]
enum Kernel {
    Linear,
    Cubic,
    Area,
}

/// Source taps (index, weight) for each destination coordinate along one axis.
fn taps(src: usize, dst: usize, kernel: Kernel) -> Vec<Vec<(usize, f32)>> {
    let scale = src as f64 / dst as f64;
    let last = src as i64 - 1;
    let clamp = |i: i64| i.clamp(0, last) as usize;
    (0..dst).map(|d| match kernel {
        Kernel::Area if scale >= 1.0 => {
            // cv2 computeResizeAreaTab: the source cells covered by this destination cell
            let (f1, f2) = (d as f64 * scale, (d + 1) as f64 * scale);
            let (s1, s2) = (f1.ceil(), f2.floor());
            let cell = scale.min(src as f64 - f1);
            let mut t = Vec::new();
            if s1 - f1 > 1e-3 {
                t.push((clamp(s1 as i64 - 1), ((s1 - f1) / cell) as f32));
            }
            for s in s1 as i64..s2 as i64 {
                t.push((clamp(s), (1.0 / cell) as f32));
            }
            if f2 - s2 > 1e-3 {
                t.push((clamp(s2 as i64), ((f2 - s2).min(1.0).min(cell) / cell) as f32));
            }
            t
        }
        Kernel::Linear | Kernel::Area => {
            let fx = (d as f64 + 0.5) * scale - 0.5;
            let mut sx = fx.floor() as i64;
            let mut f = fx - sx as f64;
            if sx < 0 {
                f = 0.0;
                sx = 0;
            }
            if sx >= last {
                f = 0.0;
                sx = last;
            }
            vec![(clamp(sx), (1.0 - f) as f32), (clamp(sx + 1), f as f32)]
        }
        Kernel::Cubic => {
            let fx = (d as f64 + 0.5) * scale - 0.5;
            let sx = fx.floor() as i64;
            cubic_weights(fx - sx as f64).iter().enumerate()
                .map(|(k, w)| (clamp(sx - 1 + k as i64), *w as f32)).collect()
        }
    }).collect()
}

/// OpenCV bicubic weights (A = -0.75) for taps at -1, 0, 1, 2 around the sample.
pub(crate) fn cubic_weights(x: f64) -> [f64; 4] {
    const A: f64 = -0.75;
    let c0 = ((A * (x + 1.0) - 5.0 * A) * (x + 1.0) + 8.0 * A) * (x + 1.0) - 4.0 * A;
    let c1 = ((A + 2.0) * x - (A + 3.0)) * x * x + 1.0;
    let c2 = ((A + 2.0) * (1.0 - x) - (A + 3.0)) * (1.0 - x) * (1.0 - x) + 1.0;
    [c0, c1, c2, 1.0 - c0 - c1 - c2]
}

/// Separable resize: horizontal pass into f32 rows, then vertical pass, rounded like cv2's saturate_cast.
fn resize(src: &[u8], sw: usize, sh: usize, ch: usize, dw: usize, dh: usize, kernel: Kernel) -> Vec<u8> {
    if sw == 0 || sh == 0 || dw == 0 || dh == 0 {
        return vec![0; dw * dh * ch];
    }
    let (tx, ty) = (taps(sw, dw, kernel), taps(sh, dh, kernel));
    let mut rows = vec![0f32; sh * dw * ch];
    for y in 0..sh {
        for (x, t) in tx.iter().enumerate() {
            for c in 0..ch {
                rows[(y * dw + x) * ch + c] = t.iter().map(|&(s, w)| src[(y * sw + s) * ch + c] as f32 * w).sum();
            }
        }
    }
    let mut out = vec![0u8; dw * dh * ch];
    for (y, t) in ty.iter().enumerate() {
        for x in 0..dw * ch {
            let v: f32 = t.iter().map(|&(s, w)| rows[s * dw * ch + x] * w).sum();
            out[y * dw * ch + x] = v.round_ties_even().clamp(0.0, 255.0) as u8;
        }
    }
    out
}
```

- [ ] **Step 5: Run the tests**

Run: `cargo test -p aimcoach-analyzer --test image_ops`
Expected: 6 passed. (The first build downloads ONNX Runtime; that takes a few minutes once.)

- [ ] **Step 6: Commit**

```bash
git add Cargo.toml crates/analyzer/Cargo.toml crates/analyzer/src .gitignore crates/analyzer/tests/image_ops.rs
git commit -m "feat(analyzer-rs): workspace and OpenCV-equivalent image operations"
```

---

### Task 3: Text readers (port of readers.py)

**Files:**
- Create: `crates/analyzer/src/difflib.rs`, `crates/analyzer/src/readers.rs`
- Modify: `crates/analyzer/src/lib.rs`
- Test: unit tests inside `readers.rs` and `difflib.rs`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `difflib::ratio(a: &str, b: &str) -> f64`
  - `pub struct OcrItem { pub text: String, pub x: f64, pub y: f64, pub conf: f64 }` (defined in `readers.rs`, re-exported by `ocr`)
  - `#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)] #[serde(rename_all = "lowercase")] pub enum Team { Ally, Enemy }`
  - `pub struct FeedEntry { pub t: f64, pub killer: String, pub victim: String, pub killer_team: Option<Team>, pub victim_team: Option<Team>, pub headshot: bool, pub conf: f64 }` (Serialize/Deserialize, `#[serde(default)]` on all but killer/victim)
  - `pub struct Opponent { pub name: String, pub dealt: Option<i64>, pub taken: Option<i64>, pub you_killed: bool, pub killed_you: bool }`
  - `pub struct DeathReport { pub t: f64, pub killer_agent: Option<String>, pub killer: Option<String>, pub opponents: Vec<Opponent> }`
  - `same_name(&str,&str) -> bool`, `is_name(&str) -> bool`, `killfeed(&[Vec<OcrItem>]) -> Vec<(OcrItem, OcrItem)>`, `merge_feed(&mut Vec<FeedEntry>, Vec<FeedEntry>, t: f64) -> usize` (number added), `magazine(&str) -> Option<i64>`, `degrees(&str) -> Option<f64>`, `agent_name(&str) -> String`, `death_report(&[(String, f64, f64)]) -> Option<DeathReport>` (with `t = 0.0`)

- [ ] **Step 1: difflib with its test** (`crates/analyzer/src/difflib.rs`; values from Python's difflib)

```rust
//! Python difflib.SequenceMatcher(None, a, b).ratio() on characters. The analyser's name matching was
//! tuned with it, so the same algorithm (Ratcliff-Obershelp, no junk) is used. Names are short, so
//! Python's autojunk (only for 200+ items) never applies.
use std::collections::HashMap;

pub fn ratio(a: &str, b: &str) -> f64 {
    let (a, b): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let total = a.len() + b.len();
    if total == 0 {
        return 1.0;
    }
    let mut b2j: HashMap<char, Vec<usize>> = HashMap::new();
    for (j, c) in b.iter().enumerate() {
        b2j.entry(*c).or_default().push(j);
    }
    let mut matched = 0;
    let mut queue = vec![(0, a.len(), 0, b.len())];
    while let Some((alo, ahi, blo, bhi)) = queue.pop() {
        let (i, j, k) = longest_match(&a, &b2j, alo, ahi, blo, bhi);
        if k > 0 {
            matched += k;
            if alo < i && blo < j {
                queue.push((alo, i, blo, j));
            }
            if i + k < ahi && j + k < bhi {
                queue.push((i + k, ahi, j + k, bhi));
            }
        }
    }
    2.0 * matched as f64 / total as f64
}

fn longest_match(a: &[char], b2j: &HashMap<char, Vec<usize>>, alo: usize, ahi: usize, blo: usize, bhi: usize)
    -> (usize, usize, usize) {
    let (mut besti, mut bestj, mut best) = (alo, blo, 0);
    let mut j2len: HashMap<usize, usize> = HashMap::new();
    for i in alo..ahi {
        let mut next = HashMap::new();
        for &j in b2j.get(&a[i]).map(Vec::as_slice).unwrap_or(&[]) {
            if j < blo {
                continue;
            }
            if j >= bhi {
                break;
            }
            let k = j.checked_sub(1).and_then(|p| j2len.get(&p)).copied().unwrap_or(0) + 1;
            next.insert(j, k);
            if k > best {
                (besti, bestj, best) = (i + 1 - k, j + 1 - k, k);
            }
        }
        j2len = next;
    }
    (besti, bestj, best)
}

#[cfg(test)]
mod tests {
    use super::ratio;

    #[test]
    fn matches_python_difflib() {
        for (a, b, want) in [("eurus", "urus", 0.888889), ("eurus", "burus", 0.8), ("fo1", "wasabinick", 0.0),
                             ("omen", "cmen", 0.75), ("abcd", "bcda", 0.75), ("sanzzz", "eurus", 0.181818)] {
            assert!((ratio(a, b) - want).abs() < 1e-6, "{a} {b}: {}", ratio(a, b));
        }
    }
}
```

- [ ] **Step 2: readers with tests ported from `tests/test_readers.py`** (`crates/analyzer/src/readers.rs`)

```rust
//! Turn OCR text from each HUD region into values (port of readers.py). Pure functions.
use std::sync::LazyLock;

use regex::Regex;
use serde::{Deserialize, Serialize};

use crate::difflib::ratio;

pub const MIN_NAME: usize = 3; // Riot game names are 3-16 characters
pub const MAX_NAME: usize = 16;
pub const SAME_NAME: f64 = 0.75; // similarity at which two OCR readings count as the same player
pub const REPEAT_S: f64 = 6.0; // one player cannot die twice this quickly: a second entry is a re-read
pub const MAX_DEGREES: f64 = 25.0; // running shots reach ~11 degrees; far above that is a misread
const ROW_GAP: f64 = 0.07;
const ROW_BELOW: f64 = 0.035;

static NOISE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)client\s*fps|shooting\s*error|spectators|network|packet|show\s*/?\s*hide|toggle|\[").unwrap()
});
static NON_WORD: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[\W_]").unwrap());
static NUMBER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\d+").unwrap());
static DEGREES: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(\d+[.,]\d{1,2})").unwrap());
static O_AS_ZERO: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[oO]([.,]\d)").unwrap());
static KILLED_BY: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)KILLED\s*BY\s*").unwrap());
// The first letter is often misread (DUTGOING, QUTGOING, lNCOMING); a misread header must not become the killer.
static HEADER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)COMBAT\s*REPORT|UTGOING|NCOMING").unwrap());
static FOOTER: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^(TIME|ABILITY|AMOUNT)$|ROUND\s*ONGOING|SHOW\s*/?\s*HIDE").unwrap());

pub const AGENTS: [&str; 29] = ["Astra", "Breach", "Brimstone", "Chamber", "Clove", "Cypher", "Deadlock", "Fade",
    "Gekko", "Harbor", "Iso", "Jett", "KAY/O", "Killjoy", "Miks", "Neon", "Omen", "Phoenix", "Raze", "Reyna", "Sage",
    "Skye", "Sova", "Tejo", "Veto", "Viper", "Vyse", "Waylay", "Yoru"];

/// One word read by OCR, with its centre in the crop's pixels.
#[derive(Clone, Debug, PartialEq)]
pub struct OcrItem {
    pub text: String,
    pub x: f64,
    pub y: f64,
    pub conf: f64,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Team {
    Ally,
    Enemy,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct FeedEntry {
    #[serde(default)]
    pub t: f64,
    pub killer: String,
    pub victim: String,
    #[serde(default)]
    pub killer_team: Option<Team>,
    #[serde(default)]
    pub victim_team: Option<Team>,
    #[serde(default)]
    pub headshot: bool,
    #[serde(default)]
    pub conf: f64,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Opponent {
    pub name: String,
    pub dealt: Option<i64>,
    pub taken: Option<i64>,
    pub you_killed: bool,
    pub killed_you: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct DeathReport {
    pub t: f64,
    pub killer_agent: Option<String>,
    pub killer: Option<String>,
    pub opponents: Vec<Opponent>,
}

fn norm(name: &str) -> String {
    NON_WORD.replace_all(&name.to_lowercase(), "").into_owned() // letters of any script
}

/// OCR often clips or misreads a letter ('Urus', 'Eurs', 'Burus' for 'Eurus').
pub fn same_name(a: &str, b: &str) -> bool {
    let (a, b) = (norm(a), norm(b));
    if a.is_empty() || b.is_empty() {
        return false;
    }
    let (la, lb) = (a.chars().count(), b.chars().count());
    if la >= MIN_NAME && lb >= MIN_NAME && (a.contains(&b) || b.contains(&a)) {
        return true;
    }
    ratio(&a, &b) >= SAME_NAME
}

pub fn is_name(w: &str) -> bool {
    let n = norm(w);
    let len = n.chars().count();
    (MIN_NAME..=MAX_NAME).contains(&len) && !n.chars().all(char::is_numeric) && !NOISE.is_match(w)
}

/// Kill feed rows -> (killer word, victim word). A row reads 'killer [gun] victim'; self-kills are dropped.
pub fn killfeed(rows: &[Vec<OcrItem>]) -> Vec<(OcrItem, OcrItem)> {
    rows.iter().filter_map(|row| {
        let words: Vec<&OcrItem> = row.iter().filter(|w| is_name(&w.text)).collect();
        (words.len() >= 2 && !same_name(&words[0].text, &words[words.len() - 1].text))
            .then(|| (words[0].clone(), words[words.len() - 1].clone()))
    }).collect()
}

/// Add new entries to `feed`, stamped with `t`; returns how many were added. Repeats are ignored: the same
/// killer and victim, or the same victim killed by the same team within REPEAT_S (a misread killer name).
/// For a repeat the more confident read is kept. A revive (ally killer) is a different team, so a later
/// death of the revived player still counts.
pub fn merge_feed(feed: &mut Vec<FeedEntry>, entries: Vec<FeedEntry>, t: f64) -> usize {
    let mut added = 0;
    for mut e in entries {
        let same = feed.iter().position(|f| same_name(&e.victim, &f.victim)
            && (same_name(&e.killer, &f.killer) || (e.killer_team == f.killer_team && t - f.t <= REPEAT_S)));
        match same {
            None => {
                e.t = t;
                feed.push(e);
                added += 1;
            }
            Some(i) => {
                let f = &mut feed[i];
                if e.conf > f.conf && !same_name(&e.killer, &f.killer) {
                    f.killer = e.killer;
                    f.conf = e.conf;
                }
            }
        }
    }
    added
}

/// '28' -> 28. Valorant magazines hold at most 100 rounds (Odin).
pub fn magazine(text: &str) -> Option<i64> {
    let v: i64 = NUMBER.find(text)?.as_str().parse().ok()?;
    (v <= 100).then_some(v)
}

/// '0.28°' -> 0.28; unreadable or impossible (over MAX_DEGREES) -> None. OCR reads 0 as o/O.
pub fn degrees(text: &str) -> Option<f64> {
    let text = O_AS_ZERO.replace_all(&text.replace(' ', ""), "0$1").into_owned();
    let v: f64 = DEGREES.captures(&text)?[1].replace(',', ".").parse().ok()?;
    (v <= MAX_DEGREES).then_some(v)
}

fn title(text: &str) -> String {
    let mut out = String::new();
    let mut prev_letter = false;
    for c in text.chars() {
        if c.is_alphabetic() {
            if prev_letter { out.extend(c.to_lowercase()) } else { out.extend(c.to_uppercase()) }
        } else {
            out.push(c);
        }
        prev_letter = c.is_alphabetic();
    }
    out
}

/// Snap an OCR'd agent name to the closest known agent ('Cmen' -> 'Omen'); unknown names stay as read.
pub fn agent_name(text: &str) -> String {
    let n = norm(text);
    let mut best = (AGENTS[0], -1.0);
    for a in AGENTS {
        let r = ratio(&norm(a), &n);
        if r > best.1 {
            best = (a, r); // first best wins, like Python's max()
        }
    }
    if best.1 >= 0.6 { best.0.to_string() } else { title(text) }
}

fn is_digits(t: &str) -> bool {
    !t.is_empty() && t.chars().all(|c| c.is_ascii_digit())
}

/// Death screen OCR items (text, x, y) with x, y as 0..1 of the panel -> the report, or None.
/// Panel: title, killer name on a red bar, then the combat report table (your damage | name | their damage).
pub fn death_report(items: &[(String, f64, f64)]) -> Option<DeathReport> {
    let title_text = items.iter().find(|(t, _, _)| KILLED_BY.is_match(t)).map(|(t, _, _)| t.as_str());
    let header_ys: Vec<f64> = items.iter().filter(|(t, _, _)| HEADER.is_match(t)).map(|i| i.2).collect();
    if title_text.is_none() && header_ys.is_empty() {
        return None;
    }
    let agent = KILLED_BY.replace_all(title_text.unwrap_or(""), "").trim().to_string();
    let killer_agent = (!agent.is_empty()).then(|| agent_name(&agent));
    let header_y = if header_ys.is_empty() { 1.0 } else { header_ys.iter().copied().fold(f64::NEG_INFINITY, f64::max) };
    let first_header = header_ys.iter().copied().fold(1.0_f64, f64::min);
    let footer_y = items.iter().filter(|(t, _, y)| *y > header_y && FOOTER.is_match(t)).map(|i| i.2).fold(1.0_f64, f64::min);

    let mut killer: Option<(&str, f64)> = None;
    for (t, x, y) in items {
        if *y < first_header && *x < 0.6 && is_name(t) && !t.to_uppercase().contains("KILLED") && !HEADER.is_match(t)
            && killer.map_or(true, |(_, ky)| *y > ky) {
            killer = Some((t, *y)); // lowest name above the table; first wins ties
        }
    }

    let table: Vec<&(String, f64, f64)> =
        items.iter().filter(|(t, _, y)| header_y < *y && *y < footer_y && !HEADER.is_match(t)).collect();
    let mut names: Vec<(f64, &str)> = table.iter()
        .filter(|(t, x, _)| 0.35 < *x && *x < 0.75 && is_name(t)).map(|(t, _, y)| (*y, t.as_str())).collect();
    names.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(b.1)));
    let mut rows: Vec<Opponent> = names.iter().map(|(_, t)| Opponent {
        name: t.to_string(), dealt: None, taken: None, you_killed: false, killed_you: false }).collect();
    for (t, x, y) in &table {
        if (0.35 < *x && *x < 0.75) || !(is_digits(t) || t.to_uppercase().contains("KILLED")) {
            continue;
        }
        let fit = names.iter().enumerate().map(|(i, (ny, _))| (ny - y, i))
            .filter(|(d, _)| -ROW_BELOW <= *d && *d <= ROW_GAP)
            .min_by(|a, b| a.0.abs().total_cmp(&b.0.abs()));
        let Some((_, i)) = fit else { continue };
        let row = &mut rows[i];
        let left = *x < 0.3;
        if is_digits(t) {
            let v = t.parse().ok();
            let slot = if left { &mut row.dealt } else { &mut row.taken };
            if matches!(slot, None | Some(0)) { // Python: row[side] or int(t)
                *slot = v;
            }
        } else if left {
            row.you_killed = true;
        } else {
            row.killed_you = true;
        }
    }
    Some(DeathReport { t: 0.0, killer_agent, killer: killer.map(|(k, _)| k.to_string()), opponents: rows })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn it(t: &str, x: f64, y: f64) -> (String, f64, f64) {
        (t.to_string(), x, y)
    }

    fn word(t: &str, x: f64, y: f64) -> OcrItem {
        OcrItem { text: t.into(), x, y, conf: 1.0 }
    }

    fn entry(killer: &str, victim: &str, team: Option<Team>, conf: f64) -> FeedEntry {
        FeedEntry { killer: killer.into(), victim: victim.into(), killer_team: team, conf, ..Default::default() }
    }

    #[test]
    fn death_report_reads_killer_and_table() {
        let items = [it("KILLEDBYFADE", 0.51, 0.26), it("08", 0.22, 0.47), it("QwQkern126", 0.15, 0.52),
            it("Genio", 0.93, 0.52), it("OUTGOING", 0.12, 0.59), it("COMBATREPORT", 0.50, 0.59),
            it("INCOMING", 0.89, 0.59), it("113", 0.13, 0.69), it("255", 0.89, 0.67), it("QwQkern126", 0.56, 0.72),
            it("KILLEDYOU", 0.88, 0.72), it("195", 0.13, 0.80), it("KILLED", 0.13, 0.85), it("Heng Funny", 0.56, 0.85),
            it("[N]SHOW/HIDE REPORT [MB3]TOGGLEMOUSECURSOR", 0.51, 0.92)];
        let r = death_report(&items).unwrap();
        assert_eq!(r.killer_agent.as_deref(), Some("Fade"));
        assert_eq!(r.killer.as_deref(), Some("QwQkern126"));
        assert_eq!(r.opponents[0], Opponent { name: "QwQkern126".into(), dealt: Some(113), taken: Some(255),
                                              you_killed: false, killed_you: true });
        assert_eq!(r.opponents[1].name, "Heng Funny");
        assert_eq!(r.opponents[1].dealt, Some(195));
        assert!(r.opponents[1].you_killed);
    }

    #[test]
    fn death_report_without_title_uses_table() {
        let items = [it("WasabiNick", 0.10, 0.17), it("UwU", 0.95, 0.17), it("OUTGOING", 0.08, 0.23),
            it("COMBAT REPORT", 0.50, 0.23), it("INCOMING", 0.92, 0.23), it("39", 0.12, 0.31), it("144", 0.90, 0.31),
            it("WasabiNick", 0.55, 0.34), it("KILLEDYOU", 0.92, 0.34), it("156", 0.12, 0.38), it("KILLED", 0.12, 0.42),
            it("Heng Funny", 0.55, 0.42)];
        let r = death_report(&items).unwrap();
        assert_eq!(r.killer_agent, None);
        assert_eq!(r.killer.as_deref(), Some("WasabiNick"));
        assert!(r.opponents[0].killed_you);
        assert_eq!(r.opponents[0].taken, Some(144));
    }

    #[test]
    fn death_report_misread_header_is_not_the_killer() {
        let items = [it("KILLEDBYJETT", 0.5, 0.10), it("DaglokKING", 0.15, 0.17), it("DUTGOING", 0.08, 0.225),
            it("COMBAT REPORT", 0.50, 0.23), it("lNCOMING", 0.92, 0.226), it("140", 0.90, 0.31),
            it("DaglokKING", 0.55, 0.31), it("KILLEDYOU", 0.92, 0.31)];
        let r = death_report(&items).unwrap();
        assert_eq!(r.killer.as_deref(), Some("DaglokKING"));
        assert_eq!(r.opponents.iter().map(|o| o.name.as_str()).collect::<Vec<_>>(), vec!["DaglokKING"]);
    }

    #[test]
    fn death_report_none_without_panel() {
        assert_eq!(death_report(&[it("Eurus", 0.5, 0.5), it("28", 0.1, 0.1)]), None);
    }

    #[test]
    fn killfeed_rows_noise_and_self_kills() {
        let row = |ws: &[&str]| ws.iter().enumerate().map(|(i, w)| word(w, i as f64 * 50.0, 10.0)).collect::<Vec<_>>();
        let rows = vec![row(&["HayaXXVI", "-1-", "Hush"]), row(&["ClientFPS", "Shooting Error"]), row(&["SanZzz", "1"]),
                        row(&["WasabiNick", "WasabiNick"])];
        let got: Vec<(String, String)> = killfeed(&rows).into_iter().map(|(k, v)| (k.text, v.text)).collect();
        assert_eq!(got, vec![("HayaXXVI".to_string(), "Hush".to_string())]);
    }

    #[test]
    fn same_name_tolerates_ocr_slips() {
        for m in ["Urus", "Eurs", "Burus", "eurus"] {
            assert!(same_name("Eurus", m), "{m}");
        }
        assert!(!same_name("Eurus", "SanZzz"));
    }

    #[test]
    fn merge_feed_skips_repeats() {
        let mut feed = vec![];
        assert_eq!(merge_feed(&mut feed, vec![entry("Eurus", "QwQkern126", None, 0.0)], 1.0), 1);
        assert_eq!(merge_feed(&mut feed, vec![entry("Urus", "QwQkern126", None, 0.0)], 1.5), 0);
    }

    #[test]
    fn numbers() {
        assert_eq!(magazine("28"), Some(28));
        assert_eq!(magazine(""), None);
        assert_eq!(degrees("0.28°"), Some(0.28));
        assert_eq!(degrees("To.28%"), Some(0.28));
        assert_eq!(degrees("garbage"), None);
    }

    #[test]
    fn degrees_rejects_impossible_errors() {
        assert_eq!(degrees("80.85°"), None);
        assert_eq!(degrees("11.20°"), Some(11.2));
    }

    #[test]
    fn agent_name_snaps_ocr_slips() {
        assert_eq!(agent_name("Cmen"), "Omen");
        assert_eq!(agent_name("BRIMSTONE"), "Brimstone");
        assert_eq!(agent_name("KAYO"), "KAY/O");
        assert_eq!(agent_name("Zzyzx"), "Zzyzx");
    }

    #[test]
    fn names_in_any_script() {
        let row = vec![word("IceRayy", 50.0, 10.0), word("山川菊美", 300.0, 10.0)];
        let got: Vec<(String, String)> = killfeed(&[row]).into_iter().map(|(k, v)| (k.text, v.text)).collect();
        assert_eq!(got, vec![("IceRayy".to_string(), "山川菊美".to_string())]);
        assert!(same_name("Ёжик", "ёжик"));
    }

    #[test]
    fn merge_feed_keeps_clearer_read_of_same_kill() {
        let mut feed = vec![];
        merge_feed(&mut feed, vec![entry("FO1", "SanZzz", Some(Team::Enemy), 0.6)], 24.7);
        assert_eq!(merge_feed(&mut feed, vec![entry("WasabiNick", "SanZzz", Some(Team::Enemy), 0.98)], 25.3), 0);
        assert_eq!(feed.len(), 1);
        assert_eq!((feed[0].killer.as_str(), feed[0].victim.as_str()), ("WasabiNick", "SanZzz"));
    }

    #[test]
    fn merge_feed_revive_then_death_are_two_entries() {
        let mut feed = vec![];
        merge_feed(&mut feed, vec![entry("Eurus", "pOtatoCorner", Some(Team::Ally), 0.0)], 3.7);
        assert_eq!(merge_feed(&mut feed, vec![entry("QwQkern126", "pOtatoCorner", Some(Team::Enemy), 0.0)], 5.6), 1);
        assert_eq!(feed.len(), 2);
    }
}
```

Add to `lib.rs`:
```rust
pub mod difflib;
pub mod readers;
```

- [ ] **Step 3: Run the tests**

Run: `cargo test -p aimcoach-analyzer --lib`
Expected: 14 passed (1 difflib + 13 readers).

- [ ] **Step 4: Commit**

```bash
git add crates/analyzer/src
git commit -m "feat(analyzer-rs): port kill feed, number and death screen readers"
```

---

### Task 4: HUD regions and colour tests (port of hud.py)

**Files:**
- Create: `crates/analyzer/src/hud.rs`
- Modify: `crates/analyzer/src/lib.rs` (`pub mod hud;`)
- Test: `crates/analyzer/tests/hud_fixtures.rs`

**Interfaces:**
- Consumes: `image::{Bgr, Gray, in_range}` (Task 2), `readers::Team` (Task 3).
- Produces: `pub enum Region { Killfeed, KillfeedTall, Mag, FireErr, MoveErr, Report, Center }`, `crop(&Bgr, Region) -> Bgr`, `text_mask(&Bgr) -> Vec<bool>` (96x32, row-major), `changed(&Bgr, Option<&Bgr>, f64) -> bool`, `feed_bars(&Bgr) -> Vec<(usize, usize)>`, `has_red_bar(&Bgr) -> bool`, `team_at(&Bgr, f64, f64) -> Option<Team>`, `headshot(&Bgr, f64, f64) -> bool`

- [ ] **Step 1: Fixture test** (`crates/analyzer/tests/hud_fixtures.rs`)

```rust
use std::path::PathBuf;

use analyzer::hud;
use analyzer::image::Bgr;
use analyzer::readers::Team;
use serde_json::Value;

pub fn fixtures() -> (PathBuf, Value) {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    let v = serde_json::from_str(&std::fs::read_to_string(dir.join("expected.json")).unwrap()).unwrap();
    (dir, v)
}

fn load(dir: &PathBuf, case: &Value, region: &str) -> Bgr {
    Bgr::load_png(&dir.join("crops").join(case["crops"][region].as_str().unwrap())).unwrap()
}

#[test]
fn hud_readings_match_python() {
    let (dir, v) = fixtures();
    let (mut total, mut bad) = (0, vec![]);
    for case in v["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap();
        let kf = load(&dir, case, "killfeed");
        let tall = load(&dir, case, "killfeed_tall");
        let bars: Vec<(usize, usize)> = case["feed_bars"].as_array().unwrap().iter()
            .map(|b| (b[0].as_u64().unwrap() as usize, b[1].as_u64().unwrap() as usize)).collect();
        total += 1;
        if hud::feed_bars(&kf) != bars { bad.push(format!("{id} feed_bars")); }
        if hud::has_red_bar(&load(&dir, case, "report")) != case["red_bar"].as_bool().unwrap() {
            bad.push(format!("{id} red_bar"));
        }
        let mask: String = hud::text_mask(&kf).iter().map(|b| if *b { '1' } else { '0' }).collect();
        let diff = mask.chars().zip(case["text_mask"].as_str().unwrap().chars()).filter(|(a, b)| a != b).count();
        if diff > 15 { bad.push(format!("{id} text_mask differs in {diff} of 3072")); } // < 0.5%: below the 2% change threshold
        for t in case["team_at"].as_array().unwrap() {
            let want = match t[2].as_str() { Some("ally") => Some(Team::Ally), Some("enemy") => Some(Team::Enemy), _ => None };
            total += 1;
            if hud::team_at(&kf, t[0].as_f64().unwrap(), t[1].as_f64().unwrap()) != want { bad.push(format!("{id} team_at {t}")); }
        }
        for h in case["headshot"].as_array().unwrap() {
            total += 1;
            if hud::headshot(&tall, h[0].as_f64().unwrap(), h[1].as_f64().unwrap()) != h[2].as_bool().unwrap() {
                bad.push(format!("{id} headshot {h}"));
            }
        }
    }
    println!("{} of {total} readings differ: {bad:#?}", bad.len());
    assert!(bad.len() * 100 <= total, "more than 1% of HUD readings differ from Python");
}
```

- [ ] **Step 2: Run it to see it fail**

Run: `cargo test -p aimcoach-analyzer --test hud_fixtures`
Expected: compile error, `hud` not found.

- [ ] **Step 3: Implement `crates/analyzer/src/hud.rs`**

```rust
//! Valorant HUD regions as fractions of a 16:9 frame, and colour tests on them (port of hud.py).
use std::sync::LazyLock;

use crate::image::{in_range, Bgr, Gray};
use crate::readers::Team;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Region {
    /// "killer [gun] victim" rows, top right. Stops above the Client FPS / Shooting Error box.
    Killfeed,
    /// Same top-left as Killfeed; reaches the full height of a bottom row (for the headshot icon).
    KillfeedTall,
    /// Magazine count (left number of "28 | 37").
    Mag,
    /// Shooting Error: yellow number = firing (spray) error.
    FireErr,
    /// Shooting Error: cyan number = movement error.
    MoveErr,
    /// Death screen: KILLED BY + combat report, found by its red killer-name bar.
    Report,
    /// Around the crosshair.
    Center,
}

impl Region {
    pub fn rect(self) -> (f64, f64, f64, f64) {
        match self {
            Region::Killfeed => (0.70, 0.075, 0.295, 0.118),
            Region::KillfeedTall => (0.70, 0.075, 0.295, 0.15),
            Region::Mag => (0.662, 0.925, 0.035, 0.05),
            Region::FireErr => (0.979, 0.208, 0.021, 0.019),
            Region::MoveErr => (0.979, 0.226, 0.021, 0.017),
            Region::Report => (0.78, 0.22, 0.215, 0.56),
            Region::Center => (0.40, 0.35, 0.20, 0.30),
        }
    }
}

const MASK_W: usize = 96;
const MASK_H: usize = 32;
const FEED_WIDTH_720P: f64 = 377.0; // kill feed crop width the headshot template was cut at
const HEADSHOT_MATCH: f32 = 0.6;

static HEADSHOT: LazyLock<Gray> =
    LazyLock::new(|| Gray::from_luma_png(include_bytes!("../templates/headshot.png")).expect("headshot template"));

pub fn crop(frame: &Bgr, r: Region) -> Bgr {
    let (x, y, rw, rh) = r.rect();
    let (w, h) = (frame.w as f64, frame.h as f64);
    frame.crop((x * w) as usize, (y * h) as usize, ((x + rw) * w) as usize, ((y + rh) * h) as usize)
}

/// White HUD text only (bright, unsaturated), shrunk to 96x32: the game world behind is mostly ignored.
pub fn text_mask(img: &Bgr) -> Vec<bool> {
    let m = in_range(&img.to_hsv(), [0, 0, 185], [180, 60, 255]);
    m.resize_area(MASK_W, MASK_H).data.iter().map(|&v| v > 96).collect()
}

/// True when the HUD text in two crops differs by more than `threshold` of the mask pixels.
pub fn changed(a: &Bgr, b: Option<&Bgr>, threshold: f64) -> bool {
    let Some(b) = b else { return true };
    let (ma, mb) = (text_mask(a), text_mask(b));
    ma.iter().zip(&mb).filter(|(x, y)| x != y).count() as f64 / ma.len() as f64 > threshold
}

fn row_fill(mask: &Gray) -> Vec<f64> {
    (0..mask.h).map(|y| {
        let row = &mask.data[y * mask.w..(y + 1) * mask.w];
        row.iter().filter(|&&v| v > 0).count() as f64 / mask.w.max(1) as f64
    }).collect()
}

/// Kill feed entries sit on solid green/red bars. Returns the bars' (top, height) rows, quantised by 4:
/// a cheap signature that only changes when an entry appears, moves or disappears.
pub fn feed_bars(img: &Bgr) -> Vec<(usize, usize)> {
    let sat = in_range(&img.to_hsv(), [0, 110, 90], [180, 255, 255]);
    let rows: Vec<bool> = row_fill(&sat).into_iter().map(|f| f > 0.25).collect();
    let (mut bars, mut start) = (vec![], None);
    for (y, on) in rows.iter().copied().chain([false]).enumerate() {
        match (on, start) {
            (true, None) => start = Some(y),
            (false, Some(s)) => {
                if y - s >= 6 {
                    bars.push((s / 4, (y - s) / 4));
                }
                start = None;
            }
            _ => {}
        }
    }
    bars
}

/// The death screen's killer name sits on a solid red bar spanning the panel.
pub fn has_red_bar(img: &Bgr) -> bool {
    if img.is_empty() {
        return false;
    }
    let hsv = img.to_hsv();
    let (a, b) = (in_range(&hsv, [0, 120, 120], [8, 255, 255]), in_range(&hsv, [172, 120, 120], [180, 255, 255]));
    let red = Gray { w: a.w, h: a.h, data: a.data.iter().zip(&b.data).map(|(x, y)| x | y).collect() };
    let full = row_fill(&red).iter().filter(|&&f| f > 0.6).count();
    full as f64 / red.h as f64 >= 0.02
}

/// (ally, enemy) kill feed bar colour masks. Ally bars are teal and paler than the red enemy bars.
fn team_masks(img: &Bgr) -> (Vec<bool>, Vec<bool>) {
    let hsv = img.to_hsv();
    hsv.data.chunks_exact(3).map(|p| {
        let bar = p[1] > 40 && p[2] > 90;
        (bar && (70..=95).contains(&p[0]), bar && (p[0] <= 10 || p[0] >= 170))
    }).unzip()
}

/// Bar colour around the word centred at (x, y) in crop pixels: Ally (teal), Enemy (red) or None.
pub fn team_at(img: &Bgr, x: f64, y: f64) -> Option<Team> {
    const HALF_W: i64 = 30;
    const HALF_H: i64 = 6;
    let (x, y) = (x as i64, y as i64);
    let patch = img.crop((x - HALF_W).max(0) as usize, (y - HALF_H).max(0) as usize,
                         (x + HALF_W).max(0) as usize, (y + HALF_H).max(0) as usize);
    if patch.is_empty() {
        return None;
    }
    let (ally, enemy) = team_masks(&patch);
    let (a, e) = (ally.iter().filter(|&&v| v).count(), enemy.iter().filter(|&&v| v).count());
    if (a.max(e) as f64) < (patch.w * patch.h) as f64 * 0.15 {
        return None;
    }
    Some(if a > e { Team::Ally } else { Team::Enemy })
}

fn white(img: &Bgr) -> Gray {
    in_range(&img.to_hsv(), [0, 0, 185], [180, 70, 255])
}

/// `img` is the KillfeedTall crop. True when the entry whose victim name is centred at (x, y) shows the
/// headshot icon, just left of where the killer's bar colour meets the victim's.
pub fn headshot(img: &Bgr, x: f64, y: f64) -> bool {
    let scale = img.w as f64 / FEED_WIDTH_720P;
    let tpl = if (scale - 1.0).abs() < 0.05 { HEADSHOT.clone() } else {
        HEADSHOT.resize_linear((HEADSHOT.w as f64 * scale).round_ties_even() as usize,
                               (HEADSHOT.h as f64 * scale).round_ties_even() as usize)
    };
    let (th, tw) = (tpl.h as f64, tpl.w);
    let band = img.crop(0, (y - th / 2.0 - 3.0).trunc().max(0.0) as usize, img.w, (y + th / 2.0 + 3.0).trunc().max(0.0) as usize);
    if band.is_empty() {
        return false;
    }
    let (teal_m, red_m) = team_masks(&band);
    let col_mean = |m: &[bool]| -> Vec<f64> {
        (0..band.w).map(|c| (0..band.h).filter(|&r| m[r * band.w + c]).count() as f64 / band.h as f64).collect()
    };
    let (teal, red) = (col_mean(&teal_m), col_mean(&red_m));
    let xi = x as i64;
    let span = (xi - 40).max(0) as usize..((xi + 40).max(0) as usize).min(band.w);
    let sum = |v: &[f64]| v.get(span.clone()).map_or(0.0, |s| s.iter().sum::<f64>());
    let victim = if sum(&red) >= sum(&teal) { red } else { teal };
    let gap = 8usize.max(tw / 2);
    let mut edge = xi.max(0) as usize;
    while edge > gap {
        let window = &victim[(edge - gap).min(victim.len())..edge.min(victim.len())];
        if window.is_empty() || window.iter().cloned().fold(f64::MIN, f64::max) <= 0.2 {
            break;
        }
        edge -= 1;
    }
    let win = white(&band.crop(edge.saturating_sub(2 * tw), 0, edge + 4, band.h));
    if win.h < tpl.h || win.w < tw {
        return false;
    }
    match_ccoeff_normed_max(&win, &tpl) >= HEADSHOT_MATCH
}

/// Best cv2.matchTemplate(TM_CCOEFF_NORMED) score of `tpl` slid over `img`.
fn match_ccoeff_normed_max(img: &Gray, tpl: &Gray) -> f32 {
    let n = (tpl.w * tpl.h) as f64;
    let t_mean = tpl.data.iter().map(|&v| v as f64).sum::<f64>() / n;
    let t: Vec<f64> = tpl.data.iter().map(|&v| v as f64 - t_mean).collect();
    let t_norm = t.iter().map(|v| v * v).sum::<f64>().sqrt();
    let mut best = f64::MIN;
    for oy in 0..=img.h - tpl.h {
        for ox in 0..=img.w - tpl.w {
            let (mut sum, mut sum2, mut num) = (0.0, 0.0, 0.0);
            for ty in 0..tpl.h {
                for tx in 0..tpl.w {
                    let v = img.data[(oy + ty) * img.w + ox + tx] as f64;
                    sum += v;
                    sum2 += v * v;
                    num += v * t[ty * tpl.w + tx];
                }
            }
            let denom = (sum2 - sum * sum / n).max(0.0).sqrt() * t_norm;
            // OpenCV: a flat window (denominator ~0) scores 0 unless the numerator is also tiny
            let r = if num.abs() < denom { num / denom } else if num.abs() < denom * 1.125 { num.signum() } else { 0.0 };
            best = best.max(r);
        }
    }
    best as f32
}
```

- [ ] **Step 4: Run the fixture test**

Run: `cargo test -p aimcoach-analyzer --test hud_fixtures -- --nocapture`
Expected: PASS, printing how many readings differ (target 0). Investigate any `feed_bars` or `red_bar` difference before moving on: those gate every OCR call.

- [ ] **Step 5: Commit**

```bash
git add crates/analyzer/src/hud.rs crates/analyzer/src/lib.rs crates/analyzer/tests/hud_fixtures.rs
git commit -m "feat(analyzer-rs): port HUD regions, bar colours and headshot icon match"
```

---

### Task 5: OCR geometry (RapidOCR's box maths)

**Files:**
- Create: `crates/analyzer/src/ocr/geom.rs`, `crates/analyzer/src/ocr/mod.rs` (only `pub mod geom;` and the `OcrItem` re-export for now)
- Modify: `crates/analyzer/src/lib.rs` (`pub mod ocr;`)
- Test: unit tests in `geom.rs`

**Interfaces:**
- Consumes: `image::{Bgr, cubic_weights}` (Task 2).
- Produces: `pub type Pt = (f64, f64); pub type Quad = [Pt; 4];`, `min_area_rect(&[Pt]) -> (Quad, f64, f64)`, `mini_box(&[Pt]) -> (Quad, f64)`, `box_score_fast(pred: &[f32], w: usize, h: usize, q: &Quad) -> f32`, `unclip(q: &Quad, ratio: f64) -> Quad`, `order_clockwise(q: &Quad) -> Quad`, `clip_quad(q: &Quad, w: usize, h: usize) -> Quad`, `sorted_boxes(Vec<Quad>) -> Vec<Quad>`, `rotate_crop(img: &Bgr, q: &Quad) -> Bgr`

- [ ] **Step 1: Write `geom.rs` with its tests**

```rust
//! Box geometry from RapidOCR's DB post-processing, ported without OpenCV.
use imageproc::geometric_transformations::Projection;

use crate::image::{cubic_weights, Bgr};

pub type Pt = (f64, f64);
pub type Quad = [Pt; 4];

fn cross(o: Pt, a: Pt, b: Pt) -> f64 {
    (a.0 - o.0) * (b.1 - o.1) - (a.1 - o.1) * (b.0 - o.0)
}

fn dist(a: Pt, b: Pt) -> f64 {
    ((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)).sqrt()
}

fn hull(points: &[Pt]) -> Vec<Pt> {
    let mut p = points.to_vec();
    p.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.total_cmp(&b.1)));
    p.dedup();
    if p.len() < 3 {
        return p;
    }
    let mut lower: Vec<Pt> = vec![];
    for &q in &p {
        while lower.len() >= 2 && cross(lower[lower.len() - 2], lower[lower.len() - 1], q) <= 0.0 {
            lower.pop();
        }
        lower.push(q);
    }
    let mut upper: Vec<Pt> = vec![];
    for &q in p.iter().rev() {
        while upper.len() >= 2 && cross(upper[upper.len() - 2], upper[upper.len() - 1], q) <= 0.0 {
            upper.pop();
        }
        upper.push(q);
    }
    lower.pop();
    upper.pop();
    lower.extend(upper);
    lower
}

/// cv2.minAreaRect + cv2.boxPoints: the smallest rotated rectangle around the points, as
/// (corners, side along the chosen edge, the other side).
pub fn min_area_rect(points: &[Pt]) -> (Quad, f64, f64) {
    let h = hull(points);
    match h.len() {
        0 => return ([(0.0, 0.0); 4], 0.0, 0.0),
        1 => return ([h[0]; 4], 0.0, 0.0),
        2 => return ([h[0], h[1], h[1], h[0]], dist(h[0], h[1]), 0.0),
        _ => {}
    }
    let mut best: Option<(f64, Quad, f64, f64)> = None;
    for i in 0..h.len() {
        let (a, b) = (h[i], h[(i + 1) % h.len()]);
        let len = dist(a, b);
        if len == 0.0 {
            continue;
        }
        let u = ((b.0 - a.0) / len, (b.1 - a.1) / len);
        let v = (-u.1, u.0);
        let (mut umin, mut umax, mut vmin, mut vmax) = (f64::MAX, f64::MIN, f64::MAX, f64::MIN);
        for p in &h {
            let (pu, pv) = (p.0 * u.0 + p.1 * u.1, p.0 * v.0 + p.1 * v.1);
            (umin, umax, vmin, vmax) = (umin.min(pu), umax.max(pu), vmin.min(pv), vmax.max(pv));
        }
        let area = (umax - umin) * (vmax - vmin);
        if best.map_or(true, |b| area < b.0) {
            let at = |s: f64, t: f64| (s * u.0 + t * v.0, s * u.1 + t * v.1);
            best = Some((area, [at(umin, vmin), at(umax, vmin), at(umax, vmax), at(umin, vmax)], umax - umin, vmax - vmin));
        }
    }
    let (_, q, w, hgt) = best.unwrap();
    (q, w, hgt)
}

/// RapidOCR get_mini_boxes: the min-area rectangle with corners ordered top-left, top-right,
/// bottom-right, bottom-left, and its shorter side.
pub fn mini_box(points: &[Pt]) -> (Quad, f64) {
    let (q, w, h) = min_area_rect(points);
    let mut p = q.to_vec();
    p.sort_by(|a, b| a.0.total_cmp(&b.0)); // stable, like Python's sorted
    let (i1, i4) = if p[1].1 > p[0].1 { (0, 1) } else { (1, 0) };
    let (i2, i3) = if p[3].1 > p[2].1 { (2, 3) } else { (3, 2) };
    ([p[i1], p[i2], p[i3], p[i4]], w.min(h))
}

fn inside_or_on(q: &[(i64, i64); 4], x: i64, y: i64) -> bool {
    let mut sign = 0i64;
    for i in 0..4 {
        let (a, b) = (q[i], q[(i + 1) % 4]);
        let c = (b.0 - a.0) * (y - a.1) - (b.1 - a.1) * (x - a.0);
        if c != 0 {
            if sign != 0 && c.signum() != sign {
                return false;
            }
            sign = c.signum();
        }
    }
    true
}

/// RapidOCR box_score_fast: mean of the probability map inside the box.
pub fn box_score_fast(pred: &[f32], w: usize, h: usize, q: &Quad) -> f32 {
    let clampx = |v: f64| (v as i64).clamp(0, w as i64 - 1);
    let clampy = |v: f64| (v as i64).clamp(0, h as i64 - 1);
    let xmin = clampx(q.iter().map(|p| p.0).fold(f64::MAX, f64::min).floor());
    let xmax = clampx(q.iter().map(|p| p.0).fold(f64::MIN, f64::max).ceil());
    let ymin = clampy(q.iter().map(|p| p.1).fold(f64::MAX, f64::min).floor());
    let ymax = clampy(q.iter().map(|p| p.1).fold(f64::MIN, f64::max).ceil());
    let local = q.map(|p| ((p.0 - xmin as f64) as i64, (p.1 - ymin as f64) as i64));
    let (mut sum, mut n) = (0.0f64, 0usize);
    for y in ymin..=ymax {
        for x in xmin..=xmax {
            if inside_or_on(&local, x - xmin, y - ymin) {
                sum += pred[y as usize * w + x as usize] as f64;
                n += 1;
            }
        }
    }
    if n == 0 { 0.0 } else { (sum / n as f64) as f32 }
}

/// RapidOCR unclip on a rectangle: grow every side by area * ratio / perimeter. pyclipper works on whole
/// pixels, so the corners are truncated before and rounded after, as it does.
pub fn unclip(q: &Quad, ratio: f64) -> Quad {
    let area = (0..4).map(|i| q[i].0 * q[(i + 1) % 4].1 - q[(i + 1) % 4].0 * q[i].1).sum::<f64>().abs() / 2.0;
    let len: f64 = (0..4).map(|i| dist(q[i], q[(i + 1) % 4])).sum();
    let d = area * ratio / len;
    let qi = q.map(|p| (p.0.trunc(), p.1.trunc()));
    let c = ((qi[0].0 + qi[2].0) / 2.0, (qi[0].1 + qi[2].1) / 2.0);
    let (wu, hv) = (dist(qi[0], qi[1]), dist(qi[0], qi[3]));
    let u = ((qi[1].0 - qi[0].0) / wu, (qi[1].1 - qi[0].1) / wu);
    let v = ((qi[3].0 - qi[0].0) / hv, (qi[3].1 - qi[0].1) / hv);
    let (hw, hh) = (wu / 2.0 + d, hv / 2.0 + d);
    let at = |s: f64, t: f64| ((c.0 + s * u.0 + t * v.0).round(), (c.1 + s * u.1 + t * v.1).round());
    [at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)]
}

/// order_points_clockwise: top-left, top-right, bottom-right, bottom-left.
pub fn order_clockwise(q: &Quad) -> Quad {
    let mut p = q.to_vec();
    p.sort_by(|a, b| a.0.total_cmp(&b.0));
    let (mut l, mut r) = (vec![p[0], p[1]], vec![p[2], p[3]]);
    l.sort_by(|a, b| a.1.total_cmp(&b.1));
    r.sort_by(|a, b| a.1.total_cmp(&b.1));
    [l[0], r[0], r[1], l[1]]
}

/// clip_det_res: corners clamped inside the image, whole pixels.
pub fn clip_quad(q: &Quad, w: usize, h: usize) -> Quad {
    q.map(|p| (p.0.clamp(0.0, w as f64 - 1.0).trunc(), p.1.clamp(0.0, h as f64 - 1.0).trunc()))
}

/// RapidOCR sorted_boxes: top to bottom, then left to right within 10 px rows.
pub fn sorted_boxes(mut b: Vec<Quad>) -> Vec<Quad> {
    b.sort_by(|a, c| a[0].1.total_cmp(&c[0].1).then(a[0].0.total_cmp(&c[0].0)));
    for i in 0..b.len().saturating_sub(1) {
        for j in (0..=i).rev() {
            if (b[j + 1][0].1 - b[j][0].1).abs() < 10.0 && b[j + 1][0].0 < b[j][0].0 {
                b.swap(j, j + 1);
            } else {
                break;
            }
        }
    }
    b
}

/// get_rotate_crop_image: the box straightened by a perspective warp (bicubic, edge pixels repeated,
/// fractions quantised to 1/32 like cv2.warpPerspective), turned upright when much taller than wide.
pub fn rotate_crop(img: &Bgr, q: &Quad) -> Bgr {
    let cw = dist(q[0], q[1]).max(dist(q[2], q[3])) as usize;
    let ch = dist(q[0], q[3]).max(dist(q[1], q[2])) as usize;
    if cw == 0 || ch == 0 {
        return Bgr::new(0, 0);
    }
    let dst = [(0.0, 0.0), (cw as f32, 0.0), (cw as f32, ch as f32), (0.0, ch as f32)];
    let src = q.map(|p| (p.0 as f32, p.1 as f32));
    let Some(proj) = Projection::from_control_points(dst, src) else { return Bgr::new(0, 0) };
    let mut out = Bgr::new(cw, ch);
    let (lx, ly) = (img.w as i64 - 1, img.h as i64 - 1);
    for y in 0..ch {
        for x in 0..cw {
            let (sx, sy) = proj * (x as f32, y as f32);
            let (qx, qy) = ((sx as f64 * 32.0).round() as i64, (sy as f64 * 32.0).round() as i64);
            let (ix, iy) = (qx >> 5, qy >> 5);
            let (wx, wy) = (cubic_weights((qx & 31) as f64 / 32.0), cubic_weights((qy & 31) as f64 / 32.0));
            for c in 0..3 {
                let mut v = 0.0;
                for (j, wyj) in wy.iter().enumerate() {
                    let yy = (iy - 1 + j as i64).clamp(0, ly) as usize;
                    for (i, wxi) in wx.iter().enumerate() {
                        let xx = (ix - 1 + i as i64).clamp(0, lx) as usize;
                        v += img.data[(yy * img.w + xx) * 3 + c] as f64 * wxi * wyj;
                    }
                }
                out.data[(y * cw + x) * 3 + c] = v.round_ties_even().clamp(0.0, 255.0) as u8;
            }
        }
    }
    if ch as f64 / cw as f64 >= 1.5 {
        // np.rot90: counter-clockwise
        let mut r = Bgr::new(ch, cw);
        for i in 0..cw {
            for j in 0..ch {
                let s = (j * cw + (cw - 1 - i)) * 3;
                let d = (i * ch + j) * 3;
                r.data[d..d + 3].copy_from_slice(&out.data[s..s + 3]);
            }
        }
        return r;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn axis_aligned_rectangle() {
        let pts: Vec<Pt> = (0..=10).flat_map(|x| [(x as f64, 2.0), (x as f64, 6.0)]).collect();
        let (q, side) = mini_box(&pts);
        assert_eq!(side, 4.0);
        assert_eq!(order_clockwise(&q), [(0.0, 2.0), (10.0, 2.0), (10.0, 6.0), (0.0, 6.0)]);
    }

    #[test]
    fn unclip_grows_each_side() {
        let q = [(0.0, 0.0), (10.0, 0.0), (10.0, 4.0), (0.0, 4.0)];
        // d = 40 * 1.6 / 28 = 2.29
        assert_eq!(unclip(&q, 1.6), [(-2.0, -2.0), (12.0, -2.0), (12.0, 6.0), (-2.0, 6.0)]);
    }

    #[test]
    fn score_is_mean_inside_box() {
        let mut pred = vec![0f32; 100];
        for y in 2..=4 { for x in 2..=6 { pred[y * 10 + x] = 1.0; } }
        let q = [(2.0, 2.0), (6.0, 2.0), (6.0, 4.0), (2.0, 4.0)];
        assert!((box_score_fast(&pred, 10, 10, &q) - 1.0).abs() < 1e-6);
    }

    #[test]
    fn sorted_boxes_reads_rows_left_to_right() {
        let b = |x: f64, y: f64| [(x, y), (x + 5.0, y), (x + 5.0, y + 5.0), (x, y + 5.0)];
        let got = sorted_boxes(vec![b(50.0, 3.0), b(0.0, 5.0), b(10.0, 40.0)]);
        assert_eq!(got.iter().map(|q| q[0].0).collect::<Vec<_>>(), vec![0.0, 50.0, 10.0]);
    }

    #[test]
    fn straight_crop_copies_pixels() {
        let mut img = Bgr::new(8, 8);
        for (i, v) in img.data.iter_mut().enumerate() { *v = (i % 251) as u8; }
        let c = rotate_crop(&img, &[(2.0, 2.0), (6.0, 2.0), (6.0, 5.0), (2.0, 5.0)]);
        assert_eq!((c.w, c.h), (4, 3));
        assert_eq!(c.px(0, 0), img.px(2, 2));
    }
}
```

`crates/analyzer/src/ocr/mod.rs` (first version):
```rust
//! Text reading with PaddleOCR v4 models (port of RapidOCR as the analyser uses it).
pub mod geom;

pub use crate::readers::OcrItem;
```

- [ ] **Step 2: Run the tests**

Run: `cargo test -p aimcoach-analyzer --lib geom`
Expected: 5 passed. If `proj * (x, y)` does not compile because `Projection` is not `Copy`, write `(&proj) * (x, y)` or call `proj.map_projective` via a small helper: imageproc 0.27 implements `Mul<(f32, f32)> for Projection`.

- [ ] **Step 3: Commit**

```bash
git add crates/analyzer/src/ocr crates/analyzer/src/lib.rs
git commit -m "feat(analyzer-rs): port RapidOCR box geometry"
```

---

### Task 6: OCR engine (detection, recognition, read, read_one)

**Files:**
- Create: `crates/analyzer/src/ocr/det.rs`, `crates/analyzer/src/ocr/rec.rs`
- Modify: `crates/analyzer/src/ocr/mod.rs`
- Test: `crates/analyzer/tests/ocr_fixtures.rs`

**Interfaces:**
- Consumes: `geom::*` (Task 5), `image::Bgr` (Task 2), `readers::OcrItem` (Task 3).
- Produces: `pub struct Ocr`, `Ocr::new(models: &Path, threads: usize) -> Result<Ocr>`, `Ocr::read(&mut self, crop: &Bgr, detail: bool) -> Result<Vec<OcrItem>>`, `Ocr::read_one(&mut self, crop: &Bgr) -> Result<String>`, `pub fn lines(items: &[OcrItem], tolerance: f64) -> Vec<Vec<OcrItem>>`, `pub fn default_models_dir() -> PathBuf`

- [ ] **Step 1: Fixture test** (`crates/analyzer/tests/ocr_fixtures.rs`)

```rust
use std::path::PathBuf;

use analyzer::image::Bgr;
use analyzer::ocr::{default_models_dir, Ocr};
use analyzer::readers::same_name;
use serde_json::Value;

fn fixtures() -> (PathBuf, Value) {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    let v = serde_json::from_str(&std::fs::read_to_string(dir.join("expected.json")).unwrap()).unwrap();
    (dir, v)
}

/// Every Python word must have a Rust word with the same text (or an OCR-equivalent name) within 3 px.
fn compare(got: &[analyzer::ocr::OcrItem], want: &Value, what: &str, bad: &mut Vec<String>) -> usize {
    let want = want.as_array().unwrap();
    for w in want {
        let (t, x, y) = (w[0].as_str().unwrap(), w[1].as_f64().unwrap(), w[2].as_f64().unwrap());
        let ok = got.iter().any(|g| (g.text == t || same_name(&g.text, t)) && (g.x - x).abs() <= 3.0 && (g.y - y).abs() <= 3.0);
        if !ok { bad.push(format!("{what}: missing {t:?} at ({x:.0},{y:.0}); got {:?}", got.iter().map(|g| &g.text).collect::<Vec<_>>())); }
    }
    want.len()
}

#[test]
fn ocr_matches_python() {
    let (dir, v) = fixtures();
    let mut ocr = Ocr::new(&default_models_dir(), 4).unwrap();
    let (mut total, mut bad) = (0, vec![]);
    for case in v["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap();
        let load = |r: &str| Bgr::load_png(&dir.join("crops").join(case["crops"][r].as_str().unwrap())).unwrap();
        total += compare(&ocr.read(&load("killfeed"), false).unwrap(), &case["read_killfeed"], &format!("{id} killfeed"), &mut bad);
        if !case["read_report"].is_null() {
            total += compare(&ocr.read(&load("report"), true).unwrap(), &case["read_report"], &format!("{id} report"), &mut bad);
        }
        for r in ["mag", "fire_err", "move_err"] {
            total += 1;
            let got = ocr.read_one(&load(r)).unwrap();
            if got != case["read_one"][r].as_str().unwrap() { bad.push(format!("{id} {r}: {got:?} vs {}", case["read_one"][r])); }
        }
    }
    println!("{} of {total} readings differ: {bad:#?}", bad.len());
    assert!(bad.len() * 100 <= total * 3, "more than 3% of OCR readings differ from Python");
}
```

- [ ] **Step 2: Run it to see it fail**

Run: `cargo test -p aimcoach-analyzer --test ocr_fixtures`
Expected: compile error, `Ocr` not found.

- [ ] **Step 3: Implement `det.rs`**

```rust
//! Text detection: PP-OCRv4 DB model + RapidOCR's post-processing (thresh 0.3, box_thresh 0.5,
//! unclip 1.6, 2x2 dilation, fast box score).
use anyhow::Result;
use image::GrayImage;
use imageproc::contours::find_contours;
use ort::{session::Session, value::Tensor};

use super::geom::{box_score_fast, clip_quad, mini_box, order_clockwise, unclip, Pt, Quad};
use crate::image::Bgr;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Limit {
    /// Long side capped (960 / 1500 / 2000 by image size): fast, the normal read.
    Max,
    /// Short side raised to 736: ~10x slower on wide strips, keeps tiny text (damage numbers).
    Min,
}

pub struct Detector {
    pub session: Session,
}

/// RapidOCR's resize-to-multiple-of-32 rule: int(side * ratio), then rounded to 32 (half to even).
pub(crate) fn round32(side: usize, ratio: f64) -> usize {
    (((side as f64 * ratio) as usize) as f64 / 32.0).round_ties_even() as usize * 32
}

impl Detector {
    pub fn detect(&mut self, img: &Bgr, limit: Limit) -> Result<Vec<Quad>> {
        let (w, h) = (img.w, img.h);
        let long = w.max(h);
        let ratio = match limit {
            Limit::Max => {
                let side = if long < 960 { 960 } else if long < 1500 { 1500 } else { 2000 };
                if long > side { side as f64 / long as f64 } else { 1.0 }
            }
            Limit::Min => {
                let short = w.min(h);
                if short < 736 { 736.0 / short as f64 } else { 1.0 }
            }
        };
        let (rw, rh) = (round32(w, ratio), round32(h, ratio));
        if rw == 0 || rh == 0 {
            return Ok(vec![]);
        }
        let small = img.resize_linear(rw, rh);
        let mut input = vec![0f32; 3 * rw * rh];
        for (i, p) in small.data.chunks_exact(3).enumerate() {
            for c in 0..3 {
                input[c * rw * rh + i] = (p[c] as f32 / 255.0 - 0.5) / 0.5;
            }
        }
        let tensor = Tensor::from_array(([1usize, 3, rh, rw], input))?;
        let outputs = self.session.run(ort::inputs![tensor])?;
        let (_, pred) = outputs[0].try_extract_tensor::<f32>()?;
        let pred = pred.to_vec();
        Ok(boxes_from_map(&pred, rw, rh, w, h))
    }
}

/// DB post-processing: probability map (pw x ph) -> boxes in the coordinates of a dw x dh image.
fn boxes_from_map(pred: &[f32], pw: usize, ph: usize, dw: usize, dh: usize) -> Vec<Quad> {
    let on: Vec<bool> = pred.iter().map(|&p| p > 0.3).collect();
    // cv2.dilate with a 2x2 kernel: a pixel is set when it or its left, upper or upper-left neighbour is
    let mut bitmap = GrayImage::new(pw as u32, ph as u32);
    for y in 0..ph {
        for x in 0..pw {
            let hit = on[y * pw + x] || (x > 0 && on[y * pw + x - 1]) || (y > 0 && on[(y - 1) * pw + x])
                || (x > 0 && y > 0 && on[(y - 1) * pw + x - 1]);
            bitmap.put_pixel(x as u32, y as u32, image::Luma([if hit { 255 } else { 0 }]));
        }
    }
    let mut out = vec![];
    for c in find_contours::<i32>(&bitmap).into_iter().take(1000) {
        let pts: Vec<Pt> = c.points.iter().map(|p| (p.x as f64, p.y as f64)).collect();
        let (q, side) = mini_box(&pts);
        if side < 3.0 || box_score_fast(pred, pw, ph, &q) < 0.5 {
            continue;
        }
        let (q, side) = mini_box(&unclip(&q, 1.6));
        if side < 5.0 {
            continue;
        }
        let q = q.map(|p| (
            (p.0 / pw as f64 * dw as f64).round_ties_even().clamp(0.0, dw as f64),
            (p.1 / ph as f64 * dh as f64).round_ties_even().clamp(0.0, dh as f64),
        ));
        // filter_tag_det_res
        let q = clip_quad(&order_clockwise(&q), dw, dh);
        let side_w = ((q[0].0 - q[1].0).powi(2) + (q[0].1 - q[1].1).powi(2)).sqrt() as i64;
        let side_h = ((q[0].0 - q[3].0).powi(2) + (q[0].1 - q[3].1).powi(2)).sqrt() as i64;
        if side_w > 3 && side_h > 3 {
            out.push(q);
        }
    }
    out
}
```

- [ ] **Step 4: Implement `rec.rs`**

```rust
//! Text recognition: PP-OCRv4 CRNN model (48 px high input) + CTC greedy decoding, batched like RapidOCR
//! (sorted by aspect ratio, 6 per batch, each batch padded to its widest image).
use anyhow::{anyhow, Result};
use ort::{session::Session, value::Tensor};

use crate::image::Bgr;

const H: usize = 48;
const BASE_W: usize = 320;
const BATCH: usize = 6;

pub struct Recognizer {
    pub session: Session,
    chars: Vec<String>,
}

impl Recognizer {
    pub fn new(session: Session) -> Result<Self> {
        let list = session.metadata()?.custom("character").ok_or_else(|| anyhow!("rec model has no character list"))?;
        let mut chars: Vec<String> = list.lines().map(str::to_string).collect();
        chars.insert(0, "blank".into()); // CTC blank, never output
        chars.push(" ".into());
        Ok(Recognizer { session, chars })
    }

    pub fn recognize(&mut self, imgs: &[Bgr]) -> Result<Vec<(String, f32)>> {
        let mut out = vec![(String::new(), 0.0f32); imgs.len()];
        let ratio = |i: &Bgr| if i.h == 0 { 0.0 } else { i.w as f64 / i.h as f64 };
        let mut order: Vec<usize> = (0..imgs.len()).collect();
        order.sort_by(|&a, &b| ratio(&imgs[a]).total_cmp(&ratio(&imgs[b])));
        for batch in order.chunks(BATCH) {
            let max_ratio = batch.iter().map(|&i| ratio(&imgs[i])).fold(BASE_W as f64 / H as f64, f64::max);
            let width = (H as f64 * max_ratio) as usize;
            let mut input = vec![0f32; batch.len() * 3 * H * width];
            for (n, &i) in batch.iter().enumerate() {
                let img = &imgs[i];
                if img.is_empty() {
                    continue;
                }
                let want = (H as f64 * ratio(img)).ceil() as usize;
                let rw = want.min(width).max(1);
                let small = img.resize_linear(rw, H);
                for y in 0..H {
                    for x in 0..rw {
                        let p = small.px(x, y);
                        for c in 0..3 {
                            input[((n * 3 + c) * H + y) * width + x] = (p[c] as f32 / 255.0 - 0.5) / 0.5;
                        }
                    }
                }
            }
            let tensor = Tensor::from_array(([batch.len(), 3, H, width], input))?;
            let outputs = self.session.run(ort::inputs![tensor])?;
            let (shape, probs) = outputs[0].try_extract_tensor::<f32>()?;
            let (steps, classes) = (shape[1] as usize, shape[2] as usize);
            for (n, &i) in batch.iter().enumerate() {
                out[i] = self.decode(&probs[n * steps * classes..(n + 1) * steps * classes], classes);
            }
        }
        Ok(out)
    }

    /// Greedy CTC: best class per step, repeats merged, blanks dropped; confidence = mean kept probability.
    fn decode(&self, probs: &[f32], classes: usize) -> (String, f32) {
        let (mut text, mut confs, mut prev) = (String::new(), vec![], usize::MAX);
        for step in probs.chunks_exact(classes) {
            let (idx, p) = step.iter().enumerate().fold((0, f32::MIN), |b, (i, &v)| if v > b.1 { (i, v) } else { b });
            if idx != prev && idx != 0 {
                text.push_str(self.chars.get(idx).map(String::as_str).unwrap_or(""));
                confs.push(p);
            }
            prev = idx;
        }
        let conf = if confs.is_empty() { 0.0 } else { confs.iter().sum::<f32>() / confs.len() as f32 };
        (text, conf)
    }
}
```

- [ ] **Step 5: Implement `ocr/mod.rs`**

```rust
//! Text reading with PaddleOCR v4 models (port of RapidOCR 1.4.4 as the analyser uses it).
//!
//! read()     finds and reads every word in a crop (detection + recognition).
//! read_one() reads a crop that holds a single short value (recognition only).
pub mod det;
pub mod geom;
pub mod rec;

use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use anyhow::{anyhow, Result};
use ort::environment::Environment;
use ort::session::Session;

pub use crate::readers::OcrItem;
use crate::image::Bgr;
use det::{round32, Detector, Limit};
use geom::{rotate_crop, sorted_boxes, Quad};
use rec::Recognizer;

const UPSCALE: usize = 2; // HUD text at 720p is small; upscaling makes OCR far more reliable
const NUMBER_SCALE: usize = 5; // single numbers are tiny (5-7 px tall at 720p)
const TEXT_SCORE: f32 = 0.5;
const MAX_SIDE: usize = 2000;
const MIN_SIDE: usize = 30;
const MIN_HEIGHT: usize = 30;
const WIDTH_HEIGHT_RATIO: f64 = 8.0;

static ENV: OnceLock<Environment> = OnceLock::new();

pub fn default_models_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("models")
}

fn session(path: &Path, threads: usize) -> Result<Session> {
    if ENV.get().is_none() {
        let env = ort::init().build().map_err(|e| anyhow!("onnxruntime: {e}"))?;
        let _ = ENV.set(env);
    }
    Session::builder(ENV.get().unwrap())
        .map_err(|e| anyhow!("{e}"))?
        .with_intra_threads(threads)
        .map_err(|e| anyhow!("{e}"))?
        .commit_from_file(path)
        .map_err(|e| anyhow!("load {}: {e}", path.display()))
}

pub struct Ocr {
    det: Detector,
    rec: Recognizer,
}

/// RapidOCR preprocess: keep the image between 30 and 2000 px. Returns (image, ratio_h, ratio_w) where the
/// ratios map back to the input (only the last resize counts, as in RapidOCR).
fn global_preprocess(img: &Bgr) -> (Bgr, f64, f64) {
    let (mut img, mut rh, mut rw) = (img.clone(), 1.0, 1.0);
    for (too_big, side) in [(true, MAX_SIDE), (false, MIN_SIDE)] {
        let (w, h) = (img.w, img.h);
        let r = if too_big && w.max(h) > side { side as f64 / w.max(h) as f64 }
                else if !too_big && w.min(h) < side { side as f64 / w.min(h) as f64 }
                else { continue };
        let (nw, nh) = (round32(w, r), round32(h, r));
        if nw == 0 || nh == 0 {
            continue;
        }
        img = img.resize_linear(nw, nh);
        (rh, rw) = (h as f64 / nh as f64, w as f64 / nw as f64);
    }
    (img, rh, rw)
}

impl Ocr {
    /// Loads both models (about 2 s). `threads`: ONNX Runtime threads for this engine.
    pub fn new(models: &Path, threads: usize) -> Result<Ocr> {
        Ok(Ocr {
            det: Detector { session: session(&models.join("ch_PP-OCRv4_det_infer.onnx"), threads)? },
            rec: Recognizer::new(session(&models.join("ch_PP-OCRv4_rec_infer.onnx"), threads)?)?,
        })
    }

    /// Every word with its centre in the crop's own pixels. `detail` keeps very small text (slower).
    pub fn read(&mut self, crop: &Bgr, detail: bool) -> Result<Vec<OcrItem>> {
        if crop.is_empty() {
            return Ok(vec![]);
        }
        let big = crop.resize_cubic(crop.w * UPSCALE, crop.h * UPSCALE);
        let found = self.detect_and_read(&big, if detail { Limit::Min } else { Limit::Max })?;
        let s = UPSCALE as f64;
        Ok(found.into_iter().map(|(q, text, conf)| OcrItem {
            text: text.trim().to_string(),
            x: q.iter().map(|p| p.0).sum::<f64>() / 4.0 / s,
            y: q.iter().map(|p| p.1).sum::<f64>() / 4.0 / s,
            conf: conf as f64,
        }).collect())
    }

    /// One short value, read from the brightness channel (keeps coloured digits readable).
    pub fn read_one(&mut self, crop: &Bgr) -> Result<String> {
        if crop.is_empty() {
            return Ok(String::new());
        }
        let big = crop.resize_cubic(crop.w * NUMBER_SCALE, crop.h * NUMBER_SCALE);
        let v = Bgr::from_gray(&big.to_hsv().channel(2));
        let (img, _, _) = global_preprocess(&v);
        let r = self.rec.recognize(&[img])?;
        Ok(r[0].0.trim().to_string())
    }

    fn detect_and_read(&mut self, raw: &Bgr, limit: Limit) -> Result<Vec<(Quad, String, f32)>> {
        let (img, ratio_h, ratio_w) = global_preprocess(raw);
        let pad = if img.h <= MIN_HEIGHT || img.w as f64 / img.h as f64 > WIDTH_HEIGHT_RATIO {
            let new_h = ((img.w as f64 / WIDTH_HEIGHT_RATIO) as usize).max(MIN_HEIGHT) * 2;
            new_h.abs_diff(img.h) / 2
        } else { 0 };
        let img = if pad > 0 { img.pad_vertical(pad) } else { img };
        let boxes = self.det.detect(&img, limit)?;
        if boxes.is_empty() {
            return Ok(vec![]);
        }
        let boxes = sorted_boxes(boxes);
        let crops: Vec<Bgr> = boxes.iter().map(|q| rotate_crop(&img, q)).collect();
        let texts = self.rec.recognize(&crops)?;
        Ok(boxes.into_iter().zip(texts).filter(|(_, (_, c))| *c >= TEXT_SCORE).map(|(q, (t, c))| {
            let q = q.map(|p| (
                (p.0 * ratio_w).clamp(0.0, raw.w as f64),
                ((p.1 - pad as f64) * ratio_h).clamp(0.0, raw.h as f64),
            ));
            (q, t, c)
        }).collect())
    }
}

/// Group OCR items into text lines (top to bottom), each line left to right. An item joins the current
/// line when its centre is within `tolerance` px of the line's first item.
pub fn lines(items: &[OcrItem], tolerance: f64) -> Vec<Vec<OcrItem>> {
    let mut sorted = items.to_vec();
    sorted.sort_by(|a, b| a.y.total_cmp(&b.y));
    let mut rows: Vec<Vec<OcrItem>> = vec![];
    for item in sorted {
        match rows.last_mut() {
            Some(row) if (row[0].y - item.y).abs() <= tolerance => row.push(item),
            _ => rows.push(vec![item]),
        }
    }
    for row in &mut rows {
        row.sort_by(|a, b| a.x.total_cmp(&b.x));
    }
    rows
}
```

- [ ] **Step 6: Run the fixture test**

Run: `cargo test -p aimcoach-analyzer --release --test ocr_fixtures -- --nocapture`
Expected: PASS, with the difference list printed (target under 3%). If text is right but positions are off, check `pad` and the ratio mapping. If many texts differ, compare the detection boxes first: add a temporary `println!` of `boxes` for one case and compare with `engine.text_det(img)` in Python on the same PNG.

- [ ] **Step 7: Commit**

```bash
git add crates/analyzer/src/ocr crates/analyzer/tests/ocr_fixtures.rs
git commit -m "feat(analyzer-rs): PaddleOCR detection and recognition through ONNX Runtime"
```

---

### Task 7: Video frames and config

**Files:**
- Create: `crates/analyzer/src/video.rs`, `crates/analyzer/src/config.rs`
- Modify: `crates/analyzer/src/lib.rs` (`pub mod video; pub mod config;`)
- Test: `crates/analyzer/tests/video.rs`

**Interfaces:**
- Produces:
  - `pub struct Tools { pub ffmpeg: PathBuf, pub ffprobe: PathBuf }`
  - `pub struct VideoInfo { pub w: usize, pub h: usize, pub fps: f64, pub frames: usize }`
  - `video::probe(&Tools, &Path) -> Result<VideoInfo>`, `video::frames(&Tools, &Path, &VideoInfo, step: usize) -> Result<Frames>` where `Frames: Iterator<Item = Result<(usize, Bgr)>>` yields (frame index, frame)
  - `pub struct Config { pub player_name: Option<String>, pub outplayed_dir: String, pub ffmpeg: Option<String> }`, `Config::load(root: &Path) -> Result<Config>`, `Config::tools(&self) -> Tools`, `config::find_root(start: &Path) -> Result<PathBuf>`, `config::expand_vars(&str) -> String`

- [ ] **Step 1: Test** (`crates/analyzer/tests/video.rs`; needs `data/samples`, skips with a message when it is missing)

```rust
use std::path::PathBuf;

use analyzer::config::{find_root, Config};
use analyzer::image::Bgr;
use analyzer::video;
use serde_json::Value;

#[test]
fn ffmpeg_frames_match_opencv_decode() {
    let root = find_root(&PathBuf::from(env!("CARGO_MANIFEST_DIR"))).unwrap();
    let tools = Config::load(&root).unwrap().tools();
    let fix = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    let v: Value = serde_json::from_str(&std::fs::read_to_string(fix.join("expected.json")).unwrap()).unwrap();
    for f in v["frames"].as_array().unwrap() {
        let clip = root.join("data/samples").join(f["clip"].as_str().unwrap());
        if !clip.exists() {
            eprintln!("skipped: {} not found", clip.display());
            continue;
        }
        let info = video::probe(&tools, &clip).unwrap();
        assert_eq!((info.w, info.h), (1280, 720));
        let want = Bgr::load_png(&fix.join("frames").join(f["file"].as_str().unwrap())).unwrap();
        let index = f["index"].as_u64().unwrap() as usize;
        let (i, got) = video::frames(&tools, &clip, &info, 3).unwrap().map(Result::unwrap).find(|(i, _)| *i == index).unwrap();
        assert_eq!(i, index);
        let mad = got.data.iter().zip(&want.data).map(|(a, b)| (*a as i32 - *b as i32).abs() as f64).sum::<f64>() / got.data.len() as f64;
        assert!(mad < 1.5, "mean pixel difference {mad:.2} vs OpenCV");
    }
}

#[test]
fn expands_windows_variables() {
    std::env::set_var("AIMCOACH_TEST_DIR", r"C:\x");
    assert_eq!(analyzer::config::expand_vars(r"%AIMCOACH_TEST_DIR%\Videos"), r"C:\x\Videos");
    assert_eq!(analyzer::config::expand_vars("%NOPE_NOT_SET%"), "%NOPE_NOT_SET%");
}
```

- [ ] **Step 2: Run to see it fail**

Run: `cargo test -p aimcoach-analyzer --test video`
Expected: compile error, `config` not found.

- [ ] **Step 3: Implement `config.rs`**

```rust
//! config.json at the repo root (shared with the recorder): player name, Outplayed folder, FFmpeg path.
use std::path::{Path, PathBuf};

use anyhow::{bail, Context, Result};
use serde::Deserialize;

use crate::video::Tools;

#[derive(Deserialize, Debug, Clone, Default)]
pub struct Config {
    pub player_name: Option<String>,
    #[serde(default)]
    pub outplayed_dir: String,
    pub ffmpeg: Option<String>,
}

impl Config {
    pub fn load(root: &Path) -> Result<Config> {
        let p = root.join("config.json");
        let text = std::fs::read_to_string(&p).with_context(|| format!("read {}", p.display()))?;
        Ok(serde_json::from_str(&text)?)
    }

    /// FFmpeg from the config (ffprobe next to it), else both from PATH.
    pub fn tools(&self) -> Tools {
        match &self.ffmpeg {
            Some(f) => {
                let ffmpeg = PathBuf::from(expand_vars(f));
                let ext = ffmpeg.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
                let ffprobe = ffmpeg.with_file_name(format!("ffprobe{ext}"));
                Tools { ffmpeg, ffprobe }
            }
            None => Tools { ffmpeg: "ffmpeg".into(), ffprobe: "ffprobe".into() },
        }
    }
}

/// The nearest folder at or above `start` that holds config.json.
pub fn find_root(start: &Path) -> Result<PathBuf> {
    let mut dir = Some(start);
    while let Some(d) = dir {
        if d.join("config.json").is_file() {
            return Ok(d.to_path_buf());
        }
        dir = d.parent();
    }
    bail!("config.json not found at or above {}", start.display())
}

/// Windows-style %NAME% expansion; unknown names stay as written (like os.path.expandvars).
pub fn expand_vars(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(a) = rest.find('%') {
        out.push_str(&rest[..a]);
        let after = &rest[a + 1..];
        match after.find('%') {
            Some(b) => match std::env::var(&after[..b]) {
                Ok(v) => { out.push_str(&v); rest = &after[b + 1..]; }
                Err(_) => { out.push('%'); rest = after; }
            },
            None => { out.push_str(&rest[a..]); rest = ""; }
        }
    }
    out.push_str(rest);
    out
}
```

- [ ] **Step 4: Implement `video.rs`**

```rust
//! Frames from FFmpeg through a pipe, as raw BGR (OpenCV's order). Only every `step`-th frame is
//! converted, using FFmpeg's select filter, so skipped frames cost decoding only.
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdout, Command, Stdio};

use anyhow::{anyhow, bail, Context, Result};
use serde_json::Value;

use crate::image::Bgr;

#[derive(Clone, Debug)]
pub struct Tools {
    pub ffmpeg: PathBuf,
    pub ffprobe: PathBuf,
}

#[derive(Clone, Debug)]
pub struct VideoInfo {
    pub w: usize,
    pub h: usize,
    pub fps: f64,
    pub frames: usize,
}

fn command(exe: &Path) -> Command {
    let mut c = Command::new(exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: no console flashing up from the desktop app
    }
    c
}

fn rate(v: &Value) -> Option<f64> {
    let s = v.as_str()?;
    let (n, d) = s.split_once('/').unwrap_or((s, "1"));
    let r = n.parse::<f64>().ok()? / d.parse::<f64>().ok()?;
    (r.is_finite() && r > 0.0).then_some(r)
}

pub fn probe(tools: &Tools, path: &Path) -> Result<VideoInfo> {
    let out = command(&tools.ffprobe)
        .args(["-v", "error", "-select_streams", "v:0", "-show_entries",
               "stream=width,height,r_frame_rate,avg_frame_rate,nb_frames:format=duration", "-of", "json"])
        .arg(path)
        .output()
        .with_context(|| format!("run {}", tools.ffprobe.display()))?;
    if !out.status.success() {
        bail!("cannot open {}: {}", path.display(), String::from_utf8_lossy(&out.stderr).trim());
    }
    let v: Value = serde_json::from_slice(&out.stdout)?;
    let s = v["streams"].get(0).ok_or_else(|| anyhow!("no video stream in {}", path.display()))?;
    let fps = rate(&s["r_frame_rate"]).or_else(|| rate(&s["avg_frame_rate"])).unwrap_or(30.0);
    let duration: f64 = v["format"]["duration"].as_str().and_then(|d| d.parse().ok()).unwrap_or(0.0);
    let frames = s["nb_frames"].as_str().and_then(|n| n.parse().ok()).unwrap_or((duration * fps) as usize);
    Ok(VideoInfo { w: s["width"].as_u64().unwrap_or(0) as usize, h: s["height"].as_u64().unwrap_or(0) as usize, fps, frames })
}

pub struct Frames {
    child: Child,
    out: ChildStdout,
    w: usize,
    h: usize,
    step: usize,
    n: usize,
}

pub fn frames(tools: &Tools, path: &Path, info: &VideoInfo, step: usize) -> Result<Frames> {
    let mut child = command(&tools.ffmpeg)
        .args(["-v", "error", "-nostdin", "-i"])
        .arg(path)
        .args(["-an", "-vf", &format!("select=not(mod(n\\,{step}))"), "-fps_mode", "passthrough",
               "-f", "rawvideo", "-pix_fmt", "bgr24", "pipe:1"])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .with_context(|| format!("run {}", tools.ffmpeg.display()))?;
    let out = child.stdout.take().ok_or_else(|| anyhow!("no ffmpeg output"))?;
    Ok(Frames { child, out, w: info.w, h: info.h, step, n: 0 })
}

impl Iterator for Frames {
    type Item = Result<(usize, Bgr)>;

    fn next(&mut self) -> Option<Self::Item> {
        let mut data = vec![0u8; self.w * self.h * 3];
        match self.out.read_exact(&mut data) {
            Ok(()) => {
                let i = self.n * self.step;
                self.n += 1;
                Some(Ok((i, Bgr { w: self.w, h: self.h, data })))
            }
            Err(e) if e.kind() == std::io::ErrorKind::UnexpectedEof => None,
            Err(e) => Some(Err(e.into())),
        }
    }
}

impl Drop for Frames {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
```

Add to `lib.rs`: `pub mod config;` and `pub mod video;`.

- [ ] **Step 5: Run the tests**

Run: `cargo test -p aimcoach-analyzer --test video -- --nocapture`
Expected: 2 passed. If the mean difference is above 1.5, add `-sws_flags bicubic+accurate_rnd+full_chroma_int` after `-vf ...` and compare again; OpenCV's FFmpeg backend converts with swscale bicubic.

- [ ] **Step 6: Commit**

```bash
git add crates/analyzer/src/video.rs crates/analyzer/src/config.rs crates/analyzer/src/lib.rs crates/analyzer/tests/video.rs
git commit -m "feat(analyzer-rs): FFmpeg frame pipe and config loading"
```

---

### Task 8: Clip discovery and clip analysis

**Files:**
- Create: `crates/analyzer/src/clips.rs`, `crates/analyzer/src/clip.rs`
- Modify: `crates/analyzer/src/lib.rs` (`pub mod clips; pub mod clip;`)
- Test: unit tests in `clips.rs`; end-to-end check in Step 5

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `clips::clip_key(&Path) -> String`, `clips::is_valorant(&Path) -> bool`, `clips::recorded_at(&Path) -> NaiveDateTime`, `clips::find(&[PathBuf]) -> (Vec<PathBuf>, usize)`
  - `#[derive(Serialize, Deserialize, Default)] pub struct ClipResult { file, duration, kills: Vec<Kill>, deaths: Vec<Death>, shots: Vec<Shot>, death_report: Option<DeathReport>, feed: Vec<FeedEntry>, ocr_calls: u32, recorded_at: Option<String> }` with `Kill { t, victim, headshot }`, `Death { t, killer: Option<String>, headshot: Option<bool> }`, `Shot { t, count: i64, firing_err: Option<f64>, movement_err: Option<f64> }`
  - `clip::analyse(path: &Path, player: &str, ocr: &mut Ocr, tools: &Tools) -> Result<ClipResult>`

- [ ] **Step 1: `clips.rs` with tests**

```rust
//! Find Valorant clips: Outplayed folders, a single folder, or files. Other games are skipped.
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

use chrono::{DateTime, Local, NaiveDate, NaiveDateTime};
use regex::Regex;

use crate::config::expand_vars;

const VIDEO_EXT: [&str; 3] = ["mp4", "mkv", "mov"];
// Outplayed names clips like <id>_Valorant_12-05-2026_22-39-8-300.mp4
static OUTPLAYED_NAME: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)_Valorant_(\d{1,2})-(\d{1,2})-(\d{4})_(\d{1,2})-(\d{1,2})-(\d{1,2})").unwrap());
static CLIP_KEY: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)Valorant_\d{1,2}-\d{1,2}-\d{4}_[\d-]+$").unwrap());

fn stem(p: &Path) -> String {
    p.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()
}

/// A clip's identity. Outplayed adds id prefixes when it moves a clip to Recently Deleted
/// (abc_def_Valorant_12-07-2026_1-51-23-900.mp4), so the key is the Valorant_<time> part of the name.
pub fn clip_key(p: &Path) -> String {
    let s = stem(p);
    CLIP_KEY.find(&s).map(|m| m.as_str().to_string()).unwrap_or(s)
}

pub fn is_valorant(p: &Path) -> bool {
    let name = p.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
    let parent = p.parent().map(|d| d.to_string_lossy().to_lowercase()).unwrap_or_default();
    name.contains("valorant") || parent.contains("valorant")
}

/// Clip start time from an Outplayed file name, else the file's modified time.
pub fn recorded_at(p: &Path) -> NaiveDateTime {
    let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    if let Some(c) = OUTPLAYED_NAME.captures(&name) {
        let n = |i: usize| c[i].parse::<u32>().unwrap_or(0);
        if let Some(d) = NaiveDate::from_ymd_opt(n(3) as i32, n(1), n(2)).and_then(|d| d.and_hms_opt(n(4), n(5), n(6))) {
            return d;
        }
    }
    let mtime = std::fs::metadata(p).and_then(|m| m.modified()).map(DateTime::<Local>::from);
    mtime.map(|t| t.naive_local()).unwrap_or_default()
}

fn walk(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        if p.is_dir() {
            walk(&p, out);
        } else if p.extension().is_some_and(|x| VIDEO_EXT.contains(&x.to_string_lossy().to_lowercase().as_str())) {
            out.push(p);
        }
    }
}

/// Files and folders -> Valorant clips, oldest first, one file per clip key (a live copy is preferred
/// over one in Recently Deleted). Returns (clips, other-game files skipped).
pub fn find(paths: &[PathBuf]) -> (Vec<PathBuf>, usize) {
    let mut files = vec![];
    for p in paths {
        let p = PathBuf::from(expand_vars(&p.to_string_lossy()));
        if p.is_file() { files.push(p) } else { walk(&p, &mut files) }
    }
    let (val, other): (Vec<PathBuf>, Vec<PathBuf>) = files.into_iter().partition(|f| is_valorant(f));
    let mut val = val;
    val.sort();
    val.dedup();
    val.sort_by_key(|f| f.to_string_lossy().to_lowercase().contains("recently deleted"));
    let mut seen = std::collections::HashSet::new();
    let mut clips: Vec<PathBuf> = val.into_iter().filter(|f| seen.insert(clip_key(f))).collect();
    clips.sort_by_key(|f| recorded_at(f));
    (clips, other.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clip_key_ignores_outplayed_id_prefixes() {
        let live = Path::new("Valorant/Valorant_12-07-2026_0-41-39-271/Valorant_12-07-2026_1-51-23-900.mp4");
        let deleted = Path::new("Recently Deleted/052b19d6_d8476572_91b71228_Valorant_12-07-2026_1-51-23-900.mp4");
        assert_eq!(clip_key(live), "Valorant_12-07-2026_1-51-23-900");
        assert_eq!(clip_key(deleted), "Valorant_12-07-2026_1-51-23-900");
        assert_eq!(clip_key(Path::new("data/samples/my_clip.mp4")), "my_clip");
    }

    #[test]
    fn recorded_at_reads_the_name() {
        let t = recorded_at(Path::new("abc_Valorant_12-05-2026_22-39-8-300.mp4"));
        assert_eq!(t.format("%Y-%m-%dT%H:%M:%S").to_string(), "2026-12-05T22:39:08");
    }

    #[test]
    fn find_keeps_one_copy_per_clip_and_skips_other_games() {
        let dir = std::env::temp_dir().join(format!("aimcoach-find-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("Valorant")).unwrap();
        std::fs::create_dir_all(dir.join("Recently Deleted")).unwrap();
        std::fs::write(dir.join("Valorant/Valorant_12-07-2026_1-2-3-0.mp4"), b"").unwrap();
        std::fs::write(dir.join("Recently Deleted/abc_Valorant_12-07-2026_1-2-3-0.mp4"), b"").unwrap();
        std::fs::write(dir.join("Recently Deleted/abc_Deadlock_12-07-2026_1-2-3-0.mp4"), b"").unwrap();
        let (found, skipped) = find(&[dir.clone()]);
        assert_eq!(found.len(), 1);
        assert!(!found[0].to_string_lossy().contains("Recently Deleted"));
        assert_eq!(skipped, 1);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
```

- [ ] **Step 2: Run clips tests**

Run: `cargo test -p aimcoach-analyzer --lib clips`
Expected: 3 passed.

- [ ] **Step 3: Implement `clip.rs`** (port of clip.py)

```rust
//! Analyse one Valorant clip: kills, deaths, shots fired, shooting error and the death report.
//!
//! Frames are sampled at 10 per second. Each HUD region is only read by OCR when its white text changed,
//! and the kill feed only once its bars have settled.
use std::path::Path;

use anyhow::Result;
use serde::{Deserialize, Serialize};

use crate::hud::{self, Region};
use crate::image::Bgr;
use crate::ocr::{lines, Ocr};
use crate::readers::{self, DeathReport, FeedEntry, Team};
use crate::video::{self, Tools};

const SAMPLE_FPS: f64 = 10.0;
const MAX_SHOTS_PER_SAMPLE: i64 = 10; // a bigger magazine drop is a misread or a weapon swap
const REPORT_SETTLE_S: f64 = 0.6; // the death screen slides in; read it once it has been up this long
const REPORT_RETRY_S: f64 = 1.0; // how often to re-read a red-bar panel that was not readable

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct Kill {
    pub t: f64,
    pub victim: String,
    #[serde(default)]
    pub headshot: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct Death {
    pub t: f64,
    pub killer: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub headshot: Option<bool>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct Shot {
    pub t: f64,
    pub count: i64,
    pub firing_err: Option<f64>,
    pub movement_err: Option<f64>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct ClipResult {
    pub file: String,
    pub duration: f64,
    #[serde(default)]
    pub kills: Vec<Kill>,
    #[serde(default)]
    pub deaths: Vec<Death>,
    #[serde(default)]
    pub shots: Vec<Shot>,
    #[serde(default)]
    pub death_report: Option<DeathReport>,
    #[serde(default)]
    pub feed: Vec<FeedEntry>,
    #[serde(default)]
    pub ocr_calls: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recorded_at: Option<String>,
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round_ties_even() / 100.0
}

/// One HUD region: returns its crop only when the text in it changed since the last read.
struct Watch {
    region: Region,
    threshold: f64,
    last: Option<Bgr>,
}

impl Watch {
    fn poll(&mut self, frame: &Bgr) -> Option<Bgr> {
        let c = hud::crop(frame, self.region);
        if hud::changed(&c, self.last.as_ref(), self.threshold) {
            self.last = Some(c.clone());
            return Some(c);
        }
        None
    }
}

/// Kill feed: read only when its bars change, and only once they settled (2 equal samples).
#[derive(Default)]
struct FeedWatch {
    read_sig: Option<Vec<(usize, usize)>>,
    prev_sig: Option<Vec<(usize, usize)>>,
}

impl FeedWatch {
    fn poll(&mut self, frame: &Bgr) -> Option<Bgr> {
        let c = hud::crop(frame, Region::Killfeed);
        let sig = hud::feed_bars(&c);
        let settled = self.prev_sig.as_ref() == Some(&sig);
        self.prev_sig = Some(sig.clone());
        if settled && !sig.is_empty() && self.read_sig.as_ref() != Some(&sig) {
            self.read_sig = Some(sig);
            return Some(c);
        }
        None
    }
}

pub fn analyse(path: &Path, player: &str, ocr: &mut Ocr, tools: &Tools) -> Result<ClipResult> {
    let info = video::probe(tools, path)?;
    let step = ((info.fps / SAMPLE_FPS).round_ties_even() as usize).max(1);
    let mut res = ClipResult { file: path.display().to_string(), duration: round2(info.frames as f64 / info.fps),
                               ..Default::default() };
    let mut feed = FeedWatch::default();
    let mut mag = Watch { region: Region::Mag, threshold: 0.03, last: None };
    let mut last_mag: Option<i64> = None;
    let (mut last_report_t, mut armed, mut red_since) = (-REPORT_RETRY_S, false, None::<f64>);

    for item in video::frames(tools, path, &info, step)? {
        let (i, frame) = item?;
        if i >= info.frames {
            break;
        }
        let t = round2(i as f64 / info.fps);

        if let Some(c) = feed.poll(&frame) {
            res.ocr_calls += 1;
            update_feed(&mut res, ocr, &c, &hud::crop(&frame, Region::KillfeedTall), t)?;
        }

        if let Some(c) = mag.poll(&frame) {
            res.ocr_calls += 1;
            let m = readers::magazine(&ocr.read_one(&c)?);
            if let (Some(m), Some(last)) = (m, last_mag) {
                if 0 < last - m && last - m <= MAX_SHOTS_PER_SAMPLE {
                    res.ocr_calls += 2;
                    res.shots.push(Shot {
                        t,
                        count: last - m,
                        firing_err: readers::degrees(&ocr.read_one(&hud::crop(&frame, Region::FireErr))?),
                        movement_err: readers::degrees(&ocr.read_one(&hud::crop(&frame, Region::MoveErr))?),
                    });
                }
            }
            if m.is_some() {
                last_mag = m;
            }
        }

        // Death screen: a cheap red-bar test gates the full read. A panel already showing when the clip
        // starts belongs to an earlier death, so the reader only arms after a frame without the red bar.
        if res.death_report.is_none() {
            let c = hud::crop(&frame, Region::Report);
            if !hud::has_red_bar(&c) {
                (armed, red_since) = (true, None);
            } else if armed {
                let since = *red_since.get_or_insert(t);
                if t - since >= REPORT_SETTLE_S && t - last_report_t >= REPORT_RETRY_S {
                    last_report_t = t;
                    res.ocr_calls += 1;
                    let (w, h) = (c.w as f64, c.h as f64);
                    let items: Vec<(String, f64, f64)> =
                        ocr.read(&c, true)?.into_iter().map(|it| (it.text, it.x / w, it.y / h)).collect();
                    if let Some(rep) = readers::death_report(&items) {
                        res.death_report = Some(DeathReport { t: since, ..rep });
                    }
                }
            }
        }
    }

    score(&mut res, player);
    if res.deaths.is_empty() {
        if let Some(rep) = &res.death_report { // the kill feed missed it; the death screen is proof
            res.deaths.push(Death { t: rep.t, killer: rep.killer.clone(), headshot: None });
        }
    }
    Ok(res)
}

fn update_feed(res: &mut ClipResult, ocr: &mut Ocr, crop: &Bgr, tall: &Bgr, t: f64) -> Result<()> {
    let items = ocr.read(crop, false)?;
    let mut entries = vec![];
    for (k, v) in readers::killfeed(&lines(&items, 8.0)) {
        let Some(killer_team) = hud::team_at(crop, k.x, k.y) else { continue }; // not on a bar: a ping or other text
        entries.push(FeedEntry {
            t: 0.0,
            killer: k.text.clone(),
            victim: v.text.clone(),
            killer_team: Some(killer_team),
            victim_team: hud::team_at(crop, v.x, v.y),
            headshot: hud::headshot(tall, v.x, v.y),
            conf: (k.conf.min(v.conf) * 1000.0).round() / 1000.0,
        });
    }
    readers::merge_feed(&mut res.feed, entries, t);
    Ok(())
}

/// Your kills and deaths, from the finished (de-duplicated) kill feed.
fn score(res: &mut ClipResult, player: &str) {
    for e in &res.feed {
        if readers::same_name(&e.killer, player) {
            if e.victim_team != Some(Team::Ally) { // an ally on a teal bar is a Sage revive, not a kill
                res.kills.push(Kill { t: e.t, victim: e.victim.clone(), headshot: e.headshot });
            }
        } else if readers::same_name(&e.victim, player) {
            res.deaths.push(Death { t: e.t, killer: Some(e.killer.clone()), headshot: Some(e.headshot) });
        }
    }
}
```

- [ ] **Step 4: Build**

Run: `cargo build -p aimcoach-analyzer --release`
Expected: builds without errors or warnings.

- [ ] **Step 5: Commit**

```bash
git add crates/analyzer/src
git commit -m "feat(analyzer-rs): clip discovery and per-clip analysis"
```

---

### Task 9: Command-line tool (analyze, audit) and parity check

**Files:**
- Create: `crates/analyzer/src/audit.rs`, `crates/analyzer/src/parity.rs`, `crates/analyzer/src/bin/aimcoach-analyze.rs`
- Modify: `crates/analyzer/src/lib.rs` (`pub mod audit; pub mod parity;`)
- Test: unit tests in `audit.rs` and `parity.rs`

**Interfaces:**
- Consumes: `clip::{analyse, ClipResult}`, `clips::*`, `config::*`, `ocr::Ocr`.
- Produces:
  - `audit::audit(results: &BTreeMap<String, ClipResult>, player: &str) -> (BTreeMap<&'static str, usize>, Vec<(String, String, String)>)`
  - `parity::compare(reference: &ClipResult, candidate: &ClipResult) -> Vec<String>` (empty = same)
  - CLI: `aimcoach-analyze analyze [PATHS..] [--player N] [--limit N] [--force] [--workers N] [--out DIR] [--models DIR]`, `aimcoach-analyze audit [--player N] [--show N] [--dir DIR]`, `aimcoach-analyze parity --reference DIR --candidate DIR`

- [ ] **Step 1: `audit.rs` with a test**

```rust
//! Check analysis results for signs of misreads, so suspicious clips can be looked at by eye.
use std::collections::{BTreeMap, HashMap};

use crate::clip::ClipResult;
use crate::readers::{same_name, Team};

pub type Flag = (String, String, String); // clip, problem, detail

pub fn audit(results: &BTreeMap<String, ClipResult>, player: &str) -> (BTreeMap<&'static str, usize>, Vec<Flag>) {
    let mut names: HashMap<&str, usize> = HashMap::new();
    for r in results.values() {
        for e in &r.feed {
            *names.entry(&e.killer).or_default() += 1;
            *names.entry(&e.victim).or_default() += 1;
        }
    }
    let (mut flags, mut t) = (vec![], BTreeMap::new());
    let mut add = |k: &'static str, n: usize| *t.entry(k).or_insert(0) += n;
    for (clip, r) in results {
        let flag = |p: &str, d: String| (clip.clone(), p.to_string(), d);
        add("clips", 1);
        add("kills", r.kills.len());
        add("deaths", r.deaths.len());
        add("headshot_kills", r.kills.iter().filter(|k| k.headshot).count());
        add("shots", r.shots.iter().map(|s| s.count as usize).sum());
        add("shot_reads", r.shots.len());
        add("fire_err_missing", r.shots.iter().filter(|s| s.firing_err.is_none()).count());
        add("death_reports", r.death_report.is_some() as usize);
        if r.deaths.len() > 1 {
            flags.push(flag("several deaths in one clip", r.deaths.len().to_string()));
        }
        if let Some(d) = r.deaths.first() {
            if r.death_report.is_none() && r.duration - d.t > 3.0 {
                flags.push(flag("death in the kill feed, no death screen read", d.t.to_string()));
            }
            if let Some(k) = r.death_report.as_ref().and_then(|rep| rep.killer.as_ref()) {
                if !same_name(k, d.killer.as_deref().unwrap_or("")) {
                    flags.push(flag("killer differs between feed and death screen",
                                    format!("{} vs {k}", d.killer.as_deref().unwrap_or("None"))));
                }
            }
        }
        for e in &r.feed {
            for who in [&e.killer, &e.victim] {
                if names.get(who.as_str()) == Some(&1) && !names.keys().any(|n| *n != who && same_name(who, n)) {
                    flags.push(flag("name seen only once (misread?)", who.clone()));
                }
            }
            if same_name(&e.killer, player) && e.victim_team == Some(Team::Ally) {
                add("revives", 1);
            }
        }
        for s in &r.shots {
            if s.firing_err.is_some_and(|f| f > 25.0) {
                flags.push(flag("firing error over 25 degrees", format!("{} at {}s", s.firing_err.unwrap(), s.t)));
            }
        }
        if r.duration > 0.0 && r.ocr_calls as f64 / r.duration > 12.0 {
            flags.push(flag("over 12 OCR calls per second (slow)", format!("{} in {}s", r.ocr_calls, r.duration)));
        }
    }
    (t, flags)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clip::{Death, Kill};

    #[test]
    fn flags_two_deaths_and_counts_kills() {
        let r = ClipResult { duration: 10.0, kills: vec![Kill { t: 1.0, victim: "x".into(), headshot: true }],
            deaths: vec![Death { t: 2.0, killer: None, headshot: None }, Death { t: 8.0, killer: None, headshot: None }],
            ..Default::default() };
        let (t, flags) = audit(&BTreeMap::from([("c".to_string(), r)]), "Eurus");
        assert_eq!((t["kills"], t["headshot_kills"], t["deaths"]), (1, 1, 2));
        assert!(flags.iter().any(|f| f.1 == "several deaths in one clip"));
    }
}
```

- [ ] **Step 2: `parity.rs` with a test**

```rust
//! Compare a Rust result with the Python reference for the same clip.
use crate::clip::ClipResult;
use crate::readers::same_name;

const T_TOL: f64 = 0.35; // a little over 3 sampled frames

/// Differences that matter for coaching: kills, deaths (who and when) and the death screen's agent.
pub fn compare(reference: &ClipResult, candidate: &ClipResult) -> Vec<String> {
    let mut diffs = vec![];
    let events = |r: &ClipResult| -> (Vec<(f64, String)>, Vec<(f64, String)>) {
        (r.kills.iter().map(|k| (k.t, k.victim.clone())).collect(),
         r.deaths.iter().map(|d| (d.t, d.killer.clone().unwrap_or_default())).collect())
    };
    let (rk, rd) = events(reference);
    let (ck, cd) = events(candidate);
    for (what, a, b) in [("kill", &rk, &ck), ("death", &rd, &cd)] {
        for (t, who) in a {
            if !b.iter().any(|(t2, w2)| (t - t2).abs() <= T_TOL && (who.is_empty() || same_name(who, w2))) {
                diffs.push(format!("{what} at {t}s ({who}) missing"));
            }
        }
        for (t, who) in b {
            if !a.iter().any(|(t2, w2)| (t - t2).abs() <= T_TOL && (who.is_empty() || same_name(who, w2))) {
                diffs.push(format!("extra {what} at {t}s ({who})"));
            }
        }
    }
    let agent = |r: &ClipResult| r.death_report.as_ref().and_then(|d| d.killer_agent.clone());
    if agent(reference) != agent(candidate) {
        diffs.push(format!("death screen agent {:?} vs {:?}", agent(reference), agent(candidate)));
    }
    diffs
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clip::Kill;

    #[test]
    fn same_kill_a_frame_apart_matches() {
        let a = ClipResult { kills: vec![Kill { t: 4.0, victim: "Eurus".into(), headshot: false }], ..Default::default() };
        let b = ClipResult { kills: vec![Kill { t: 4.1, victim: "Urus".into(), headshot: true }], ..Default::default() };
        assert!(compare(&a, &b).is_empty());
        assert_eq!(compare(&a, &ClipResult::default()).len(), 1);
    }
}
```

- [ ] **Step 3: The CLI** (`crates/analyzer/src/bin/aimcoach-analyze.rs`)

```rust
//! aimcoach-analyze: analyse Valorant clips and check the results.
//!
//!   aimcoach-analyze analyze                       every Valorant clip in the Outplayed folder
//!   aimcoach-analyze analyze data\samples --out data\analysis-rs --force
//!   aimcoach-analyze audit
//!   aimcoach-analyze parity --reference data\reference --candidate data\analysis-rs
use std::collections::{BTreeMap, HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Instant;

use analyzer::clip::{self, ClipResult};
use analyzer::config::{find_root, Config};
use analyzer::ocr::{default_models_dir, Ocr};
use analyzer::{audit, clips, parity};
use anyhow::{bail, Result};
use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(about = "Aim Coach clip analyser")]
struct Cli {
    #[command(subcommand)]
    cmd: Cmd,
}

#[derive(Subcommand)]
enum Cmd {
    /// Analyse clips and save one JSON result per clip
    Analyze {
        /// clip files or folders (default: outplayed_dir from config.json)
        paths: Vec<PathBuf>,
        /// your Riot name, without #tag (default: player_name from config.json)
        #[arg(long)]
        player: Option<String>,
        /// analyse at most N clips
        #[arg(long)]
        limit: Option<usize>,
        /// re-analyse clips that already have results
        #[arg(long)]
        force: bool,
        /// clips analysed in parallel (default: half the CPU cores, at most 4)
        #[arg(long)]
        workers: Option<usize>,
        /// output folder (default: data/analysis)
        #[arg(long)]
        out: Option<PathBuf>,
        /// OCR model folder
        #[arg(long)]
        models: Option<PathBuf>,
    },
    /// Check saved results for signs of misreads
    Audit {
        #[arg(long)]
        player: Option<String>,
        /// flagged clips to list per problem type
        #[arg(long, default_value_t = 15)]
        show: usize,
        #[arg(long)]
        dir: Option<PathBuf>,
    },
    /// Compare Rust results with the Python reference, clip by clip
    Parity {
        #[arg(long)]
        reference: PathBuf,
        #[arg(long)]
        candidate: PathBuf,
    },
}

fn low_priority() {
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::System::Threading::{GetCurrentProcess, SetPriorityClass, BELOW_NORMAL_PRIORITY_CLASS};
        SetPriorityClass(GetCurrentProcess(), BELOW_NORMAL_PRIORITY_CLASS);
    }
}

fn load_dir(dir: &Path) -> Result<BTreeMap<String, ClipResult>> {
    let mut out = BTreeMap::new();
    for e in std::fs::read_dir(dir)?.flatten() {
        let p = e.path();
        if p.extension().is_some_and(|x| x == "json") {
            let r: ClipResult = serde_json::from_str(&std::fs::read_to_string(&p)?)?;
            out.insert(p.file_stem().unwrap().to_string_lossy().into_owned(), r);
        }
    }
    Ok(out)
}

fn summary(name: &str, r: &ClipResult, secs: f64) -> String {
    let report = r.death_report.as_ref().map(|d| format!("  report: {}", d.killer_agent.as_deref().unwrap_or("None"))).unwrap_or_default();
    format!("{:<40}  {:5.1}s  kills {} deaths {} shots {}{report}  ({secs:.1}s, {} OCR)",
            name.chars().take(40).collect::<String>(), r.duration, r.kills.len(), r.deaths.len(),
            r.shots.iter().map(|s| s.count).sum::<i64>(), r.ocr_calls)
}

fn analyze(root: &Path, cfg: &Config, paths: Vec<PathBuf>, player: String, limit: Option<usize>, force: bool,
           workers: usize, out: PathBuf, models: PathBuf) -> Result<()> {
    let paths = if paths.is_empty() { vec![PathBuf::from(&cfg.outplayed_dir)] } else { paths };
    let (found, skipped) = clips::find(&paths);
    println!("Found {} Valorant clips, {skipped} from other games skipped.", found.len());
    std::fs::create_dir_all(&out)?;
    let done: HashSet<String> = std::fs::read_dir(&out)?.flatten().map(|e| clips::clip_key(&e.path())).collect();
    let mut todo: Vec<PathBuf> = found.into_iter().filter(|c| force || !done.contains(&clips::clip_key(c))).collect();
    if let Some(n) = limit {
        todo.truncate(n);
    }
    if todo.is_empty() {
        return Ok(());
    }
    low_priority();
    let total = todo.len();
    let threads = (std::thread::available_parallelism().map_or(2, |n| n.get()) / workers).max(1);
    let queue = Arc::new(Mutex::new(VecDeque::from(todo)));
    let (tx, rx) = mpsc::channel::<String>();
    let start = Instant::now();
    let tools = cfg.tools();
    let mut handles = vec![];
    for _ in 0..workers.min(total) {
        let (queue, tx, tools, models, out, player) = (queue.clone(), tx.clone(), tools.clone(), models.clone(), out.clone(), player.clone());
        handles.push(std::thread::spawn(move || {
            let mut ocr = match Ocr::new(&models, threads) {
                Ok(o) => o,
                Err(e) => { let _ = tx.send(format!("OCR failed to load: {e:#}")); return; }
            };
            loop {
                let Some(path) = queue.lock().unwrap().pop_front() else { break };
                let name = path.file_name().unwrap().to_string_lossy().into_owned();
                let t0 = Instant::now();
                let line = match clip::analyse(&path, &player, &mut ocr, &tools) {
                    Ok(mut r) => {
                        r.recorded_at = Some(clips::recorded_at(&path).format("%Y-%m-%dT%H:%M:%S").to_string());
                        let stem = path.file_stem().unwrap().to_string_lossy();
                        match serde_json::to_string_pretty(&r).map_err(anyhow::Error::from)
                            .and_then(|j| std::fs::write(out.join(format!("{stem}.json")), j).map_err(Into::into)) {
                            Ok(()) => summary(&name, &r, t0.elapsed().as_secs_f64()),
                            Err(e) => format!("{name}: failed to save ({e:#})"),
                        }
                    }
                    Err(e) => format!("{}: failed ({e:#})", name.chars().take(40).collect::<String>()),
                };
                let _ = tx.send(line);
            }
        }));
    }
    drop(tx);
    for (n, line) in rx.iter().enumerate() {
        println!("[{}/{total}] {line}", n + 1);
    }
    for h in handles {
        let _ = h.join();
    }
    println!("Done: {total} clips in {:.0}s with {workers} workers.", start.elapsed().as_secs_f64());
    let _ = root;
    Ok(())
}

fn main() -> Result<()> {
    let cli = Cli::parse();
    let root = find_root(&std::env::current_dir()?)?;
    let cfg = Config::load(&root)?;
    let player = |p: Option<String>| -> Result<String> {
        match p.or_else(|| cfg.player_name.clone()) {
            Some(p) => Ok(p),
            None => bail!("Set player_name in config.json or pass --player"),
        }
    };
    match cli.cmd {
        Cmd::Analyze { paths, player: p, limit, force, workers, out, models } => {
            let workers = workers.unwrap_or_else(|| (std::thread::available_parallelism().map_or(2, |n| n.get()) / 2).clamp(1, 4));
            analyze(&root, &cfg, paths, player(p)?, limit, force, workers,
                    out.unwrap_or_else(|| root.join("data/analysis")), models.unwrap_or_else(default_models_dir))
        }
        Cmd::Audit { player: p, show, dir } => {
            let results = load_dir(&dir.unwrap_or_else(|| root.join("data/analysis")))?;
            let (t, flags) = audit::audit(&results, &player(p)?);
            let g = |k: &str| t.get(k).copied().unwrap_or(0);
            println!("{} clips: {} kills ({} headshots), {} deaths ({} death screens), {} revives, {} shots",
                     g("clips"), g("kills"), g("headshot_kills"), g("deaths"), g("death_reports"), g("revives"), g("shots"));
            if g("shot_reads") > 0 {
                println!("firing error unreadable on {}/{} shot reads ({:.0}%)", g("fire_err_missing"), g("shot_reads"),
                         100.0 * g("fire_err_missing") as f64 / g("shot_reads") as f64);
            }
            let mut by_kind: BTreeMap<String, Vec<String>> = BTreeMap::new();
            for (clip, problem, detail) in flags {
                // clip key: unique per clip and readable, with or without Outplayed id prefixes
                let key = clips::clip_key(Path::new(&clip));
                by_kind.entry(problem).or_default().push(format!("{key}  {detail}"));
            }
            let mut kinds: Vec<_> = by_kind.into_iter().collect();
            kinds.sort_by_key(|(_, v)| std::cmp::Reverse(v.len()));
            for (kind, items) in kinds {
                println!("\n{} x {kind}", items.len());
                for line in items.iter().take(show) {
                    println!("    {line}");
                }
            }
            Ok(())
        }
        Cmd::Parity { reference, candidate } => {
            let (r, c) = (load_dir(&reference)?, load_dir(&candidate)?);
            let (mut same, mut sums) = (0, [[0usize; 2]; 3]);
            for (name, rr) in &r {
                let Some(cc) = c.get(name) else { println!("{name}: no Rust result"); continue };
                let d = parity::compare(rr, cc);
                if d.is_empty() { same += 1 } else { println!("{}: {}", &name[..name.len().min(40)], d.join("; ")) }
                for (i, (a, b)) in [(rr.kills.len(), cc.kills.len()), (rr.deaths.len(), cc.deaths.len()),
                                    (rr.shots.iter().map(|s| s.count as usize).sum(), cc.shots.iter().map(|s| s.count as usize).sum())]
                    .into_iter().enumerate() {
                    sums[i][0] += a;
                    sums[i][1] += b;
                }
            }
            println!("\n{same}/{} clips identical. Python vs Rust: kills {} vs {}, deaths {} vs {}, shots {} vs {}",
                     r.len(), sums[0][0], sums[0][1], sums[1][0], sums[1][1], sums[2][0], sums[2][1]);
            Ok(())
        }
    }
}
```

Add to `lib.rs`: `pub mod audit;` and `pub mod parity;`.

- [ ] **Step 4: Run unit tests and build**

Run: `cargo test -p aimcoach-analyzer --lib` then `cargo build -p aimcoach-analyzer --release`
Expected: all unit tests pass (14 readers/difflib + 5 geom + 3 clips + 1 audit + 1 parity = 24); release build succeeds.

- [ ] **Step 5: Audit the Python results with the Rust tool** (checks that old and new JSON both load)

Run: `target\release\aimcoach-analyze.exe audit`
Expected: same totals line as `.venv\Scripts\python analyzer\audit.py`.

- [ ] **Step 6: Commit**

```bash
git add crates/analyzer/src
git commit -m "feat(analyzer-rs): analyze, audit and parity commands"
```

---

### Task 10: Parity on the sample clips

**Files:**
- Modify: whichever Rust module a difference traces back to.
- Output: `data/analysis-rs/` (not committed).

- [ ] **Step 1: Analyse the samples with Rust**

Run: `target\release\aimcoach-analyze.exe analyze data\samples --out data\analysis-rs --force`
Expected: `Found 30 Valorant clips`, 30 result lines, no `failed`.

- [ ] **Step 2: Compare with the Python reference**

Run: `target\release\aimcoach-analyze.exe parity --reference data\reference --candidate data\analysis-rs`
Expected (acceptance): `27/30 clips identical` or better, and kills, deaths and shots each within 3% of Python.

- [ ] **Step 3: Fix differences, one clip at a time**

For each differing clip: find the time `t` of the difference, then look at that moment's crops in both versions. Python: `.venv\Scripts\python analyzer\sheet.py <clip> killfeed out.jpg --every 0.1`. Rust: add a temporary `eprintln!` in `update_feed` printing `t` and the OCR items. Fix the root cause in the Rust component (with a new unit or fixture test that fails first), re-run Steps 1–2. Do not loosen the parity rule.

- [ ] **Step 4: Compare speed**

Run: `Measure-Command { target\release\aimcoach-analyze.exe analyze data\samples --out data\analysis-rs --force }` and the Python equivalent `Measure-Command { .venv\Scripts\python analyzer\analyze.py data\samples --force }` (Python writes to data/analysis; back it up first or run with `--limit`).
Expected: Rust is at least as fast. Record both times in the commit message.

- [ ] **Step 5: Commit**

```bash
git add crates/analyzer
git commit -m "fix(analyzer-rs): match Python reference on all sample clips (<times>)"
```

---

### Task 11: Retire the Python analyser

Only after Task 10's acceptance passes.

**Files:**
- Delete: `analyzer/` (all .py and templates), `tests/test_readers.py`, `tests/test_clips.py`, `tools/make_fixtures.py`, `pyproject.toml` analyser sections
- Modify: `README.md`, `requirements.txt`

- [ ] **Step 1: Re-analyse everything with Rust**

Move `data/analysis` to `data/analysis_python` (backup), then run:
`target\release\aimcoach-analyze.exe analyze`
Expected: all Valorant clips analysed, no `failed` lines. Then `target\release\aimcoach-analyze.exe audit` and compare its totals with the Python audit of `data/analysis_python` (`--dir data\analysis_python`): within 3%.

- [ ] **Step 2: Delete the Python analyser**

`recorder/record.py` stays until Plan 2 moves recording into the desktop app; trim `requirements.txt` to what it needs (it uses no OpenCV/OCR). Remove `numpy`, `onnxruntime`, `opencv-python-headless`, `rapidocr-onnxruntime` from `requirements.txt` only if `recorder/record.py` does not import them (check with `grep -n "^import\|^from" recorder/record.py`).

- [ ] **Step 3: Update README**

Replace the analyser lines in "Run" with:
```
cargo build --release -p aimcoach-analyzer
target\release\aimcoach-analyze analyze                 # every Valorant clip in the Outplayed folder
target\release\aimcoach-analyze audit                   # check results for misreads
```
and the "Needs" line with: `Needs: Rust 1.92+, FFmpeg (path in config.json). The recorder still needs Python 3.10+.`

- [ ] **Step 4: Verify and commit**

Run: `cargo test -p aimcoach-analyzer --release` (all pass), then
```bash
git rm -r analyzer tests/test_readers.py tests/test_clips.py tools/make_fixtures.py
git add README.md requirements.txt pyproject.toml
git commit -m "chore: remove the Python analyser, replaced by aimcoach-analyze"
```
