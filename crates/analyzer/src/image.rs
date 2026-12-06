//! 8-bit images and the OpenCV operations the analyser uses, giving the same numbers as cv2
//! (resizes within 1 grey level: OpenCV uses fixed-point maths, this uses f32 with the same taps).
use std::path::Path;

use anyhow::{Context, Result};

/// A 3-channel image, row-major, OpenCV channel order (B, G, R). HSV images reuse it with H, S, V.
#[derive(Clone, Debug, PartialEq)]
pub struct Bgr {
    pub w: usize,
    pub h: usize,
    pub data: Vec<u8>,
}

/// A 1-channel image. Masks use 0 and 255.
#[derive(Clone, Debug, PartialEq)]
pub struct Gray {
    pub w: usize,
    pub h: usize,
    pub data: Vec<u8>,
}

impl Bgr {
    pub fn new(w: usize, h: usize) -> Self {
        Bgr { w, h, data: vec![0; w * h * 3] }
    }

    pub fn load_png(path: &Path) -> Result<Bgr> {
        let rgb = ::image::open(path).with_context(|| format!("open {}", path.display()))?.to_rgb8();
        let (w, h) = (rgb.width() as usize, rgb.height() as usize);
        let mut data = rgb.into_raw();
        for p in data.chunks_exact_mut(3) {
            p.swap(0, 2);
        }
        Ok(Bgr { w, h, data })
    }

    pub fn is_empty(&self) -> bool {
        self.w == 0 || self.h == 0
    }

    pub fn px(&self, x: usize, y: usize) -> [u8; 3] {
        let i = (y * self.w + x) * 3;
        [self.data[i], self.data[i + 1], self.data[i + 2]]
    }

    /// Rows y0..y1, columns x0..x1, clamped to the image like a numpy slice.
    pub fn crop(&self, x0: usize, y0: usize, x1: usize, y1: usize) -> Bgr {
        let (x1, y1) = (x1.min(self.w), y1.min(self.h));
        let (x0, y0) = (x0.min(x1), y0.min(y1));
        let w = x1 - x0;
        let mut data = Vec::with_capacity(w * (y1 - y0) * 3);
        for y in y0..y1 {
            let s = (y * self.w + x0) * 3;
            data.extend_from_slice(&self.data[s..s + w * 3]);
        }
        Bgr { w, h: y1 - y0, data }
    }

    /// cv2.COLOR_BGR2HSV for 8-bit images (H 0..180), with OpenCV's fixed-point tables.
    pub fn to_hsv(&self) -> Bgr {
        const SHIFT: i32 = 12;
        let mut data = Vec::with_capacity(self.data.len());
        for p in self.data.chunks_exact(3) {
            let (b, g, r) = (p[0] as i32, p[1] as i32, p[2] as i32);
            let v = b.max(g).max(r);
            let diff = v - b.min(g).min(r);
            let s = if v == 0 { 0 } else {
                let sdiv = ((255 << SHIFT) as f64 / v as f64).round_ties_even() as i32;
                (diff * sdiv + (1 << (SHIFT - 1))) >> SHIFT
            };
            let h = if diff == 0 { 0 } else {
                let hdiv = ((180 << SHIFT) as f64 / (6.0 * diff as f64)).round_ties_even() as i32;
                let raw = if v == r { g - b } else if v == g { b - r + 2 * diff } else { r - g + 4 * diff };
                let h = (raw * hdiv + (1 << (SHIFT - 1))) >> SHIFT;
                if h < 0 { h + 180 } else { h }
            };
            data.extend_from_slice(&[h as u8, s as u8, v as u8]);
        }
        Bgr { w: self.w, h: self.h, data }
    }

    pub fn resize_linear(&self, w: usize, h: usize) -> Bgr {
        Bgr { w, h, data: resize(&self.data, self.w, self.h, 3, w, h, Kernel::Linear) }
    }

    pub fn resize_cubic(&self, w: usize, h: usize) -> Bgr {
        Bgr { w, h, data: resize(&self.data, self.w, self.h, 3, w, h, Kernel::Cubic) }
    }

    /// Black rows added above and below (cv2.copyMakeBorder with BORDER_CONSTANT 0).
    pub fn pad_vertical(&self, pad: usize) -> Bgr {
        let mut data = vec![0; pad * self.w * 3];
        data.extend_from_slice(&self.data);
        data.extend(std::iter::repeat(0).take(pad * self.w * 3));
        Bgr { w: self.w, h: self.h + 2 * pad, data }
    }

    pub fn from_gray(g: &Gray) -> Bgr {
        Bgr { w: g.w, h: g.h, data: g.data.iter().flat_map(|&v| [v, v, v]).collect() }
    }

    pub fn channel(&self, c: usize) -> Gray {
        Gray { w: self.w, h: self.h, data: self.data.chunks_exact(3).map(|p| p[c]).collect() }
    }
}

impl Gray {
    pub fn new(w: usize, h: usize) -> Self {
        Gray { w, h, data: vec![0; w * h] }
    }

