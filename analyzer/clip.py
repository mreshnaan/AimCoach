"""Analyse one Valorant clip: kills, deaths, shots fired, shooting error and the death report.

Performance: frames are sampled (SAMPLE_FPS). Each HUD region's white text is compared with the last
crop that was read, and OCR only runs when the text changed. Numbers use the fast single-value OCR.
"""
from dataclasses import dataclass, field, asdict

import cv2

import hud
import ocr
import readers

SAMPLE_FPS = 10
MAX_SHOTS_PER_SAMPLE = 10  # a bigger drop in the magazine is a misread or a weapon swap, not shots
REPORT_SETTLE_S = 0.6      # the death screen slides in; read it once it has been up this long
REPORT_RETRY_S = 1.0       # how often to re-read a red-bar panel that was not a readable death screen


@dataclass
class ClipResult:
    file: str
    duration: float
    kills: list = field(default_factory=list)     # [{t, victim}]
    deaths: list = field(default_factory=list)    # [{t, killer}]
    shots: list = field(default_factory=list)     # [{t, count, firing_err, movement_err}]
    death_report: dict | None = None
    feed: list = field(default_factory=list)      # every kill feed entry: [{t, killer, victim}]
    ocr_calls: int = 0

    def to_dict(self):
        return asdict(self)


class Watch:
    """One HUD region: returns its crop only when the text in it changed since the last read."""

    def __init__(self, name, threshold=0.02):
        self.name, self.threshold, self.last = name, threshold, None

    def poll(self, frame):
        c = hud.crop(frame, self.name)
        if hud.changed(c, self.last, self.threshold):
            self.last = c
            return c
        return None


class FeedWatch:
    """Kill feed: read only when its bars change, and only once they have settled (2 equal samples),
    so entries are not read half-way through their slide-in animation."""

    def __init__(self):
        self.read_sig, self.prev_sig = None, None

    def poll(self, frame):
        c = hud.crop(frame, "killfeed")
        sig = hud.feed_bars(c)
        settled = sig == self.prev_sig
        self.prev_sig = sig
        if settled and sig and sig != self.read_sig:
            self.read_sig = sig
            return c
        return None


def analyse(path, player):
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise ValueError(f"cannot open {path}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    step = max(1, round(fps / SAMPLE_FPS))
    res = ClipResult(file=str(path), duration=round(frames / fps, 2))
    feed, mag = FeedWatch(), Watch("mag", 0.03)
    last_mag = None
    last_report_t, armed, red_since = -REPORT_RETRY_S, False, None

    for i in range(frames):
        if i % step:
            cap.grab()  # skip without decoding into an image
            continue
        ok, frame = cap.read()
        if not ok:
            break
        t = round(i / fps, 2)

        if (c := feed.poll(frame)) is not None:
            res.ocr_calls += 1
            _update_feed(res, c, hud.crop(frame, "killfeed_tall"), t)

        if (c := mag.poll(frame)) is not None:
            res.ocr_calls += 1
            m = readers.magazine(ocr.read_one(c))
            if m is not None and last_mag is not None and 0 < last_mag - m <= MAX_SHOTS_PER_SAMPLE:
                res.ocr_calls += 2
                res.shots.append({
                    "t": t, "count": last_mag - m,
                    "firing_err": readers.degrees(ocr.read_one(hud.crop(frame, "fire_err"))),
                    "movement_err": readers.degrees(ocr.read_one(hud.crop(frame, "move_err"))),
                })
            if m is not None:
                last_mag = m

        # death screen: a cheap red-bar test gates the full read. A panel already showing when the clip
        # starts belongs to an earlier death, so the reader only arms after a frame without the red bar.
        if res.death_report is None:
            c = hud.crop(frame, "report")
            if not hud.has_red_bar(c):
                armed, red_since = True, None
            elif armed:
                red_since = t if red_since is None else red_since
                if t - red_since >= REPORT_SETTLE_S and t - last_report_t >= REPORT_RETRY_S:
                    last_report_t = t
                    res.ocr_calls += 1
                    h, w = c.shape[:2]
                    items = [(txt, x / w, y / h) for txt, x, y, _ in ocr.read(c, detail=True)]
                    if rep := readers.death_report(items):
                        res.death_report = {"t": red_since, **rep}

    cap.release()
    _score(res, player)
    if res.death_report and not res.deaths:  # the kill feed missed it; the death screen is proof
        res.deaths.append({"t": res.death_report["t"], "killer": res.death_report.get("killer")})
    return res


def _update_feed(res, crop, tall, t):
    entries = []
    for k, v in readers.killfeed(ocr.lines(ocr.read(crop))):
        killer_team = hud.team_at(crop, k[1], k[2])
        if killer_team is None:  # not on a kill feed bar: a map ping or other text over the feed
            continue
        entries.append({"killer": k[0], "victim": v[0], "killer_team": killer_team,
                        "victim_team": hud.team_at(crop, v[1], v[2]), "headshot": hud.headshot(tall, v[1], v[2]),
                        "conf": round(min(k[3], v[3]), 3)})
    readers.merge_feed(res.feed, entries, t)


def _score(res, player):
    """Your kills and deaths, from the finished (de-duplicated) kill feed."""
    for e in res.feed:
        if readers.same_name(e["killer"], player):
            if e["victim_team"] != "ally":  # an ally on a green bar is a Sage revive, not a kill
                res.kills.append({"t": e["t"], "victim": e["victim"], "headshot": e["headshot"]})
        elif readers.same_name(e["victim"], player):
            res.deaths.append({"t": e["t"], "killer": e["killer"], "headshot": e["headshot"]})
