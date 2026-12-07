//! 8-bit images and the OpenCV operations the analyser uses, giving the same numbers as cv2
//! (resizes within 1 grey level: OpenCV uses fixed-point maths, this uses f32 with the same taps).
use std::path::Path;

use anyhow::{Context, Result};

mod resize;
pub mod template;

pub(crate) use resize::cubic_weights;
use resize::{resize, Kernel};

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
        for p in data.as_chunks_mut::<3>().0 {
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
        for p in self.data.as_chunks::<3>().0 {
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
        data.extend(std::iter::repeat_n(0, pad * self.w * 3));
        Bgr { w: self.w, h: self.h + 2 * pad, data }
    }

    pub fn from_gray(g: &Gray) -> Bgr {
        Bgr { w: g.w, h: g.h, data: g.data.iter().flat_map(|&v| [v, v, v]).collect() }
    }

    pub fn channel(&self, c: usize) -> Gray {
        Gray { w: self.w, h: self.h, data: self.data.as_chunks::<3>().0.iter().map(|p| p[c]).collect() }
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
    let data = hsv.data.as_chunks::<3>().0.iter()
        .map(|p| if (0..3).all(|c| p[c] >= lo[c] && p[c] <= hi[c]) { 255 } else { 0 })
        .collect();
    Gray { w: hsv.w, h: hsv.h, data }
}
