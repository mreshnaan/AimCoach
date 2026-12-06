//! Box geometry from RapidOCR's DB post-processing, ported without OpenCV.

pub type Pt = (f64, f64);
pub type Quad = [Pt; 4];

fn cross(o: Pt, a: Pt, b: Pt) -> f64 {
    (a.0 - o.0) * (b.1 - o.1) - (a.1 - o.1) * (b.0 - o.0)
}

pub(crate) fn dist(a: Pt, b: Pt) -> f64 {
    ((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)).sqrt()
}

fn hull(points: &[Pt]) -> Vec<Pt> {
    let mut p = points.to_vec();
    p.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.total_cmp(&b.1)));
    p.dedup();
    if p.len() < 3 {
        return p;
    }
    let mut lower: Vec<Pt> = vec![];
    for &q in &p {
        while lower.len() >= 2 && cross(lower[lower.len() - 2], lower[lower.len() - 1], q) <= 0.0 {
            lower.pop();
        }
        lower.push(q);
    }
    let mut upper: Vec<Pt> = vec![];
    for &q in p.iter().rev() {
        while upper.len() >= 2 && cross(upper[upper.len() - 2], upper[upper.len() - 1], q) <= 0.0 {
            upper.pop();
        }
        upper.push(q);
    }
    lower.pop();
    upper.pop();
    lower.extend(upper);
    lower
}

/// cv2.minAreaRect + cv2.boxPoints: the smallest rotated rectangle around the points, as
/// (corners, side along the chosen edge, the other side).
pub fn min_area_rect(points: &[Pt]) -> (Quad, f64, f64) {
    let h = hull(points);
    match h.len() {
        0 => return ([(0.0, 0.0); 4], 0.0, 0.0),
        1 => return ([h[0]; 4], 0.0, 0.0),
        2 => return ([h[0], h[1], h[1], h[0]], dist(h[0], h[1]), 0.0),
        _ => {}
    }
    let mut best: Option<(f64, Quad, f64, f64)> = None;
    for i in 0..h.len() {
        let (a, b) = (h[i], h[(i + 1) % h.len()]);
        let len = dist(a, b);
        if len == 0.0 {
            continue;
        }
        let u = ((b.0 - a.0) / len, (b.1 - a.1) / len);
        let v = (-u.1, u.0);
        let (mut umin, mut umax, mut vmin, mut vmax) = (f64::MAX, f64::MIN, f64::MAX, f64::MIN);
        for p in &h {
            let (pu, pv) = (p.0 * u.0 + p.1 * u.1, p.0 * v.0 + p.1 * v.1);
            (umin, umax, vmin, vmax) = (umin.min(pu), umax.max(pu), vmin.min(pv), vmax.max(pv));
        }
        let area = (umax - umin) * (vmax - vmin);
        if best.map_or(true, |b| area < b.0) {
            let at = |s: f64, t: f64| (s * u.0 + t * v.0, s * u.1 + t * v.1);
            best = Some((area, [at(umin, vmin), at(umax, vmin), at(umax, vmax), at(umin, vmax)], umax - umin, vmax - vmin));
        }
    }
    let (_, q, w, hgt) = best.unwrap();
    (q, w, hgt)
}

/// RapidOCR get_mini_boxes: the min-area rectangle with corners ordered top-left, top-right,
/// bottom-right, bottom-left, and its shorter side.
pub fn mini_box(points: &[Pt]) -> (Quad, f64) {
    let (q, w, h) = min_area_rect(points);
    let mut p = q.to_vec();
    p.sort_by(|a, b| a.0.total_cmp(&b.0)); // stable, like Python's sorted
    let (i1, i4) = if p[1].1 > p[0].1 { (0, 1) } else { (1, 0) };
    let (i2, i3) = if p[3].1 > p[2].1 { (2, 3) } else { (3, 2) };
    ([p[i1], p[i2], p[i3], p[i4]], w.min(h))
}

fn inside_or_on(q: &[(i64, i64); 4], x: i64, y: i64) -> bool {
    let mut sign = 0i64;
    for i in 0..4 {
        let (a, b) = (q[i], q[(i + 1) % 4]);
        let c = (b.0 - a.0) * (y - a.1) - (b.1 - a.1) * (x - a.0);
        if c != 0 {
            if sign != 0 && c.signum() != sign {
                return false;
            }
            sign = c.signum();
        }
    }
    true
}

/// RapidOCR box_score_fast: mean of the probability map inside the box.
pub fn box_score_fast(pred: &[f32], w: usize, h: usize, q: &Quad) -> f32 {
    let clampx = |v: f64| (v as i64).clamp(0, w as i64 - 1);
    let clampy = |v: f64| (v as i64).clamp(0, h as i64 - 1);
    let xmin = clampx(q.iter().map(|p| p.0).fold(f64::MAX, f64::min).floor());
    let xmax = clampx(q.iter().map(|p| p.0).fold(f64::MIN, f64::max).ceil());
    let ymin = clampy(q.iter().map(|p| p.1).fold(f64::MAX, f64::min).floor());
    let ymax = clampy(q.iter().map(|p| p.1).fold(f64::MIN, f64::max).ceil());
    let local = q.map(|p| ((p.0 - xmin as f64) as i64, (p.1 - ymin as f64) as i64));
    let (mut sum, mut n) = (0.0f64, 0usize);
    for y in ymin..=ymax {
        for x in xmin..=xmax {
            if inside_or_on(&local, x - xmin, y - ymin) {
                sum += pred[y as usize * w + x as usize] as f64;
                n += 1;
            }
        }
    }
    if n == 0 { 0.0 } else { (sum / n as f64) as f32 }
}

