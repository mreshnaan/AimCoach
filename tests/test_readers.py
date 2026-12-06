"""Unit tests for the HUD readers, using OCR output captured from real Outplayed clips."""
import readers

# OCR items (text, x, y) from the death screen in clip 18baaa50..., positions as 0..1 of the panel
DEATH_TWO_ENEMIES = [
    ("KILLEDBYFADE", 0.51, 0.26), ("08", 0.22, 0.47), ("QwQkern126", 0.15, 0.52), ("Genio", 0.93, 0.52),
    ("OUTGOING", 0.12, 0.59), ("COMBATREPORT", 0.50, 0.59), ("INCOMING", 0.89, 0.59),
    ("113", 0.13, 0.69), ("255", 0.89, 0.67), ("QwQkern126", 0.56, 0.72), ("KILLEDYOU", 0.88, 0.72),
    ("195", 0.13, 0.80), ("KILLED", 0.13, 0.85), ("Heng Funny", 0.56, 0.85),
    ("[N]SHOW/HIDE REPORT [MB3]TOGGLEMOUSECURSOR", 0.51, 0.92),
]


def test_death_report_reads_killer_and_table():
    r = readers.death_report(DEATH_TWO_ENEMIES)
    assert r["killer_agent"] == "Fade"
    assert r["killer"] == "QwQkern126"
    killer, other = r["opponents"]
    assert killer == {"name": "QwQkern126", "dealt": 113, "taken": 255, "you_killed": False, "killed_you": True}
    assert other["name"] == "Heng Funny" and other["dealt"] == 195 and other["you_killed"] is True


def test_death_report_without_title_uses_table():
    """Clip 7ba4c769: the title is cut off, but the red killer bar and the combat report are readable."""
    items = [("WasabiNick", 0.10, 0.17), ("UwU", 0.95, 0.17), ("OUTGOING", 0.08, 0.23),
             ("COMBAT REPORT", 0.50, 0.23), ("INCOMING", 0.92, 0.23), ("39", 0.12, 0.31), ("144", 0.90, 0.31),
             ("WasabiNick", 0.55, 0.34), ("KILLEDYOU", 0.92, 0.34), ("156", 0.12, 0.38), ("KILLED", 0.12, 0.42),
             ("Heng Funny", 0.55, 0.42)]
    r = readers.death_report(items)
    assert r["killer_agent"] is None and r["killer"] == "WasabiNick"
    assert r["opponents"][0]["killed_you"] and r["opponents"][0]["taken"] == 144


def test_death_report_none_without_panel():
    assert readers.death_report([("Eurus", 0.5, 0.5), ("28", 0.1, 0.1)]) is None


def test_killfeed_rows_noise_and_self_kills():
    row = lambda *words: [(w, i * 50, 10) for i, w in enumerate(words)]
    rows = [row("HayaXXVI", "-1-", "Hush"), row("ClientFPS", "Shooting Error"), row("SanZzz", "1"),
            row("WasabiNick", "WasabiNick")]
    assert [(k[0], v[0]) for k, v in readers.killfeed(rows)] == [("HayaXXVI", "Hush")]


def test_same_name_tolerates_ocr_slips():
    for misread in ["Urus", "Eurs", "Burus", "eurus"]:
        assert readers.same_name("Eurus", misread)
    assert not readers.same_name("Eurus", "SanZzz")


def test_merge_feed_skips_repeats():
    feed = []
    assert len(readers.merge_feed(feed, [{"killer": "Eurus", "victim": "QwQkern126"}], 1.0)) == 1
    assert readers.merge_feed(feed, [{"killer": "Urus", "victim": "QwQkern126"}], 1.5) == []


def test_numbers():
    assert readers.magazine("28") == 28
    assert readers.magazine("") is None
    assert readers.degrees("0.28°") == 0.28
    assert readers.degrees("To.28%") == 0.28
    assert readers.degrees("garbage") is None


def test_agent_name_snaps_ocr_slips():
    assert readers.agent_name("Cmen") == "Omen"
    assert readers.agent_name("BRIMSTONE") == "Brimstone"
    assert readers.agent_name("KAYO") == "KAY/O"
    assert readers.agent_name("Zzyzx") == "Zzyzx"


def test_names_in_any_script():
    row = [("IceRayy", 50, 10), ("山川菊美", 300, 10)]
    assert [(k[0], v[0]) for k, v in readers.killfeed([row])] == [("IceRayy", "山川菊美")]
    assert readers.same_name("Ёжик", "ёжик")


def test_merge_feed_keeps_clearer_read_of_same_kill():
    feed = []
    readers.merge_feed(feed, [{"killer": "FO1", "victim": "SanZzz", "killer_team": "enemy", "conf": 0.6}], 24.7)
    assert readers.merge_feed(feed, [{"killer": "WasabiNick", "victim": "SanZzz", "killer_team": "enemy",
                                      "conf": 0.98}], 25.3) == []
    assert [(f["killer"], f["victim"]) for f in feed] == [("WasabiNick", "SanZzz")]


def test_merge_feed_revive_then_death_are_two_entries():
    feed = []
    readers.merge_feed(feed, [{"killer": "Eurus", "victim": "pOtatoCorner", "killer_team": "ally"}], 3.7)
    added = readers.merge_feed(feed, [{"killer": "QwQkern126", "victim": "pOtatoCorner", "killer_team": "enemy"}], 5.6)
    assert len(added) == 1 and len(feed) == 2


def test_degrees_rejects_impossible_errors():
    # shooting error tops out around 11 degrees while running; 80.85 is a misread digit run
    assert readers.degrees("80.85°") is None
    assert readers.degrees("11.20°") == 11.2


def test_death_report_misread_header_is_not_the_killer():
    # OCR reads OUTGOING as DUTGOING/QUTGOING; it must still count as the table header, not as a name
    items = [("KILLEDBYJETT", 0.5, 0.10), ("DaglokKING", 0.15, 0.17), ("DUTGOING", 0.08, 0.225),
             ("COMBAT REPORT", 0.50, 0.23), ("lNCOMING", 0.92, 0.226), ("140", 0.90, 0.31),
             ("DaglokKING", 0.55, 0.31), ("KILLEDYOU", 0.92, 0.31)]
    r = readers.death_report(items)
    assert r["killer"] == "DaglokKING"
    assert [o["name"] for o in r["opponents"]] == ["DaglokKING"]
