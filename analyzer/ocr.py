"""Text reading for HUD crops, using RapidOCR (offline, ONNX). The model loads once, on first use.

read()     finds and reads every word in a crop (text detection + recognition): ~130 ms, or ~1.5 s with
           detail=True, which finds tiny text such as single-digit damage numbers.
read_one() reads a crop that holds a single short value (recognition only, ~15 ms).
"""
import cv2

_engine = None
UPSCALE = 2       # HUD text at 720p is small; upscaling makes OCR far more reliable
NUMBER_SCALE = 5  # single numbers are tiny (5-7 px tall at 720p)


def _get():
    global _engine
    if _engine is None:
        from rapidocr_onnxruntime import RapidOCR  # lazy: loading the model takes ~2 s
        _engine = RapidOCR()
    return _engine


def read(crop, detail=False):
    """Return [(text, cx, cy, confidence)] with centre coordinates in the crop's own pixels.

    Detection normally scales the image so its long side is ~960 px. detail=True scales the short side
    up to 736 px instead: ~10x slower on wide strips, but it keeps very small text."""
    if crop is None or crop.size == 0:
        return []
    big = cv2.resize(crop, None, fx=UPSCALE, fy=UPSCALE, interpolation=cv2.INTER_CUBIC)
    engine = _get()
    engine.text_det.limit_type = "min" if detail else "max"
    result, _ = engine(big, use_cls=False)  # HUD text is never rotated
    out = []
    for box, text, conf in result or []:
        xs = [p[0] for p in box]
        ys = [p[1] for p in box]
        out.append((text.strip(), sum(xs) / 4 / UPSCALE, sum(ys) / 4 / UPSCALE, float(conf)))
    return out


def read_one(crop):
    """Read one short value. Uses the brightness channel, which keeps coloured digits readable."""
    if crop is None or crop.size == 0:
        return ""
    big = cv2.resize(crop, None, fx=NUMBER_SCALE, fy=NUMBER_SCALE, interpolation=cv2.INTER_CUBIC)
    v = cv2.cvtColor(big, cv2.COLOR_BGR2HSV)[..., 2]
    result, _ = _get()(cv2.cvtColor(v, cv2.COLOR_GRAY2BGR), use_det=False, use_cls=False)
    return (result[0][0] if result else "").strip()


def lines(items, tolerance=8):
    """Group OCR items into text lines (top to bottom), each line's items left to right."""
    rows = []
    for item in sorted(items, key=lambda i: i[2]):
        if rows and abs(rows[-1][0][2] - item[2]) <= tolerance:
            rows[-1].append(item)
        else:
            rows.append([item])
    return [sorted(r, key=lambda i: i[1]) for r in rows]
