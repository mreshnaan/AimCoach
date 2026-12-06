//! Valorant HUD regions as fractions of a 16:9 frame (port of hud.py). Fractions keep them valid at 720p,
//! 1080p and 1440p. Measured on Outplayed clips.
mod colour;
mod headshot;

pub use colour::{feed_bars, has_red_bar, team_at};
pub use headshot::headshot;

use crate::image::{in_range, Bgr};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Region {
    /// "killer [gun] victim" rows, top right; long names reach left. Stops above the Client FPS /
    /// Shooting Error box, whose live graphs would otherwise trigger constant re-reads.
    Killfeed,
    /// Same top-left as Killfeed; reaches the full height of a bottom row (for the headshot icon).
    KillfeedTall,
    /// Magazine count (left number of "28 | 37").
    Mag,
    /// Shooting Error: yellow number = firing (spray) error.
    FireErr,
    /// Shooting Error: cyan number = movement error.
    MoveErr,
    /// Death screen: KILLED BY + combat report. Its size changes with the number of enemies fought,
    /// so it is found by its red killer-name bar.
    Report,
    /// Around the crosshair (screen centre).
    Center,
}

impl Region {
    /// (x, y, width, height) as fractions of the frame.
    pub fn rect(self) -> (f64, f64, f64, f64) {
        match self {
            Region::Killfeed => (0.70, 0.075, 0.295, 0.118),
            Region::KillfeedTall => (0.70, 0.075, 0.295, 0.15),
            Region::Mag => (0.662, 0.925, 0.035, 0.05),
            Region::FireErr => (0.979, 0.208, 0.021, 0.019),
            Region::MoveErr => (0.979, 0.226, 0.021, 0.017),
            Region::Report => (0.78, 0.22, 0.215, 0.56),
            Region::Center => (0.40, 0.35, 0.20, 0.30),
        }
    }
}

const MASK_W: usize = 96;
const MASK_H: usize = 32;
const MASK_ON: u8 = 96;

/// The region's pixels, cut with the same arithmetic as hud.py so crops match it exactly.
pub fn crop(frame: &Bgr, r: Region) -> Bgr {
    let (x, y, rw, rh) = r.rect();
    let (w, h) = (frame.w as f64, frame.h as f64);
    frame.crop((x * w) as usize, (y * h) as usize, ((x + rw) * w) as usize, ((y + rh) * h) as usize)
}

/// White HUD text only (bright, unsaturated), shrunk to 96x32: the game world behind is mostly ignored.
pub fn text_mask(img: &Bgr) -> Vec<bool> {
    let m = in_range(&img.to_hsv(), [0, 0, 185], [180, 60, 255]);
    m.resize_area(MASK_W, MASK_H).data.iter().map(|&v| v > MASK_ON).collect()
}

/// True when the HUD text in two crops differs by more than `threshold` of the mask pixels.
pub fn changed(a: &Bgr, b: Option<&Bgr>, threshold: f64) -> bool {
    let Some(b) = b else { return true };
    let (ma, mb) = (text_mask(a), text_mask(b));
    ma.iter().zip(&mb).filter(|(x, y)| x != y).count() as f64 / ma.len() as f64 > threshold
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crops_scale_with_resolution() {
        let c = crop(&Bgr::new(1280, 720), Region::Mag);
        assert_eq!((c.w, c.h), (45, 36));
        let c = crop(&Bgr::new(1920, 1080), Region::Mag);
        assert_eq!((c.w, c.h), (67, 54));
    }

    #[test]
    fn changed_compares_white_text() {
        let black = Bgr::new(96, 32);
        let mut white = black.clone();
        white.data.fill(255);
        assert!(changed(&black, None, 0.02));
        assert!(!changed(&black, Some(&black), 0.02));
        assert!(changed(&black, Some(&white), 0.02));
    }
}
