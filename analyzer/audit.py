"""Check analysis results for signs of misreads, so suspicious clips can be looked at by eye.

Usage: .venv\\Scripts\\python analyzer\\audit.py [--player Eurus] [--show 15]
"""
import argparse
import collections
import json
import sys
from pathlib import Path

import clips
import readers

OUT = Path(__file__).resolve().parent.parent / "data" / "analysis"


def audit(results, player):
    """results: {clip name: analysis dict}. Returns (totals, flags) where flags is [(clip, problem, detail)]."""
    names = collections.Counter()
    for r in results.values():
        for e in r["feed"]:
            names.update([e["killer"], e["victim"]])
    flags, totals = [], collections.Counter()
    for clip, r in results.items():
        shots = r["shots"]
        totals.update(clips=1, kills=len(r["kills"]), deaths=len(r["deaths"]),
                      headshot_kills=sum(k.get("headshot", False) for k in r["kills"]),
                      shots=sum(s["count"] for s in shots), shot_reads=len(shots),
                      fire_err_missing=sum(s["firing_err"] is None for s in shots),
                      death_reports=r["death_report"] is not None)
        if len(r["deaths"]) > 1:
            flags.append((clip, "several deaths in one clip", len(r["deaths"])))
        if r["deaths"] and r["death_report"] is None and r["duration"] - r["deaths"][0]["t"] > 3:
            flags.append((clip, "death in the kill feed, no death screen read", r["deaths"][0]["t"]))
        rep = r["death_report"] or {}
        if r["deaths"] and rep.get("killer") and not readers.same_name(rep["killer"], r["deaths"][0]["killer"] or ""):
            flags.append((clip, "killer differs between feed and death screen", f"{r['deaths'][0]['killer']} vs {rep['killer']}"))
        for e in r["feed"]:
            for who in (e["killer"], e["victim"]):
                if names[who] == 1 and not any(readers.same_name(who, n) for n in names if n != who):
                    flags.append((clip, "name seen only once (misread?)", who))
            if readers.same_name(e["killer"], player) and e.get("victim_team") == "ally":
                totals.update(revives=1)
        for s in shots:
            if s["firing_err"] is not None and s["firing_err"] > 25:  # running shots reach ~11 degrees; more is a misread
                flags.append((clip, "firing error over 25 degrees", f"{s['firing_err']} at {s['t']}s"))
        if r["duration"] > 0 and r["ocr_calls"] / r["duration"] > 12:
            flags.append((clip, "over 12 OCR calls per second (slow)", f"{r['ocr_calls']} in {r['duration']}s"))
    return totals, flags


def main():
    cfg = json.loads((OUT.parent.parent / "config.json").read_text(encoding="utf-8"))
    ap = argparse.ArgumentParser()
    ap.add_argument("--player", default=cfg.get("player_name"))
    ap.add_argument("--show", type=int, default=15, help="flagged clips to list per problem type")
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")  # player names can be in any script; the Windows console is cp1252
    # keyed by clip key: unique per clip and readable (file names may or may not carry Outplayed id prefixes)
    results = {clips.clip_key(p): json.loads(p.read_text(encoding="utf-8")) for p in sorted(OUT.glob("*.json"))}
    totals, flags = audit(results, a.player)
    t = totals
    print(f"{t['clips']} clips: {t['kills']} kills ({t['headshot_kills']} headshots), {t['deaths']} deaths "
          f"({t['death_reports']} death screens), {t['revives']} revives, {t['shots']} shots")
    if t["shot_reads"]:
        print(f"firing error unreadable on {t['fire_err_missing']}/{t['shot_reads']} shot reads "
              f"({100 * t['fire_err_missing'] / t['shot_reads']:.0f}%)")
    by_kind = collections.defaultdict(list)
    for clip, problem, detail in flags:
        by_kind[problem].append(f"{clip}  {detail}")
    for kind, items in sorted(by_kind.items(), key=lambda kv: -len(kv[1])):
        print(f"\n{len(items)} x {kind}")
        for line in items[:a.show]:
            print("   ", line)


if __name__ == "__main__":
    main()
