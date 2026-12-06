//! One screen recording with FFmpeg: desktop duplication (ddagrab) into a GPU encoder, as fragmented MP4
//! so the file stays playable even if the PC crashes mid-match.
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use crate::app_settings::RecorderSettings;

/// Quality for the encoder's constant-quality mode (higher = smaller files). The HUD text stays readable.
const QUALITY: u32 = 28;

pub fn ffmpeg_args(o: &RecorderSettings, out: &Path) -> Vec<String> {
    let fps = o.fps.clamp(10, 60);
    let mut a: Vec<String> = ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i"]
        .map(String::from).to_vec();
    a.push(format!("ddagrab=output_idx={}:framerate={fps}:draw_mouse=0", o.monitor));
    // frames go to system memory first, so any encoder works whichever GPU owns the desktop
    a.extend(["-vf", "hwdownload,format=bgra"].map(String::from));
    a.extend(encoder_args(&o.encoder));
    a.extend(["-g".into(), (fps * 2).to_string()]);
    a.extend(["-movflags", "+frag_keyframe+empty_moov+default_base_moof"].map(String::from));
    a.push(out.display().to_string());
    a
}

fn encoder_args(encoder: &str) -> Vec<String> {
    let q = QUALITY.to_string();
    let args: Vec<&str> = match encoder {
        "h264_amf" => vec!["-c:v", "h264_amf", "-quality", "speed", "-rc", "cqp", "-qp_i", &q, "-qp_p", &q],
        "h264_qsv" => vec!["-c:v", "h264_qsv", "-preset", "veryfast", "-global_quality", &q],
        "libx264" => vec!["-c:v", "libx264", "-preset", "ultrafast", "-crf", &q, "-pix_fmt", "yuv420p"],
        _ => vec!["-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-cq", &q, "-b:v", "0"],
    };
    args.into_iter().map(String::from).collect()
}

pub struct Capture {
    child: Child,
    pub path: PathBuf,
    pub started: Instant,
}

impl Capture {
    pub fn start(ffmpeg: &Path, options: &RecorderSettings, path: PathBuf) -> anyhow::Result<Capture> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let mut cmd = Command::new(ffmpeg);
        cmd.args(ffmpeg_args(options, &path)).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let child = cmd.spawn().map_err(|e| anyhow::anyhow!("couldn't start FFmpeg ({e}); check its path in Settings"))?;
        Ok(Capture { child, path, started: Instant::now() })
    }

    pub fn alive(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(None))
    }

    /// Asks FFmpeg to finish the file ("q"), killing it if it does not exit in time. Returns seconds recorded.
    pub fn stop(mut self) -> f64 {
        if let Some(stdin) = self.child.stdin.as_mut() {
            let _ = stdin.write_all(b"q").and_then(|_| stdin.flush());
        }
        let deadline = Instant::now() + Duration::from_secs(15);
        while Instant::now() < deadline && self.alive() {
            std::thread::sleep(Duration::from_millis(200));
        }
        if self.alive() {
            let _ = self.child.kill();
            let _ = self.child.wait();
        }
        self.started.elapsed().as_secs_f64()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn records_the_chosen_monitor_with_the_chosen_encoder() {
        let o = RecorderSettings { monitor: 1, fps: 30, encoder: "h264_amf".into(), ..Default::default() };
        let a = ffmpeg_args(&o, Path::new("C:/rec/m.mp4")).join(" ");
        assert!(a.contains("ddagrab=output_idx=1:framerate=30"));
        assert!(a.contains("-c:v h264_amf"));
        assert!(a.contains("-g 60"));
        assert!(a.ends_with("frag_keyframe+empty_moov+default_base_moof C:/rec/m.mp4"));
    }

    #[test]
    fn unknown_encoder_falls_back_to_nvenc_and_fps_is_clamped() {
        let o = RecorderSettings { fps: 500, encoder: "nope".into(), ..Default::default() };
        let a = ffmpeg_args(&o, Path::new("x.mp4")).join(" ");
        assert!(a.contains("h264_nvenc") && a.contains("framerate=60"));
    }
}
