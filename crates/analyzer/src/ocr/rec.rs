//! Text recognition: PP-OCRv4 CRNN model (48 px high input) + CTC greedy decoding, batched like RapidOCR
//! (sorted by aspect ratio, 6 per batch, each batch padded to its widest image).
use anyhow::{anyhow, Result};
use ort::{session::Session, value::Tensor};

use crate::image::Bgr;

const H: usize = 48;
const BASE_W: usize = 320;
const BATCH: usize = 6;

pub struct Recognizer {
    pub session: Session,
    chars: Vec<String>,
}

impl Recognizer {
    pub fn new(session: Session) -> Result<Self> {
        let list = session.metadata()?.custom("character").ok_or_else(|| anyhow!("rec model has no character list"))?;
        let mut chars: Vec<String> = list.lines().map(str::to_string).collect();
        chars.insert(0, "blank".into()); // CTC blank, never output
        chars.push(" ".into());
        Ok(Recognizer { session, chars })
    }

    pub fn recognize(&mut self, imgs: &[Bgr]) -> Result<Vec<(String, f32)>> {
        let mut out = vec![(String::new(), 0.0f32); imgs.len()];
        let ratio = |i: &Bgr| if i.h == 0 { 0.0 } else { i.w as f64 / i.h as f64 };
        let mut order: Vec<usize> = (0..imgs.len()).collect();
        order.sort_by(|&a, &b| ratio(&imgs[a]).total_cmp(&ratio(&imgs[b])));
        for batch in order.chunks(BATCH) {
            let max_ratio = batch.iter().map(|&i| ratio(&imgs[i])).fold(BASE_W as f64 / H as f64, f64::max);
            let width = (H as f64 * max_ratio) as usize;
            let mut input = vec![0f32; batch.len() * 3 * H * width];
            for (n, &i) in batch.iter().enumerate() {
                let img = &imgs[i];
                if img.is_empty() {
                    continue;
                }
                let want = (H as f64 * ratio(img)).ceil() as usize;
                let rw = want.min(width).max(1);
                let small = img.resize_linear(rw, H);
                for y in 0..H {
                    for x in 0..rw {
                        let p = small.px(x, y);
                        for c in 0..3 {
                            input[((n * 3 + c) * H + y) * width + x] = (p[c] as f32 / 255.0 - 0.5) / 0.5;
                        }
                    }
                }
            }
            let tensor = Tensor::from_array(([batch.len(), 3, H, width], input))?;
            let outputs = self.session.run(ort::inputs![tensor])?;
            let (shape, probs) = outputs[0].try_extract_tensor::<f32>()?;
            let (steps, classes) = (shape[1] as usize, shape[2] as usize);
            for (n, &i) in batch.iter().enumerate() {
                out[i] = decode(&self.chars, &probs[n * steps * classes..(n + 1) * steps * classes], classes);
            }
        }
        Ok(out)
    }
}

/// Greedy CTC: best class per step, repeats merged, blanks dropped; confidence = mean kept probability.
fn decode(chars: &[String], probs: &[f32], classes: usize) -> (String, f32) {
    let (mut text, mut confs, mut prev) = (String::new(), vec![], usize::MAX);
    for step in probs.chunks_exact(classes) {
        let (idx, p) = step.iter().enumerate().fold((0, f32::MIN), |b, (i, &v)| if v > b.1 { (i, v) } else { b });
        if idx != prev && idx != 0 {
            text.push_str(chars.get(idx).map(String::as_str).unwrap_or(""));
            confs.push(p);
        }
        prev = idx;
    }
    let conf = if confs.is_empty() { 0.0 } else { confs.iter().sum::<f32>() / confs.len() as f32 };
    (text, conf)
}

#[cfg(test)]
mod tests {
    use super::decode;

    #[test]
    fn ctc_merges_repeats_and_drops_blanks() {
        let chars: Vec<String> = ["blank", "2", "8"].iter().map(|s| s.to_string()).collect();
        // steps: 2, 2, blank, 8, 8  ->  "28"
        let probs = [0.1, 0.9, 0.0, 0.2, 0.8, 0.0, 0.9, 0.1, 0.0, 0.0, 0.3, 0.7, 0.0, 0.1, 0.9];
        let (text, conf) = decode(&chars, &probs, 3);
        assert_eq!(text, "28");
        assert!((conf - 0.8).abs() < 1e-6); // mean of the first kept step of each run: 0.9 and 0.7
    }
}
