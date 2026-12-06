//! Text reading with PaddleOCR v4 models (port of RapidOCR 1.4.4 as the analyser uses it).
//!
//! read()     finds and reads every word in a crop (detection + recognition).
//! read_one() reads a crop that holds a single short value (recognition only).
pub mod det;
pub mod geom;
mod lines;
pub mod rec;
pub mod warp;

use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use anyhow::{anyhow, Result};
use ort::environment::Environment;
use ort::session::Session;

pub use crate::readers::OcrItem;
use crate::image::Bgr;
use det::{round32, Detector, Limit};
use geom::{sorted_boxes, Quad};
pub use lines::lines;
use rec::Recognizer;
use warp::rotate_crop;

const UPSCALE: usize = 2; // HUD text at 720p is small; upscaling makes OCR far more reliable
const NUMBER_SCALE: usize = 5; // single numbers are tiny (5-7 px tall at 720p)
const TEXT_SCORE: f32 = 0.5;
const MAX_SIDE: usize = 2000;
const MIN_SIDE: usize = 30;
const MIN_HEIGHT: usize = 30;
const WIDTH_HEIGHT_RATIO: f64 = 8.0;

static ENV: OnceLock<Environment> = OnceLock::new();

pub fn default_models_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("models")
}

fn session(path: &Path, threads: usize) -> Result<Session> {
    if ENV.get().is_none() {
        let env = ort::init().build().map_err(|e| anyhow!("onnxruntime: {e}"))?;
        let _ = ENV.set(env);
    }
    Session::builder(ENV.get().unwrap())
        .map_err(|e| anyhow!("{e}"))?
        .with_intra_threads(threads)
        .map_err(|e| anyhow!("{e}"))?
        .commit_from_file(path)
        .map_err(|e| anyhow!("load {}: {e}", path.display()))
}

pub struct Ocr {
    det: Detector,
    rec: Recognizer,
}

/// RapidOCR preprocess: keep the image between 30 and 2000 px. Returns (image, ratio_h, ratio_w) where the
/// ratios map back to the input (only the last resize counts, as in RapidOCR).
fn global_preprocess(img: &Bgr) -> (Bgr, f64, f64) {
    let (mut img, mut rh, mut rw) = (img.clone(), 1.0, 1.0);
    for (too_big, side) in [(true, MAX_SIDE), (false, MIN_SIDE)] {
        let (w, h) = (img.w, img.h);
        let r = if too_big && w.max(h) > side { side as f64 / w.max(h) as f64 }
                else if !too_big && w.min(h) < side { side as f64 / w.min(h) as f64 }
                else { continue };
        let (nw, nh) = (round32(w, r), round32(h, r));
        if nw == 0 || nh == 0 {
            continue;
        }
        img = img.resize_linear(nw, nh);
        (rh, rw) = (h as f64 / nh as f64, w as f64 / nw as f64);
    }
    (img, rh, rw)
}

/// Reads text from HUD crops. The analysis depends on this trait, not on the ONNX engine, so it can be
/// tested with a fake reader and the engine can be swapped.
pub trait TextReader {
    /// Every word with its centre in the crop's own pixels. `detail` keeps very small text (slower).
    fn read(&mut self, crop: &Bgr, detail: bool) -> Result<Vec<OcrItem>>;
    /// One short value (a number), recognition only.
    fn read_one(&mut self, crop: &Bgr) -> Result<String>;
}

impl Ocr {
    /// Loads both models (about 2 s). `threads`: ONNX Runtime threads for this engine.
    pub fn new(models: &Path, threads: usize) -> Result<Ocr> {
        Ok(Ocr {
            det: Detector { session: session(&models.join("ch_PP-OCRv4_det_infer.onnx"), threads)? },
            rec: Recognizer::new(session(&models.join("ch_PP-OCRv4_rec_infer.onnx"), threads)?)?,
        })
    }

    /// RapidOCR's full pipeline: resize, letterbox thin strips, detect, read each box, map boxes back.
    fn detect_and_read(&mut self, raw: &Bgr, limit: Limit) -> Result<Vec<(Quad, String, f32)>> {
        let (img, ratio_h, ratio_w) = global_preprocess(raw);
        let pad = if img.h <= MIN_HEIGHT || img.w as f64 / img.h as f64 > WIDTH_HEIGHT_RATIO {
            let new_h = ((img.w as f64 / WIDTH_HEIGHT_RATIO) as usize).max(MIN_HEIGHT) * 2;
            new_h.abs_diff(img.h) / 2
        } else {
            0
        };
        let img = if pad > 0 { img.pad_vertical(pad) } else { img };
        let boxes = self.det.detect(&img, limit)?;
        if boxes.is_empty() {
            return Ok(vec![]);
        }
        let boxes = sorted_boxes(boxes);
        let crops: Vec<Bgr> = boxes.iter().map(|q| rotate_crop(&img, q)).collect();
        let texts = self.rec.recognize(&crops)?;
        let back = |p: (f64, f64)| ((p.0 * ratio_w).clamp(0.0, raw.w as f64), ((p.1 - pad as f64) * ratio_h).clamp(0.0, raw.h as f64));
        Ok(boxes.into_iter().zip(texts)
            .filter(|(_, (_, c))| *c >= TEXT_SCORE)
            .map(|(q, (t, c))| (q.map(back), t, c))
            .collect())
    }
}

impl TextReader for Ocr {
    fn read(&mut self, crop: &Bgr, detail: bool) -> Result<Vec<OcrItem>> {
        if crop.is_empty() {
            return Ok(vec![]);
        }
        let big = crop.resize_cubic(crop.w * UPSCALE, crop.h * UPSCALE);
        let found = self.detect_and_read(&big, if detail { Limit::Min } else { Limit::Max })?;
        let s = UPSCALE as f64;
        Ok(found.into_iter().map(|(q, text, conf)| OcrItem {
            text: text.trim().to_string(),
            x: q.iter().map(|p| p.0).sum::<f64>() / 4.0 / s,
            y: q.iter().map(|p| p.1).sum::<f64>() / 4.0 / s,
            conf: conf as f64,
        }).collect())
    }

    /// Read from the brightness channel, which keeps coloured digits readable.
    fn read_one(&mut self, crop: &Bgr) -> Result<String> {
        if crop.is_empty() {
            return Ok(String::new());
        }
        let big = crop.resize_cubic(crop.w * NUMBER_SCALE, crop.h * NUMBER_SCALE);
        let v = Bgr::from_gray(&big.to_hsv().channel(2));
        let (img, _, _) = global_preprocess(&v);
        let r = self.rec.recognize(&[img])?;
        Ok(r[0].0.trim().to_string())
    }
}
