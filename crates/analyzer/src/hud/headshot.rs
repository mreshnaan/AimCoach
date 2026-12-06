//! The kill feed's headshot icon, found by template matching just left of the victim's bar.
use std::sync::LazyLock;

use super::colour::{team_masks, white};
use crate::image::template::match_ccoeff_normed_max;
use crate::image::{Bgr, Gray};

const FEED_WIDTH_720P: f64 = 377.0; // kill feed crop width the template was cut at
const HEADSHOT_MATCH: f32 = 0.6;
const NAME_SPAN: i64 = 40; // look this far either side of the name centre for the victim's bar colour
const BAR_ON: f64 = 0.2;

static HEADSHOT: LazyLock<Gray> =
    LazyLock::new(|| Gray::from_luma_png(include_bytes!("../../templates/headshot.png")).expect("headshot template"));

/// The template at the crop's scale (it was cut from 720p clips).
fn template(feed_width: usize) -> Gray {
    let scale = feed_width as f64 / FEED_WIDTH_720P;
    if (scale - 1.0).abs() < 0.05 {
        return HEADSHOT.clone();
    }
    let size = |v: usize| (v as f64 * scale).round_ties_even() as usize;
    HEADSHOT.resize_linear(size(HEADSHOT.w), size(HEADSHOT.h))
}

/// Per-column share of set pixels.
fn column_fill(mask: &[bool], w: usize, h: usize) -> Vec<f64> {
    (0..w).map(|c| (0..h).filter(|&r| mask[r * w + c]).count() as f64 / h as f64).collect()
}

/// Walk left from the name centre to where the victim's bar colour ends (skipping the white name).
fn bar_edge(victim: &[f64], x: usize, gap: usize) -> usize {
    let mut edge = x;
    while edge > gap {
        let window = &victim[(edge - gap).min(victim.len())..edge.min(victim.len())];
        if window.is_empty() || window.iter().copied().fold(f64::MIN, f64::max) <= BAR_ON {
            break;
        }
        edge -= 1;
    }
    edge
}

/// `img` is the KillfeedTall crop. True when the entry whose victim name is centred at (x, y) shows the
/// headshot icon, which sits just left of where the killer's bar colour meets the victim's.
pub fn headshot(img: &Bgr, x: f64, y: f64) -> bool {
    let tpl = template(img.w);
    let half = tpl.h as f64 / 2.0 + 3.0;
    let band = img.crop(0, (y - half).trunc().max(0.0) as usize, img.w, (y + half).trunc().max(0.0) as usize);
    if band.is_empty() {
        return false;
    }
    let (teal_m, red_m) = team_masks(&band);
    let (teal, red) = (column_fill(&teal_m, band.w, band.h), column_fill(&red_m, band.w, band.h));
    let xi = x as i64;
    let span = (xi - NAME_SPAN).max(0) as usize..((xi + NAME_SPAN).max(0) as usize).min(band.w);
    let sum = |v: &[f64]| v.get(span.clone()).map_or(0.0, |s| s.iter().sum::<f64>());
    let victim = if sum(&red) >= sum(&teal) { red } else { teal };
    let edge = bar_edge(&victim, xi.max(0) as usize, 8.max(tpl.w / 2));
    let window = white(&band.crop(edge.saturating_sub(2 * tpl.w), 0, edge + 4, band.h));
    if window.h < tpl.h || window.w < tpl.w {
        return false;
    }
    match_ccoeff_normed_max(&window, &tpl) >= HEADSHOT_MATCH
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn template_loads_and_scales() {
        assert!(HEADSHOT.w > 0 && HEADSHOT.h > 0);
        assert_eq!(template(377).w, HEADSHOT.w);
        assert!(template(566).w > HEADSHOT.w); // 1080p
    }

    #[test]
    fn edge_stops_where_bar_colour_ends() {
        let victim = [0.0, 0.0, 0.0, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9];
        assert_eq!(bar_edge(&victim, 9, 2), 3); // stops once the window [edge-2, edge) holds no bar pixel
    }

    #[test]
    fn empty_band_is_no_headshot() {
        assert!(!headshot(&Bgr::new(377, 0), 100.0, 10.0));
    }
}
