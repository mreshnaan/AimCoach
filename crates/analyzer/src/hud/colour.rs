//! Colour tests on HUD crops: kill feed bars, the death screen's red bar, team colours.
use crate::image::{in_range, Bgr, Gray};
use crate::readers::Team;

const BAR_FILL: f64 = 0.25; // a kill feed row counts as a bar when this much of it is saturated
const BAR_MIN_ROWS: usize = 6; // thinner runs are lines, not bars
const BAR_UNIT: usize = 4; // bar positions are quantised so small jitter does not look like a change
const RED_ROW_FILL: f64 = 0.6;
const RED_MIN_ROWS: f64 = 0.02;
const TEAM_HALF_W: i64 = 30;
const TEAM_HALF_H: i64 = 6;
const TEAM_MIN_FILL: f64 = 0.15;

/// Fraction of set pixels in each row of a mask.
fn row_fill(mask: &Gray) -> Vec<f64> {
    mask.data.chunks_exact(mask.w.max(1)).take(mask.h)
        .map(|row| row.iter().filter(|&&v| v > 0).count() as f64 / mask.w.max(1) as f64)
        .collect()
}

/// Runs of `true` at least `min_len` long, as (start, length).
fn runs(rows: &[bool], min_len: usize) -> Vec<(usize, usize)> {
    let (mut out, mut start) = (vec![], None);
    for (y, on) in rows.iter().copied().chain([false]).enumerate() {
        match (on, start) {
            (true, None) => start = Some(y),
            (false, Some(s)) => {
                if y - s >= min_len {
                    out.push((s, y - s));
                }
                start = None;
            }
            _ => {}
        }
    }
    out
}

/// Kill feed entries sit on solid green/red bars. Returns the bars' (top, height) rows, quantised: a cheap
/// signature that only changes when an entry appears, moves or disappears.
pub fn feed_bars(img: &Bgr) -> Vec<(usize, usize)> {
    let sat = in_range(&img.to_hsv(), [0, 110, 90], [180, 255, 255]);
    let rows: Vec<bool> = row_fill(&sat).into_iter().map(|f| f > BAR_FILL).collect();
    runs(&rows, BAR_MIN_ROWS).into_iter().map(|(s, n)| (s / BAR_UNIT, n / BAR_UNIT)).collect()
}

/// The death screen's killer name sits on a solid red bar spanning the panel.
pub fn has_red_bar(img: &Bgr) -> bool {
    if img.is_empty() {
        return false;
    }
    let hsv = img.to_hsv();
    let (low, high) = (in_range(&hsv, [0, 120, 120], [8, 255, 255]), in_range(&hsv, [172, 120, 120], [180, 255, 255]));
    let red = Gray { w: low.w, h: low.h, data: low.data.iter().zip(&high.data).map(|(a, b)| a | b).collect() };
    let full = row_fill(&red).iter().filter(|&&f| f > RED_ROW_FILL).count();
    full as f64 / red.h as f64 >= RED_MIN_ROWS
}

/// (ally, enemy) pixel masks of kill feed bar colours. Ally bars are teal and paler than the red enemy
/// bars (your own row and each bar's light end reach saturation ~45), so saturation is kept low.
pub(crate) fn team_masks(img: &Bgr) -> (Vec<bool>, Vec<bool>) {
    img.to_hsv().data.as_chunks::<3>().0.iter()
        .map(|p| {
            let bar = p[1] > 40 && p[2] > 90;
            (bar && (70..=95).contains(&p[0]), bar && (p[0] <= 10 || p[0] >= 170))
        })
        .unzip()
}

/// Bar colour around the word centred at (x, y), in crop pixels: Ally (teal), Enemy (red), or None when
/// the word is not on a bar (a map ping or other text over the feed).
pub fn team_at(img: &Bgr, x: f64, y: f64) -> Option<Team> {
    let (x, y) = (x as i64, y as i64);
    let at = |v: i64| v.max(0) as usize;
    let patch = img.crop(at(x - TEAM_HALF_W), at(y - TEAM_HALF_H), at(x + TEAM_HALF_W), at(y + TEAM_HALF_H));
    if patch.is_empty() {
        return None;
    }
    let (ally, enemy) = team_masks(&patch);
    let count = |m: &[bool]| m.iter().filter(|&&v| v).count();
    let (a, e) = (count(&ally), count(&enemy));
    if (a.max(e) as f64) < (patch.w * patch.h) as f64 * TEAM_MIN_FILL {
        return None;
    }
    Some(if a > e { Team::Ally } else { Team::Enemy })
}

/// White HUD text (icons included), as a 0/255 mask.
pub(crate) fn white(img: &Bgr) -> Gray {
    in_range(&img.to_hsv(), [0, 0, 185], [180, 70, 255])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn solid(w: usize, h: usize, bgr: [u8; 3]) -> Bgr {
        Bgr { w, h, data: bgr.iter().copied().cycle().take(w * h * 3).collect() }
    }

    #[test]
    fn runs_skip_thin_lines() {
        let rows = [false, true, true, false, true, true, true, true, true, true, false];
        assert_eq!(runs(&rows, 6), vec![(4, 6)]);
    }

    #[test]
    fn red_bar_and_team_colours() {
        let red = solid(40, 20, [30, 30, 220]);
        assert!(has_red_bar(&red));
        assert!(!has_red_bar(&solid(40, 20, [40, 40, 40])));
        assert_eq!(team_at(&red, 20.0, 10.0), Some(Team::Enemy));
        assert_eq!(team_at(&solid(40, 20, [200, 190, 40]), 20.0, 10.0), Some(Team::Ally));
        assert_eq!(team_at(&solid(40, 20, [20, 20, 20]), 20.0, 10.0), None);
    }
}
