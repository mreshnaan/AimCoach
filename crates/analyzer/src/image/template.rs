//! Template matching: cv2.matchTemplate with TM_CCOEFF_NORMED (imageproc has no such mode).
use super::Gray;

/// Best TM_CCOEFF_NORMED score of `tpl` slid over `img` (1 = perfect match). Returns -1 when the
/// template does not fit inside the image.
pub fn match_ccoeff_normed_max(img: &Gray, tpl: &Gray) -> f32 {
    if tpl.w == 0 || tpl.h == 0 || img.w < tpl.w || img.h < tpl.h {
        return -1.0;
    }
    let n = (tpl.w * tpl.h) as f64;
    let t_mean = tpl.data.iter().map(|&v| v as f64).sum::<f64>() / n;
    let t: Vec<f64> = tpl.data.iter().map(|&v| v as f64 - t_mean).collect();
    let t_norm = t.iter().map(|v| v * v).sum::<f64>().sqrt();
    let mut best = f64::MIN;
    for oy in 0..=img.h - tpl.h {
        for ox in 0..=img.w - tpl.w {
            best = best.max(score_at(img, tpl.w, tpl.h, &t, t_norm, ox, oy));
        }
    }
    best as f32
}

fn score_at(img: &Gray, tw: usize, th: usize, t: &[f64], t_norm: f64, ox: usize, oy: usize) -> f64 {
    let n = (tw * th) as f64;
    let (mut sum, mut sum2, mut num) = (0.0, 0.0, 0.0);
    for ty in 0..th {
        let row = &img.data[(oy + ty) * img.w + ox..][..tw];
        for (tx, &v) in row.iter().enumerate() {
            let v = v as f64;
            sum += v;
            sum2 += v * v;
            num += v * t[ty * tw + tx];
        }
    }
    let denom = (sum2 - sum * sum / n).max(0.0).sqrt() * t_norm;
    // OpenCV: a flat window (denominator ~0) scores 0 unless the numerator is tiny as well
    if num.abs() < denom {
        num / denom
    } else if num.abs() < denom * 1.125 {
        num.signum()
    } else {
        0.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn gray(w: usize, h: usize, data: Vec<u8>) -> Gray {
        Gray { w, h, data }
    }

    #[test]
    fn finds_an_exact_copy() {
        let tpl = gray(2, 2, vec![255, 0, 0, 255]);
        let mut img = gray(5, 4, vec![0; 20]);
        for (x, y) in [(2, 1), (3, 2)] {
            img.data[y * 5 + x] = 255;
        }
        assert!((match_ccoeff_normed_max(&img, &tpl) - 1.0).abs() < 1e-6);
    }

    #[test]
    fn flat_image_scores_zero_and_too_small_is_minus_one() {
        let tpl = gray(2, 2, vec![255, 0, 0, 255]);
        assert_eq!(match_ccoeff_normed_max(&gray(3, 3, vec![80; 9]), &tpl), 0.0);
        assert_eq!(match_ccoeff_normed_max(&gray(1, 1, vec![0]), &tpl), -1.0);
    }
}
