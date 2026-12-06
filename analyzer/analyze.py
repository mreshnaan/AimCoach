"""Analyse Valorant clips and save one JSON result per clip.

Usage:
  .venv\\Scripts\\python analyzer\\analyze.py data\\samples
  .venv\\Scripts\\python analyzer\\analyze.py "%USERPROFILE%\\Videos\\Overwolf\\Outplayed" --limit 20
  .venv\\Scripts\\python analyzer\\analyze.py clip.mp4 --player Eurus --force

Results go to data/analysis/<clip name>.json. Clips already analysed are skipped unless --force.
"""
import argparse
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import clip
import clips

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "analysis"


def load_config():
    return json.loads((ROOT / "config.json").read_text(encoding="utf-8"))


def low_priority():
    """Run below normal priority so analysis never competes with games or other apps (Windows)."""
    if sys.platform == "win32":
        import ctypes
        BELOW_NORMAL = 0x4000
        ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), BELOW_NORMAL)


def analyse_one(path, player):
    """Worker: analyse one clip and save its JSON. Returns a one-line summary."""
    low_priority()
    start = time.perf_counter()
    try:
        res = clip.analyse(path, player)
    except Exception as e:  # one bad file must not stop the batch
        return f"{path.name[:40]}: failed ({e})"
    data = res.to_dict()
    data["recorded_at"] = clips.recorded_at(path).isoformat(timespec="seconds")
    (OUT / f"{path.stem}.json").write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
    report = f"  report: {res.death_report.get('killer_agent')}" if res.death_report else ""
    return (f"{path.name[:40]}  {res.duration:5.1f}s  kills {len(res.kills)} deaths {len(res.deaths)} "
            f"shots {sum(s['count'] for s in res.shots)}{report}  ({time.perf_counter() - start:.1f}s, {res.ocr_calls} OCR)")


def main():
    cfg = load_config()
    ap = argparse.ArgumentParser(description="Analyse Valorant clips")
    ap.add_argument("paths", nargs="*", default=[cfg.get("outplayed_dir", "")])
    ap.add_argument("--player", default=cfg.get("player_name"), help="your Riot name, without #tag")
    ap.add_argument("--limit", type=int, help="analyse at most N clips")
    ap.add_argument("--force", action="store_true", help="re-analyse clips that already have results")
    ap.add_argument("--workers", type=int, default=max(1, min(4, (os.cpu_count() or 2) // 2)),
                    help="clips analysed in parallel (default: half the CPU cores, at most 4)")
    a = ap.parse_args()
    if not a.player:
        sys.exit("Set player_name in config.json or pass --player")

    found, skipped = clips.find(a.paths)
    print(f"Found {len(found)} Valorant clips, {skipped} from other games skipped.")
    OUT.mkdir(parents=True, exist_ok=True)
    done = {clips.clip_key(p) for p in OUT.glob("*.json")}  # a moved or renamed clip is still done
    todo = [c for c in found if a.force or clips.clip_key(c) not in done]
    if a.limit:
        todo = todo[: a.limit]

    start = time.perf_counter()
    # Each worker loads its own OCR model (~100 MB), so workers are capped by RAM as well as cores.
    with ProcessPoolExecutor(max_workers=a.workers) as pool:
        jobs = [pool.submit(analyse_one, p, a.player) for p in todo]
        for n, job in enumerate(as_completed(jobs), 1):
            print(f"[{n}/{len(todo)}] {job.result()}", flush=True)
    if todo:
        print(f"Done: {len(todo)} clips in {time.perf_counter() - start:.0f}s with {a.workers} workers.")


if __name__ == "__main__":
    main()
