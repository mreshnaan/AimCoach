"""Find Valorant clips: Outplayed folders, a single folder, or files. Other games are skipped."""
import os
import re
from datetime import datetime
from pathlib import Path

VIDEO_EXT = {".mp4", ".mkv", ".mov"}
# Outplayed names clips like <id>_Valorant_12-05-2026_22-39-8-300.mp4
OUTPLAYED_NAME = re.compile(r"_Valorant_(\d{1,2})-(\d{1,2})-(\d{4})_(\d{1,2})-(\d{1,2})-(\d{1,2})", re.I)


CLIP_KEY = re.compile(r"Valorant_\d{1,2}-\d{1,2}-\d{4}_[\d-]+$", re.I)


def clip_key(path: Path) -> str:
    """A clip's identity. Outplayed adds id prefixes when it moves a clip to Recently Deleted
    (abc_def_Valorant_12-07-2026_1-51-23-900.mp4), so the key is the Valorant_<time> part of the name."""
    m = CLIP_KEY.search(path.stem)
    return m.group() if m else path.stem


def is_valorant(path: Path) -> bool:
    return "valorant" in path.name.lower() or "valorant" in str(path.parent).lower()


def recorded_at(path: Path):
    """Clip start time from an Outplayed file name, else the file's modified time."""
    m = OUTPLAYED_NAME.search(path.name)
    if m:
        mo, d, y, h, mi, s = map(int, m.groups())
        return datetime(y, mo, d, h, mi, s)
    return datetime.fromtimestamp(path.stat().st_mtime)


def find(paths):
    """Expand files and folders into Valorant clips, oldest first, one file per clip (see clip_key).
    Returns (clips, skipped_count)."""
    clips, skipped = [], 0
    for p in map(Path, (os.path.expandvars(str(x)) for x in paths)):
        files = [p] if p.is_file() else [f for f in p.rglob("*") if f.suffix.lower() in VIDEO_EXT]
        for f in files:
            if is_valorant(f):
                clips.append(f)
            else:
                skipped += 1
    by_key = {}
    for f in sorted(set(clips), key=lambda f: "recently deleted" in str(f).lower()):  # live copy first
        by_key.setdefault(clip_key(f), f)
    clips = sorted(by_key.values(), key=recorded_at)
    return clips, skipped