/// RapidOCR unclip on a rectangle: grow every side by area * ratio / perimeter. pyclipper works on whole
/// pixels, so the corners are truncated before and rounded after, as it does.
pub fn unclip(q: &Quad, ratio: f64) -> Quad {
    let area = (0..4).map(|i| q[i].0 * q[(i + 1) % 4].1 - q[(i + 1) % 4].0 * q[i].1).sum::<f64>().abs() / 2.0;
    let len: f64 = (0..4).map(|i| dist(q[i], q[(i + 1) % 4])).sum();
    let d = area * ratio / len;
    let qi = q.map(|p| (p.0.trunc(), p.1.trunc()));
    let c = ((qi[0].0 + qi[2].0) / 2.0, (qi[0].1 + qi[2].1) / 2.0);
    let (wu, hv) = (dist(qi[0], qi[1]), dist(qi[0], qi[3]));
    let u = ((qi[1].0 - qi[0].0) / wu, (qi[1].1 - qi[0].1) / wu);
    let v = ((qi[3].0 - qi[0].0) / hv, (qi[3].1 - qi[0].1) / hv);
    let (hw, hh) = (wu / 2.0 + d, hv / 2.0 + d);
    let at = |s: f64, t: f64| ((c.0 + s * u.0 + t * v.0).round(), (c.1 + s * u.1 + t * v.1).round());
    [at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)]
}

/// order_points_clockwise: top-left, top-right, bottom-right, bottom-left.
pub fn order_clockwise(q: &Quad) -> Quad {
    let mut p = q.to_vec();
    p.sort_by(|a, b| a.0.total_cmp(&b.0));
    let (mut l, mut r) = (vec![p[0], p[1]], vec![p[2], p[3]]);
    l.sort_by(|a, b| a.1.total_cmp(&b.1));
    r.sort_by(|a, b| a.1.total_cmp(&b.1));
    [l[0], r[0], r[1], l[1]]
}

/// clip_det_res: corners clamped inside the image, whole pixels.
pub fn clip_quad(q: &Quad, w: usize, h: usize) -> Quad {
    q.map(|p| (p.0.clamp(0.0, w as f64 - 1.0).trunc(), p.1.clamp(0.0, h as f64 - 1.0).trunc()))
}

/// RapidOCR sorted_boxes: top to bottom, then left to right within 10 px rows.
pub fn sorted_boxes(mut b: Vec<Quad>) -> Vec<Quad> {
    b.sort_by(|a, c| a[0].1.total_cmp(&c[0].1).then(a[0].0.total_cmp(&c[0].0)));
    for i in 0..b.len().saturating_sub(1) {
        for j in (0..=i).rev() {
            if (b[j + 1][0].1 - b[j][0].1).abs() < 10.0 && b[j + 1][0].0 < b[j][0].0 {
                b.swap(j, j + 1);
            } else {
                break;
            }
        }
    }
    b
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn axis_aligned_rectangle() {
        let pts: Vec<Pt> = (0..=10).flat_map(|x| [(x as f64, 2.0), (x as f64, 6.0)]).collect();
        let (q, side) = mini_box(&pts);
        assert_eq!(side, 4.0);
        assert_eq!(order_clockwise(&q), [(0.0, 2.0), (10.0, 2.0), (10.0, 6.0), (0.0, 6.0)]);
    }

    #[test]
    fn unclip_grows_each_side() {
        let q = [(0.0, 0.0), (10.0, 0.0), (10.0, 4.0), (0.0, 4.0)];
        // d = 40 * 1.6 / 28 = 2.29
        assert_eq!(unclip(&q, 1.6), [(-2.0, -2.0), (12.0, -2.0), (12.0, 6.0), (-2.0, 6.0)]);
    }

    #[test]
    fn score_is_mean_inside_box() {
        let mut pred = vec![0f32; 100];
        for y in 2..=4 { for x in 2..=6 { pred[y * 10 + x] = 1.0; } }
        let q = [(2.0, 2.0), (6.0, 2.0), (6.0, 4.0), (2.0, 4.0)];
        assert!((box_score_fast(&pred, 10, 10, &q) - 1.0).abs() < 1e-6);
    }

    #[test]
    fn sorted_boxes_reads_rows_left_to_right() {
        let b = |x: f64, y: f64| [(x, y), (x + 5.0, y), (x + 5.0, y + 5.0), (x, y + 5.0)];
        let got = sorted_boxes(vec![b(50.0, 3.0), b(0.0, 5.0), b(10.0, 40.0)]);
        assert_eq!(got.iter().map(|q| q[0].0).collect::<Vec<_>>(), vec![0.0, 50.0, 10.0]);
    }
}
