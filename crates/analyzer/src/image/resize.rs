//! Resizing with the same sampling taps as cv2.resize (INTER_LINEAR, INTER_CUBIC, INTER_AREA).

#[derive(Clone, Copy)]
pub(crate) enum Kernel {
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
pub(crate) fn resize(src: &[u8], sw: usize, sh: usize, ch: usize, dw: usize, dh: usize, kernel: Kernel) -> Vec<u8> {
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
