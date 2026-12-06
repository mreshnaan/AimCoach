//! Frames from FFmpeg through a pipe, as raw BGR (OpenCV's order). Only every `step`-th frame is
//! converted, using FFmpeg's select filter, so skipped frames cost decoding only.
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdout, Command, Stdio};

use anyhow::{anyhow, bail, Context, Result};
use serde_json::Value;

use crate::image::Bgr;

#[derive(Clone, Debug)]
pub struct Tools {
    pub ffmpeg: PathBuf,
    pub ffprobe: PathBuf,
}

#[derive(Clone, Debug)]
pub struct VideoInfo {
    pub w: usize,
    pub h: usize,
    pub fps: f64,
    pub frames: usize,
}

fn command(exe: &Path) -> Command {
    let mut c = Command::new(exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // CREATE_NO_WINDOW (no console flashing up from the desktop app) | BELOW_NORMAL_PRIORITY_CLASS (never
        // slow the game down while clips are analysed)
        c.creation_flags(0x0800_0000 | 0x0000_4000);
    }
    c
}

fn rate(v: &Value) -> Option<f64> {
    let s = v.as_str()?;
    let (n, d) = s.split_once('/').unwrap_or((s, "1"));
    let r = n.parse::<f64>().ok()? / d.parse::<f64>().ok()?;
    (r.is_finite() && r > 0.0).then_some(r)
}

pub fn probe(tools: &Tools, path: &Path) -> Result<VideoInfo> {
    let out = command(&tools.ffprobe)
        .args(["-v", "error", "-select_streams", "v:0", "-show_entries",
               "stream=width,height,r_frame_rate,avg_frame_rate,nb_frames:format=duration", "-of", "json"])
        .arg(path)
        .output()
        .with_context(|| format!("run {}", tools.ffprobe.display()))?;
    if !out.status.success() {
        bail!("cannot open {}: {}", path.display(), String::from_utf8_lossy(&out.stderr).trim());
    }
    let v: Value = serde_json::from_slice(&out.stdout)?;
    let s = v["streams"].get(0).ok_or_else(|| anyhow!("no video stream in {}", path.display()))?;
    let fps = rate(&s["r_frame_rate"]).or_else(|| rate(&s["avg_frame_rate"])).unwrap_or(30.0);
    let duration: f64 = v["format"]["duration"].as_str().and_then(|d| d.parse().ok()).unwrap_or(0.0);
    let frames = s["nb_frames"].as_str().and_then(|n| n.parse().ok()).unwrap_or((duration * fps) as usize);
    Ok(VideoInfo { w: s["width"].as_u64().unwrap_or(0) as usize, h: s["height"].as_u64().unwrap_or(0) as usize, fps, frames })
}

pub struct Frames {
    child: Child,
    out: ChildStdout,
    w: usize,
    h: usize,
    step: usize,
    n: usize,
}

pub fn frames(tools: &Tools, path: &Path, info: &VideoInfo, step: usize) -> Result<Frames> {
    let mut child = command(&tools.ffmpeg)
        .args(["-v", "error", "-nostdin", "-i"])
        .arg(path)
        .args(["-an", "-vf", &format!("select=not(mod(n\\,{step}))"), "-fps_mode", "passthrough",
               "-f", "rawvideo", "-pix_fmt", "bgr24", "pipe:1"])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .with_context(|| format!("run {}", tools.ffmpeg.display()))?;
    let out = child.stdout.take().ok_or_else(|| anyhow!("no ffmpeg output"))?;
    Ok(Frames { child, out, w: info.w, h: info.h, step, n: 0 })
}

impl Iterator for Frames {
    type Item = Result<(usize, Bgr)>;

    fn next(&mut self) -> Option<Self::Item> {
        let mut data = vec![0u8; self.w * self.h * 3];
        match self.out.read_exact(&mut data) {
            Ok(()) => {
                let i = self.n * self.step;
                self.n += 1;
                Some(Ok((i, Bgr { w: self.w, h: self.h, data })))
            }
            Err(e) if e.kind() == std::io::ErrorKind::UnexpectedEof => None,
            Err(e) => Some(Err(e.into())),
        }
    }
}

impl Drop for Frames {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
