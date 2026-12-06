"""Contact sheet of one HUD region over a clip, for checking the analyzer by eye.

Usage: .venv\\Scripts\\python analyzer\\sheet.py clip.mp4 killfeed out.jpg --every 1.0
"""
import argparse

import cv2
import numpy as np

import hud


def sheet(path, region, every, scale=1.5, cols=2):
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    tiles = []
    for i in range(0, frames, max(1, round(fps * every))):
        cap.set(cv2.CAP_PROP_POS_FRAMES, i)
        ok, frame = cap.read()
        if not ok:
            break
        c = cv2.resize(hud.crop(frame, region), None, fx=scale, fy=scale)
        label = np.zeros((22, c.shape[1], 3), np.uint8)
        cv2.putText(label, f"{i / fps:.1f}s", (4, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 255, 255), 1)
        tiles.append(np.vstack([label, c]))
    cap.release()
    while len(tiles) % cols:
        tiles.append(np.zeros_like(tiles[0]))
    rows = [np.hstack(tiles[r:r + cols]) for r in range(0, len(tiles), cols)]
    return np.vstack(rows)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("clip")
    ap.add_argument("region", choices=sorted(hud.REGIONS))
    ap.add_argument("out")
    ap.add_argument("--every", type=float, default=1.0, help="seconds between tiles")
    ap.add_argument("--cols", type=int, default=2)
    a = ap.parse_args()
    cv2.imwrite(a.out, sheet(a.clip, a.region, a.every, cols=a.cols), [cv2.IMWRITE_JPEG_QUALITY, 85])
