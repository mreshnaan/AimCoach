"""Turn OCR text from each HUD region into values. Pure functions, easy to test."""
import re
from difflib import SequenceMatcher

NOISE = re.compile(r"client\s*fps|shooting\s*error|spectators|network|packet|show\s*/?\s*hide|toggle|\[", re.I)
NUMBER = re.compile(r"\d+")
DEGREES = re.compile(r"(\d+[.,]\d{1,2})")
MIN_NAME, MAX_NAME = 3, 16  # Riot game names are 3-16 characters
SAME_NAME = 0.75  # similarity at which two OCR readings count as the same player name


def _norm(name):
    return re.sub(r"[\W_]", "", name.lower())  # letters of any script: names can be 山川菊美 or Ёжик


def same_name(a, b):
    """OCR often clips or misreads a letter ('Urus', 'Eurs', 'Burus' for 'Eurus')."""
    a, b = _norm(a), _norm(b)
    if not a or not b:
        return False
    if len(a) >= MIN_NAME and len(b) >= MIN_NAME and (a in b or b in a):
        return True
    return SequenceMatcher(None, a, b).ratio() >= SAME_NAME


def _is_name(w):
    n = _norm(w)
    return MIN_NAME <= len(n) <= MAX_NAME and not n.isdigit() and not NOISE.search(w)


def killfeed(rows):
    """Kill feed rows of OCR items [(text, x, y, ...)] -> [(killer_item, victim_item)].
    A row reads 'killer [gun icon] victim'; entries where both names are the same (self-kills) are dropped."""
    entries = []
    for row in rows:
        words = [w for w in row if _is_name(w[0])]
        if len(words) >= 2 and not same_name(words[0][0], words[-1][0]):
            entries.append((words[0], words[-1]))
    return entries


REPEAT_S = 6.0  # one player cannot die twice this quickly: a second entry is a re-read of the first


def merge_feed(feed, entries, t):
    """Add new kill feed entries {killer, victim, killer_team, conf, ...} to `feed` and return them.

    Repeats are ignored: the same killer and victim, or the same victim killed from the same team within
    REPEAT_S (a misread killer name, e.g. read mid-animation). For those the more confident read is kept.
    A revive (ally killer) is a different team, so a later death of the revived player still counts."""
    added = []
    for e in entries:
        same = next((f for f in feed if same_name(e["victim"], f["victim"]) and (
            same_name(e["killer"], f["killer"])
            or (e.get("killer_team") == f.get("killer_team") and t - f["t"] <= REPEAT_S))), None)
        if same is None:
            entry = {"t": t, **e}
            feed.append(entry)
            added.append(entry)
        elif e.get("conf", 0) > same.get("conf", 0) and not same_name(e["killer"], same["killer"]):
            same.update(killer=e["killer"], conf=e["conf"])
    return added


def magazine(text):
    """'28' -> 28. Magazines in Valorant hold at most 100 rounds (Odin)."""
    m = NUMBER.search(text or "")
    return int(m.group()) if m and int(m.group()) <= 100 else None


MAX_DEGREES = 25.0  # running shots reach ~11 degrees; anything far above that is a misread


def degrees(text):
    """'0.28°' -> 0.28; unreadable or impossible (over MAX_DEGREES) -> None."""
    text = re.sub(r"[oO](?=[.,]\d)", "0", (text or "").replace(" ", ""))  # OCR reads 0 as o/O
    m = DEGREES.search(text)
    value = float(m.group(1).replace(",", ".")) if m else None
    return value if value is not None and value <= MAX_DEGREES else None


AGENTS = ("Astra Breach Brimstone Chamber Clove Cypher Deadlock Fade Gekko Harbor Iso Jett KAY/O Killjoy Miks "
          "Neon Omen Phoenix Raze Reyna Sage Skye Sova Tejo Veto Viper Vyse Waylay Yoru").split()


def agent_name(text):
    """Snap an OCR'd agent name to the closest known agent ('Cmen' -> 'Omen'); unknown names stay as read,
    so agents released after this list still show up."""
    best = max(AGENTS, key=lambda a: SequenceMatcher(None, _norm(a), _norm(text)).ratio())
    return best if SequenceMatcher(None, _norm(best), _norm(text)).ratio() >= 0.6 else text.title()


HEADER = re.compile(r"COMBAT\s*REPORT|UTGOING|NCOMING", re.I)  # first letter is often misread (DUTGOING, lNCOMING)
FOOTER = re.compile(r"^(TIME|ABILITY|AMOUNT)$|ROUND\s*ONGOING|SHOW\s*/?\s*HIDE", re.I)  # below the table
ROW_GAP = 0.07  # a value belongs to the name row it sits on or just above (within this panel fraction)
ROW_BELOW = 0.035  # ...or at most this far below it


def death_report(items):
    """Death screen OCR items [(text, x, y)] with x, y as 0..1 of the panel ->
    {killer_agent, killer, opponents: [{name, dealt, taken, you_killed, killed_you}]} or None.

    Panel layout: title, killer name on a red bar, then the combat report table:
    your damage (left) | opponent name (middle) | their damage to you (right), then the ability list.
    """
    title = next((t for t, _, _ in items if re.search(r"KILLED\s*BY", t, re.I)), None)
    header_ys = [y for t, _, y in items if HEADER.search(t)]
    if title is None and not header_ys:  # the title can be cut off or hidden; the table header is enough
        return None
    agent = re.sub(r"(?i)KILLED\s*BY\s*", "", title or "").strip()
    agent = agent_name(agent) if agent else None
    header_y = max(header_ys, default=1.0)
    footer_y = min((y for t, _, y in items if y > header_y and FOOTER.search(t)), default=1.0)

    above = [(t, y) for t, x, y in items if y < min(header_ys, default=1.0) and x < 0.6 and _is_name(t)
             and "KILLED" not in t.upper() and not HEADER.search(t)]
    killer = max(above, key=lambda i: i[1])[0] if above else None

    table = [(t, x, y) for t, x, y in items if header_y < y < footer_y and not HEADER.search(t)]
    names = sorted((y, t) for t, x, y in table if 0.35 < x < 0.75 and _is_name(t))
    rows = [{"name": t, "dealt": None, "taken": None, "you_killed": False, "killed_you": False} for _, t in names]
    for t, x, y in table:
        if 0.35 < x < 0.75 or not (t.isdigit() or "KILLED" in t.upper()):
            continue
        fits = [(ny - y, i) for i, (ny, _) in enumerate(names) if -ROW_BELOW <= ny - y <= ROW_GAP]
        if not fits:
            continue
        row = rows[min(fits, key=lambda f: abs(f[0]))[1]]
        side = "dealt" if x < 0.3 else "taken"
        if t.isdigit():
            row[side] = row[side] or int(t)
        else:
            row["you_killed" if x < 0.3 else "killed_you"] = True
    return {"killer_agent": agent, "killer": killer, "opponents": rows}
