"""Valorant HUD regions as fractions of a 16:9 frame (x, y, w, h), measured on Outplayed clips.

Fractions keep them valid at 720p, 1080p and 1440p.
"""
from pathlib import Path

import cv2

REGIONS = {
    # "killer [gun] victim" rows, top right; long names reach left. Stops above the Client FPS /
    # Shooting Error stats box, whose live graphs would otherwise trigger constant re-reads.
    "killfeed": (0.70, 0.075, 0.295, 0.118),
    "killfeed_tall": (0.70, 0.075, 0.295, 0.15),  # same top-left; reaches the full height of a bottom row
    "mag": (0.662, 0.925, 0.035, 0.05),       # magazine count (left number of "28 | 37")
    "fire_err": (0.979, 0.208, 0.021, 0.019), # Shooting Error: yellow number = firing (spray) error
    "move_err": (0.979, 0.226, 0.021, 0.017), # Shooting Error: cyan number = movement error
    # death screen: KILLED BY + combat report. Its height and position change with the number of
    # enemies you fought, so it is found by its red killer-name bar rather than a fixed title spot.
    "report": (0.78, 0.22, 0.215, 0.56),
    "center": (0.40, 0.35, 0.20, 0.30),       # around the crosshair (screen centre)
}

MASK_SIZE = (96, 32)
FEED_WIDTH_720P = 377  # kill feed crop width the templates were cut at
HEADSHOT = cv2.imread(str(Path(__file__).with_name("templates") / "headshot.png"), cv2.IMREAD_GRAYSCALE)
HEADSHOT_MATCH = 0.6


def crop(frame, name):
    h, w = frame.shape[:2]
    x, y, rw, rh = REGIONS[name]
    return frame[int(y * h):int((y + rh) * h), int(x * w):int((x + rw) * w)]


def text_mask(img):
    """White HUD text only: bright and unsaturated. The game world behind the HUD is mostly ignored."""
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    mask = cv2.inRange(hsv, (0, 0, 185), (180, 60, 255))
    return cv2.resize(mask, MASK_SIZE, interpolation=cv2.INTER_AREA) > 96


def feed_bars(img, min_fill=0.25, unit=4):
    """Kill feed entries sit on solid green/red bars. Returns the bars' (top, height) rows, quantised,
    as a cheap signature: it only changes when an entry appears, moves or disappears."""
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    sat = cv2.inRange(hsv, (0, 110, 90), (180, 255, 255))
    rows = (sat > 0).mean(axis=1) > min_fill
    bars, start = [], None
    for y, on in enumerate(list(rows) + [False]):
        if on and start is None:
            start = y
        elif not on and start is not None:
            if y - start >= 6:  # ignore thin lines
                bars.append((start // unit, (y - start) // unit))
            start = None
    return tuple(bars)


def has_red_bar(img, min_fill=0.6, min_rows=0.02):
    """The death screen's killer name sits on a solid red bar spanning the panel. True when one is present."""
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    red = cv2.inRange(hsv, (0, 120, 120), (8, 255, 255)) | cv2.inRange(hsv, (172, 120, 120), (180, 255, 255))
    full_rows = (red > 0).mean(axis=1) > min_fill
    return full_rows.mean() >= min_rows


def _team_masks(img):
    """(ally, enemy) pixel masks of kill feed bar colours. Ally bars are teal and paler than the red enemy
    bars (your own row and each bar's light end reach saturation ~45), so saturation is kept low."""
    h, s, v = cv2.split(cv2.cvtColor(img, cv2.COLOR_BGR2HSV))
    bar = (s > 40) & (v > 90)
    return bar & (h >= 70) & (h <= 95), bar & ((h <= 10) | (h >= 170))


def team_at(img, x, y, half_w=30, half_h=6):
    """Kill feed bar colour around the word centred at (x, y), in crop pixels: 'ally' (teal bar),
    'enemy' (red bar) or None when the word is not on a bar."""
    x, y = int(x), int(y)
    patch = img[max(0, y - half_h):y + half_h, max(0, x - half_w):x + half_w]
    if patch.size == 0:
        return None
    ally, enemy = (int(m.sum()) for m in _team_masks(patch))
    if max(ally, enemy) < patch.shape[0] * patch.shape[1] * 0.15:
        return None
    return "ally" if ally > enemy else "enemy"


def _white(img):
    return cv2.inRange(cv2.cvtColor(img, cv2.COLOR_BGR2HSV), (0, 0, 185), (180, 70, 255))


def headshot(img, x, y):
    """`img` is the "killfeed_tall" crop. True when the kill feed entry whose victim name is centred at (x, y) shows the headshot icon,
    which sits just left of where the killer's bar colour meets the victim's."""
    scale = img.shape[1] / FEED_WIDTH_720P
    tpl = HEADSHOT if abs(scale - 1) < 0.05 else cv2.resize(HEADSHOT, None, fx=scale, fy=scale)
    th, tw = tpl.shape
    band = img[max(0, int(y - th / 2 - 3)):int(y + th / 2 + 3)]
    teal, red = (m.mean(axis=0) for m in _team_masks(band))
    span = slice(max(0, int(x) - 40), int(x) + 40)  # around the name, not just its centre (white text)
    victim = red if red[span].sum() >= teal[span].sum() else teal
    edge, gap = int(x), max(8, tw // 2)  # walk left to where the victim's colour ends, skipping the white name
    while edge > gap and victim[edge - gap:edge].max() > 0.2:
        edge -= 1
    window = _white(band[:, max(0, edge - 2 * tw):edge + 4])
    if window.shape[0] < th or window.shape[1] < tw:
        return False
    return float(cv2.matchTemplate(window, tpl, cv2.TM_CCOEFF_NORMED).max()) >= HEADSHOT_MATCH


def changed(a, b, threshold=0.02):
    """True when the HUD text in two crops differs by more than `threshold` of the mask pixels."""
    if a is None or b is None:
        return True
    return float((text_mask(a) != text_mask(b)).mean()) > threshold
