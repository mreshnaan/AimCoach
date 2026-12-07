//! Text detection: PP-OCRv4 DB model + RapidOCR's post-processing (thresh 0.3, box_thresh 0.5,
//! unclip 1.6, 2x2 dilation, fast box score).
use anyhow::Result;
use image::GrayImage;
use imageproc::contours::find_contours;
use ort::{session::Session, value::Tensor};

use super::geom::{box_score_fast, clip_quad, mini_box, order_clockwise, unclip, Pt, Quad};
use crate::image::Bgr;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Limit {
    /// Long side capped (960 / 1500 / 2000 by image size): fast, the normal read.
    Max,
    /// Short side raised to 736: ~10x slower on wide strips, keeps tiny text (damage numbers).
    Min,
}

pub struct Detector {
    pub session: Session,
}

/// RapidOCR's resize-to-multiple-of-32 rule: int(side * ratio), then rounded to 32 (half to even).
pub(crate) fn round32(side: usize, ratio: f64) -> usize {
    (((side as f64 * ratio) as usize) as f64 / 32.0).round_ties_even() as usize * 32
}

impl Detector {
    pub fn detect(&mut self, img: &Bgr, limit: Limit) -> Result<Vec<Quad>> {
        let (w, h) = (img.w, img.h);
        let long = w.max(h);
        let ratio = match limit {
            Limit::Max => {
                let side = if long < 960 { 960 } else if long < 1500 { 1500 } else { 2000 };
                if long > side { side as f64 / long as f64 } else { 1.0 }
            }
            Limit::Min => {
                let short = w.min(h);
                if short < 736 { 736.0 / short as f64 } else { 1.0 }
            }
        };
        let (rw, rh) = (round32(w, ratio), round32(h, ratio));
        if rw == 0 || rh == 0 {
            return Ok(vec![]);
        }
        let small = img.resize_linear(rw, rh);
        let mut input = vec![0f32; 3 * rw * rh];
        for (i, p) in small.data.as_chunks::<3>().0.iter().enumerate() {
            for c in 0..3 {
                input[c * rw * rh + i] = (p[c] as f32 / 255.0 - 0.5) / 0.5;
            }
        }
        let tensor = Tensor::from_array(([1usize, 3, rh, rw], input))?;
        let outputs = self.session.run(ort::inputs![tensor])?;
        let (_, pred) = outputs[0].try_extract_tensor::<f32>()?;
        let pred = pred.to_vec();
        Ok(boxes_from_map(&pred, rw, rh, w, h))
    }
}

/// DB post-processing: probability map (pw x ph) -> boxes in the coordinates of a dw x dh image.
fn boxes_from_map(pred: &[f32], pw: usize, ph: usize, dw: usize, dh: usize) -> Vec<Quad> {
    let on: Vec<bool> = pred.iter().map(|&p| p > 0.3).collect();
    // cv2.dilate with a 2x2 kernel: a pixel is set when it or its left, upper or upper-left neighbour is
    let mut bitmap = GrayImage::new(pw as u32, ph as u32);
    for y in 0..ph {
        for x in 0..pw {
            let hit = on[y * pw + x] || (x > 0 && on[y * pw + x - 1]) || (y > 0 && on[(y - 1) * pw + x])
                || (x > 0 && y > 0 && on[(y - 1) * pw + x - 1]);
            bitmap.put_pixel(x as u32, y as u32, image::Luma([if hit { 255 } else { 0 }]));
        }
    }
    let mut out = vec![];
    for c in find_contours::<i32>(&bitmap).into_iter().take(1000) {
        let pts: Vec<Pt> = c.points.iter().map(|p| (p.x as f64, p.y as f64)).collect();
        let (q, side) = mini_box(&pts);
        if side < 3.0 || box_score_fast(pred, pw, ph, &q) < 0.5 {
            continue;
        }
        let (q, side) = mini_box(&unclip(&q, 1.6));
        if side < 5.0 {
            continue;
        }
        let q = q.map(|p| (
            (p.0 / pw as f64 * dw as f64).round_ties_even().clamp(0.0, dw as f64),
            (p.1 / ph as f64 * dh as f64).round_ties_even().clamp(0.0, dh as f64),
        ));
        // filter_tag_det_res
        let q = clip_quad(&order_clockwise(&q), dw, dh);
        let side_w = ((q[0].0 - q[1].0).powi(2) + (q[0].1 - q[1].1).powi(2)).sqrt() as i64;
        let side_h = ((q[0].0 - q[3].0).powi(2) + (q[0].1 - q[3].1).powi(2)).sqrt() as i64;
        if side_w > 3 && side_h > 3 {
            out.push(q);
        }
    }
    out
}
