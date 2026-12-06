//! Change detection, so OCR only runs when a HUD region shows something new.
use crate::hud::{self, Region};
use crate::image::Bgr;

type BarSignature = Vec<(usize, usize)>;

/// One HUD region: returns its crop only when the white text in it changed since the last read.
pub struct Watch {
    region: Region,
    threshold: f64,
    last: Option<Bgr>,
}

impl Watch {
    pub fn new(region: Region, threshold: f64) -> Self {
        Watch { region, threshold, last: None }
    }

    pub fn poll(&mut self, frame: &Bgr) -> Option<Bgr> {
        let c = hud::crop(frame, self.region);
        if !hud::changed(&c, self.last.as_ref(), self.threshold) {
            return None;
        }
        self.last = Some(c.clone());
        Some(c)
    }
}

/// Kill feed: read only when its bars change, and only once they have settled (two equal samples), so
/// entries are not read half-way through their slide-in animation.
#[derive(Default)]
pub struct FeedWatch {
    read_sig: Option<BarSignature>,
    prev_sig: Option<BarSignature>,
}

impl FeedWatch {
    pub fn poll(&mut self, frame: &Bgr) -> Option<Bgr> {
        let c = hud::crop(frame, Region::Killfeed);
        Some(c).filter(|c| self.should_read(hud::feed_bars(c)))
    }

    fn should_read(&mut self, sig: BarSignature) -> bool {
        let settled = self.prev_sig.as_ref() == Some(&sig);
        self.prev_sig = Some(sig.clone());
        if settled && !sig.is_empty() && self.read_sig.as_ref() != Some(&sig) {
            self.read_sig = Some(sig);
            return true;
        }
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn feed_is_read_once_per_settled_change() {
        let mut w = FeedWatch::default();
        let bars = vec![(2, 5)];
        assert!(!w.should_read(bars.clone())); // first sight: still sliding in
        assert!(w.should_read(bars.clone())); // settled: read
        assert!(!w.should_read(bars.clone())); // same entries: already read
        assert!(!w.should_read(vec![])); // feed empty
        assert!(!w.should_read(vec![]));
    }

    #[test]
    fn watch_reads_first_frame_then_only_changes() {
        let mut w = Watch::new(Region::Mag, 0.03);
        let frame = Bgr::new(1280, 720);
        assert!(w.poll(&frame).is_some());
        assert!(w.poll(&frame).is_none());
    }
}
