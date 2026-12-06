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