    pub fn from_luma_png(bytes: &[u8]) -> Result<Gray> {
        let g = ::image::load_from_memory(bytes)?.to_luma8();
        Ok(Gray { w: g.width() as usize, h: g.height() as usize, data: g.into_raw() })
    }

    pub fn resize_linear(&self, w: usize, h: usize) -> Gray {
        Gray { w, h, data: resize(&self.data, self.w, self.h, 1, w, h, Kernel::Linear) }
    }

    pub fn resize_area(&self, w: usize, h: usize) -> Gray {
        Gray { w, h, data: resize(&self.data, self.w, self.h, 1, w, h, Kernel::Area) }
    }
}

/// cv2.inRange on an HSV image: 255 where every channel is within [lo, hi].
pub fn in_range(hsv: &Bgr, lo: [u8; 3], hi: [u8; 3]) -> Gray {
    let data = hsv.data.chunks_exact(3)
        .map(|p| if (0..3).all(|c| p[c] >= lo[c] && p[c] <= hi[c]) { 255 } else { 0 })
        .collect();
    Gray { w: hsv.w, h: hsv.h, data }
}

#[derive(Clone, Copy)]
enum Kernel {
    Linear,
    Cubic,
    Area,
}

/// Source taps (index, weight) for each destination coordinate along one axis.
fn taps(src: usize, dst: usize, kernel: Kernel) -> Vec<Vec<(usize, f32)>> {
    let scale = src as f64 / dst as f64;
    let last = src as i64 - 1;
    let clamp = |i: i64| i.clamp(0, last) as usize;
    (0..dst).map(|d| match kernel {
        Kernel::Area if scale >= 1.0 => {
            // cv2 computeResizeAreaTab: the source cells covered by this destination cell
            let (f1, f2) = (d as f64 * scale, (d + 1) as f64 * scale);
            let (s1, s2) = (f1.ceil(), f2.floor());
            let cell = scale.min(src as f64 - f1);
            let mut t = Vec::new();
            if s1 - f1 > 1e-3 {
                t.push((clamp(s1 as i64 - 1), ((s1 - f1) / cell) as f32));
            }
            for s in s1 as i64..s2 as i64 {
                t.push((clamp(s), (1.0 / cell) as f32));
            }
            if f2 - s2 > 1e-3 {
                t.push((clamp(s2 as i64), ((f2 - s2).min(1.0).min(cell) / cell) as f32));
            }
            t
        }
        Kernel::Linear | Kernel::Area => {
            let fx = (d as f64 + 0.5) * scale - 0.5;
            let mut sx = fx.floor() as i64;
            let mut f = fx - sx as f64;
            if sx < 0 {
                f = 0.0;
                sx = 0;
            }
            if sx >= last {
                f = 0.0;
                sx = last;
            }
            vec![(clamp(sx), (1.0 - f) as f32), (clamp(sx + 1), f as f32)]
        }
        Kernel::Cubic => {
            let fx = (d as f64 + 0.5) * scale - 0.5;
            let sx = fx.floor() as i64;
            cubic_weights(fx - sx as f64).iter().enumerate()
                .map(|(k, w)| (clamp(sx - 1 + k as i64), *w as f32)).collect()
        }
    }).collect()
}

/// OpenCV bicubic weights (A = -0.75) for taps at -1, 0, 1, 2 around the sample.
pub(crate) fn cubic_weights(x: f64) -> [f64; 4] {
    const A: f64 = -0.75;
    let c0 = ((A * (x + 1.0) - 5.0 * A) * (x + 1.0) + 8.0 * A) * (x + 1.0) - 4.0 * A;
    let c1 = ((A + 2.0) * x - (A + 3.0)) * x * x + 1.0;
    let c2 = ((A + 2.0) * (1.0 - x) - (A + 3.0)) * (1.0 - x) * (1.0 - x) + 1.0;
    [c0, c1, c2, 1.0 - c0 - c1 - c2]
}

/// Separable resize: horizontal pass into f32 rows, then vertical pass, rounded like cv2's saturate_cast.
fn resize(src: &[u8], sw: usize, sh: usize, ch: usize, dw: usize, dh: usize, kernel: Kernel) -> Vec<u8> {
    if sw == 0 || sh == 0 || dw == 0 || dh == 0 {
        return vec![0; dw * dh * ch];
    }
    let (tx, ty) = (taps(sw, dw, kernel), taps(sh, dh, kernel));
    let mut rows = vec![0f32; sh * dw * ch];
    for y in 0..sh {
        for (x, t) in tx.iter().enumerate() {
            for c in 0..ch {
                rows[(y * dw + x) * ch + c] = t.iter().map(|&(s, w)| src[(y * sw + s) * ch + c] as f32 * w).sum();
            }
        }
    }
    let mut out = vec![0u8; dw * dh * ch];
    for (y, t) in ty.iter().enumerate() {
        for x in 0..dw * ch {
            let v: f32 = t.iter().map(|&(s, w)| rows[s * dw * ch + x] * w).sum();
            out[y * dw * ch + x] = v.round_ties_even().clamp(0.0, 255.0) as u8;
        }
    }
    out
}
