"""Aim Coach recorder.

Waits for Valorant to start, records the screen with the GPU encoder (NVENC) while it runs,
and stops when the game closes. Each recording gets a sidecar .json with its start time
(epoch ms), which is how fights from Riot match data are matched to moments in the video.

Usage:
  python recorder/record.py            watch for Valorant and record automatically
  python recorder/record.py --test 5   record the screen for 5 seconds now (checks the setup)

Screen recording only: it never reads or touches game memory.
"""
import argparse
import json
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "config.json").read_text())
REC_DIR = ROOT / CFG["recordings_dir"]
REC_DIR.mkdir(exist_ok=True)


def log(msg):
    print(f"[{datetime.now():%H:%M:%S}] {msg}", flush=True)


def game_running():
    out = subprocess.run(
        ["tasklist", "/FI", f"IMAGENAME eq {CFG['game_process']}", "/NH"],
        capture_output=True, text=True, creationflags=subprocess.CREATE_NO_WINDOW,
    ).stdout
    return CFG["game_process"].lower() in out.lower()


def prune():
    """Delete the oldest recordings when the folder is over the size limit."""
    files = sorted(REC_DIR.glob("*.mp4"), key=lambda p: p.stat().st_mtime)
    total = sum(p.stat().st_size for p in files)
    limit = CFG["max_recordings_gb"] * 1024**3
    while files and total > limit:
        old = files.pop(0)
        total -= old.stat().st_size
        old.unlink(missing_ok=True)
        old.with_suffix(".json").unlink(missing_ok=True)
        log(f"Deleted old recording {old.name} to stay under {CFG['max_recordings_gb']} GB")


class Recording:
    def __init__(self):
        stamp = datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
        self.path = REC_DIR / f"{stamp}.mp4"
        self.meta = self.path.with_suffix(".json")
        cmd = [
            CFG["ffmpeg"], "-hide_banner", "-loglevel", "error", "-y",
            "-f", "lavfi", "-i", f"ddagrab=output_idx={CFG['monitor']}:framerate={CFG['fps']}:draw_mouse=0",
            # on Optimus laptops the desktop lives on the Intel GPU, so frames are copied to
            # system memory before the NVIDIA encoder takes them
            "-vf", "hwdownload,format=bgra",
            "-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-cq", str(CFG["quality_cq"]), "-b:v", "0",
            "-g", str(CFG["fps"] * 2),
            # fragmented mp4: the file stays playable even if the PC crashes mid-match
            "-movflags", "+frag_keyframe+empty_moov+default_base_moof",
            str(self.path),
        ]
        self.proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, creationflags=subprocess.CREATE_NO_WINDOW)
        self.start_ms = int(time.time() * 1000)
        self.meta.write_text(json.dumps({"video": self.path.name, "start_epoch_ms": self.start_ms,
                                         "fps": CFG["fps"], "monitor": CFG["monitor"]}, indent=2))
        log(f"Recording started -> {self.path.name}")

    def alive(self):
        return self.proc.poll() is None

    def stop(self):
        if self.alive():
            try:
                self.proc.stdin.write(b"q")
                self.proc.stdin.flush()
                self.proc.wait(timeout=15)
            except Exception:
                self.proc.kill()
        meta = json.loads(self.meta.read_text())
        meta["end_epoch_ms"] = int(time.time() * 1000)
        self.meta.write_text(json.dumps(meta, indent=2))
        size = self.path.stat().st_size / 1024**2 if self.path.exists() else 0
        log(f"Recording saved: {self.path.name} ({size:.0f} MB)")


def watch():
    log(f"Waiting for {CFG['game_process']}. Press Ctrl+C to quit.")
    rec = None
    try:
        while True:
            running = game_running()
            if running and rec is None:
                prune()
                rec = Recording()
            elif rec is not None and (not running or not rec.alive()):
                if not rec.alive():
                    log("FFmpeg stopped unexpectedly")
                rec.stop()
                rec = None
                log("Valorant closed. Waiting for next session.")
            time.sleep(CFG["poll_seconds"])
    except KeyboardInterrupt:
        if rec:
            rec.stop()
        log("Recorder stopped.")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--test", type=int, metavar="SECONDS", help="record the screen now for N seconds")
    a = ap.parse_args()
    if CFG.get("clip_source") != "recorder" and not a.test:
        log(f"clip_source is '{CFG.get('clip_source')}', so the Aim Coach recorder stays off "
            "(only one recorder runs at a time). Set it to 'recorder' in config.json to use it.")
        sys.exit(0)
    if a.test:
        r = Recording()
        time.sleep(a.test)
        r.stop()
        sys.exit(0 if r.path.exists() and r.path.stat().st_size > 0 else 1)
    watch()
