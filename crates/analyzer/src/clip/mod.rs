//! Analyse one Valorant clip: kills, deaths, shots fired, shooting error and the death report
//! (port of clip.py). Frames are sampled at 10 per second; OCR only runs when a HUD region changed.
mod frames;
mod result;
mod watch;

use std::path::Path;

use anyhow::Result;

pub use frames::analyse_frames;
pub use result::{ClipResult, Death, Kill, Shot};

use crate::ocr::TextReader;
use crate::video::{self, Tools};

const SAMPLE_FPS: f64 = 10.0;

/// Analyse a clip file with FFmpeg and the given text reader.
pub fn analyse<R: TextReader>(path: &Path, player: &str, reader: &mut R, tools: &Tools) -> Result<ClipResult> {
    let info = video::probe(tools, path)?;
    let step = ((info.fps / SAMPLE_FPS).round_ties_even() as usize).max(1);
    let frames = video::frames(tools, path, &info, step)?;
    analyse_frames(frames, &info, &path.display().to_string(), player, reader)
}
