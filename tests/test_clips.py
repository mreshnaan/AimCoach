"""Clip identity: Outplayed renames a clip when it moves it to Recently Deleted."""
from pathlib import Path

import clips


def test_clip_key_ignores_outplayed_id_prefixes():
    live = Path("Valorant/Valorant_12-07-2026_0-41-39-271/Valorant_12-07-2026_1-51-23-900.mp4")
    deleted = Path("Recently Deleted/052b19d6_d8476572_91b71228_Valorant_12-07-2026_1-51-23-900.mp4")
    assert clips.clip_key(live) == clips.clip_key(deleted) == "Valorant_12-07-2026_1-51-23-900"


def test_clip_key_falls_back_to_file_name():
    assert clips.clip_key(Path("data/samples/my_clip.mp4")) == "my_clip"


def test_find_keeps_one_copy_per_clip(tmp_path):
    (tmp_path / "Valorant").mkdir()
    (tmp_path / "Recently Deleted").mkdir()
    (tmp_path / "Valorant" / "Valorant_12-07-2026_1-2-3-0.mp4").write_bytes(b"")
    (tmp_path / "Recently Deleted" / "abc_Valorant_12-07-2026_1-2-3-0.mp4").write_bytes(b"")
    found, _ = clips.find([tmp_path])
    assert len(found) == 1
