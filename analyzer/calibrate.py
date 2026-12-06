"""Save HUD crops from a recording so the regions in hud_regions.py can be checked and tuned.

Usage:
  python analyzer/calibrate.py recordings/2026-12-06_22-00-02.mp4 --every 10
  python analyzer/calibrate.py match.mp4 --at 65 130.5

Writes data/calibrate/<video>/t<seconds>_<region>.png plus a full frame with the regions outlined.
"""
import argparse
from pathlib import Path

import cv2

from hud import REGIONS, crop

ROOT = Path(__file__).resolve().parent.parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--every", type=float, help="take a sample every N seconds")
    ap.add_argument("--at", type=float, nargs="*", help="sample at these seconds")
    a = ap.parse_args()

    cap = cv2.VideoCapture(a.video)
    if not cap.isOpened():
        raise SystemExit(f"Cannot open {a.video}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 60
    dur = cap.get(cv2.CAP_PROP_FRAME_COUNT) / fps
    times = a.at or [i * (a.every or 10) for i in range(int(dur // (a.every or 10)) + 1)]
    out = ROOT / "data" / "calibrate" / Path(a.video).stem
    out.mkdir(parents=True, exist_ok=True)

    for t in times:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, frame = cap.read()
        if not ok:
            continue
        h, w = frame.shape[:2]
        marked = frame.copy()
        for name, (x, y, rw, rh) in REGIONS.items():
            cv2.imwrite(str(out / f"t{t:07.1f}_{name}.png"), crop(frame, name))
            p1, p2 = (int(x * w), int(y * h)), (int((x + rw) * w), int((y + rh) * h))
            cv2.rectangle(marked, p1, p2, (0, 0, 255), 2)
            cv2.putText(marked, name, (p1[0], p1[1] + 22), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)
        cv2.imwrite(str(out / f"t{t:07.1f}_full.jpg"), marked, [cv2.IMWRITE_JPEG_QUALITY, 80])
    print(f"{fps:.0f} fps, {dur:.1f} s, {len(times)} samples -> {out}")


if __name__ == "__main__":
    main()
