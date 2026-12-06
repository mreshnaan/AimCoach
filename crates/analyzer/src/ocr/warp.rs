//! Cut a detected text box out of the image, straightened (RapidOCR get_rotate_crop_image).
use imageproc::geometric_transformations::Projection;

use super::geom::{dist, Quad};
use crate::image::{cubic_weights, Bgr};

const TAB: f64 = 32.0; // cv2.warpPerspective quantises sample positions to 1/32 pixel
const UPRIGHT_RATIO: f64 = 1.5; // a box this much taller than wide is vertical text: turn it

/// The box straightened by a perspective warp (bicubic, edge pixels repeated, like cv2.warpPerspective
/// with BORDER_REPLICATE), turned upright when much taller than wide.
pub fn rotate_crop(img: &Bgr, q: &Quad) -> Bgr {
    let cw = dist(q[0], q[1]).max(dist(q[2], q[3])) as usize;
    let ch = dist(q[0], q[3]).max(dist(q[1], q[2])) as usize;
    if cw == 0 || ch == 0 || img.is_empty() {
        return Bgr::new(0, 0);
    }
    let dst = [(0.0, 0.0), (cw as f32, 0.0), (cw as f32, ch as f32), (0.0, ch as f32)];
    let Some(proj) = Projection::from_control_points(dst, q.map(|p| (p.0 as f32, p.1 as f32))) else {
        return Bgr::new(0, 0);
    };
    let mut out = Bgr::new(cw, ch);
    for y in 0..ch {
        for x in 0..cw {
            let (sx, sy) = proj * (x as f32, y as f32);
            let i = (y * cw + x) * 3;
            out.data[i..i + 3].copy_from_slice(&sample_cubic(img, sx as f64, sy as f64));
        }
    }
    if ch as f64 / cw as f64 >= UPRIGHT_RATIO { rot90_ccw(&out) } else { out }
}

/// Bicubic sample at (x, y), position quantised to 1/32 px, coordinates clamped to the image.
fn sample_cubic(img: &Bgr, x: f64, y: f64) -> [u8; 3] {
    let (qx, qy) = ((x * TAB).round() as i64, (y * TAB).round() as i64);
    let (ix, iy) = (qx >> 5, qy >> 5);
    let (wx, wy) = (cubic_weights((qx & 31) as f64 / TAB), cubic_weights((qy & 31) as f64 / TAB));
    let (lx, ly) = (img.w as i64 - 1, img.h as i64 - 1);
    let mut px = [0u8; 3];
    for (c, out) in px.iter_mut().enumerate() {
        let mut v = 0.0;
        for (j, wj) in wy.iter().enumerate() {
            let yy = (iy - 1 + j as i64).clamp(0, ly) as usize;
            for (i, wi) in wx.iter().enumerate() {
                let xx = (ix - 1 + i as i64).clamp(0, lx) as usize;
                v += img.data[(yy * img.w + xx) * 3 + c] as f64 * wi * wj;
            }
        }
        *out = v.round_ties_even().clamp(0.0, 255.0) as u8;
    }
    px
}

/// np.rot90: a quarter turn counter-clockwise.
fn rot90_ccw(img: &Bgr) -> Bgr {
    let mut r = Bgr::new(img.h, img.w);
    for i in 0..img.w {
        for j in 0..img.h {
            let s = (j * img.w + (img.w - 1 - i)) * 3;
            let d = (i * img.h + j) * 3;
            r.data[d..d + 3].copy_from_slice(&img.data[s..s + 3]);
        }
    }
    r
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ramp(w: usize, h: usize) -> Bgr {
        Bgr { w, h, data: (0..w * h * 3).map(|i| (i % 251) as u8).collect() }
    }

    #[test]
    fn straight_crop_copies_pixels() {
        let img = ramp(8, 8);
        let c = rotate_crop(&img, &[(2.0, 2.0), (6.0, 2.0), (6.0, 5.0), (2.0, 5.0)]);
        assert_eq!((c.w, c.h), (4, 3));
        assert_eq!(c.px(0, 0), img.px(2, 2));
        assert_eq!(c.px(3, 2), img.px(5, 4));
    }

    #[test]
    fn tall_box_is_turned() {
        let c = rotate_crop(&ramp(8, 12), &[(1.0, 1.0), (3.0, 1.0), (3.0, 9.0), (1.0, 9.0)]);
        assert_eq!((c.w, c.h), (8, 2));
    }

    #[test]
    fn rot90_moves_top_right_to_top_left() {
        let img = ramp(3, 2);
        assert_eq!(rot90_ccw(&img).px(0, 0), img.px(2, 0));
    }
}
