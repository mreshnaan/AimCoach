//! The per-frame loop: kill feed, magazine/shots and death screen, read from sampled frames.
use anyhow::Result;

use super::result::{ClipResult, Death, Kill, Shot};
use super::watch::{FeedWatch, Watch};
use crate::hud::{self, Region};
use crate::image::Bgr;
use crate::ocr::{lines, TextReader};
use crate::readers::{self, DeathReport, FeedEntry, Team};
use crate::util::{round2, round3};
use crate::video::VideoInfo;

const MAX_SHOTS_PER_SAMPLE: i64 = 10; // a bigger magazine drop is a misread or a weapon swap
const REPORT_SETTLE_S: f64 = 0.6; // the death screen slides in; read it once it has been up this long
const REPORT_RETRY_S: f64 = 1.0; // how often to re-read a red-bar panel that was not readable
const MAG_CHANGE: f64 = 0.03;
const LINE_TOLERANCE: f64 = 8.0;

/// The death screen reader. A panel already showing when the clip starts belongs to an earlier death,
/// so it only arms after a frame without the red bar.
struct ReportWatch {
    armed: bool,
    red_since: Option<f64>,
    last_read: f64,
}

impl ReportWatch {
    fn new() -> Self {
        ReportWatch { armed: false, red_since: None, last_read: -REPORT_RETRY_S }
    }

    /// The time the red bar appeared, when the panel should be read now.
    fn due(&mut self, red: bool, t: f64) -> Option<f64> {
        if !red {
            (self.armed, self.red_since) = (true, None);
            return None;
        }
        if !self.armed {
            return None;
        }
        let since = *self.red_since.get_or_insert(t);
        if t - since >= REPORT_SETTLE_S && t - self.last_read >= REPORT_RETRY_S {
            self.last_read = t;
            return Some(since);
        }
        None
    }
}

/// Analyse sampled frames `(frame index, frame)` of a clip. Frame source and text reader are passed in,
/// so this runs the same on a video, on test frames, or with a fake reader.
pub fn analyse_frames<R: TextReader>(
    frames: impl Iterator<Item = Result<(usize, Bgr)>>,
    info: &VideoInfo,
    file: &str,
    player: &str,
    reader: &mut R,
) -> Result<ClipResult> {
    let mut res = ClipResult { file: file.into(), duration: round2(info.frames as f64 / info.fps), ..Default::default() };
    let (mut feed, mut mag, mut report) = (FeedWatch::default(), Watch::new(Region::Mag, MAG_CHANGE), ReportWatch::new());
    let mut last_mag: Option<i64> = None;
    for item in frames {
        let (i, frame) = item?;
        if i >= info.frames {
            break;
        }
        let t = round2(i as f64 / info.fps);
        if let Some(c) = feed.poll(&frame) {
            res.ocr_calls += 1;
            read_feed(&mut res, reader, &c, &hud::crop(&frame, Region::KillfeedTall), t)?;
        }
        if let Some(c) = mag.poll(&frame) {
            res.ocr_calls += 1;
            let m = readers::magazine(&reader.read_one(&c)?);
            read_shot(&mut res, reader, &frame, last_mag, m, t)?;
            last_mag = m.or(last_mag);
        }
        if res.death_report.is_none() {
            let c = hud::crop(&frame, Region::Report);
            if let Some(since) = report.due(hud::has_red_bar(&c), t) {
                res.ocr_calls += 1;
                res.death_report = read_report(reader, &c)?.map(|rep| DeathReport { t: since, ..rep });
            }
        }
    }
    score(&mut res, player);
    Ok(res)
}

fn read_feed<R: TextReader>(res: &mut ClipResult, reader: &mut R, crop: &Bgr, tall: &Bgr, t: f64) -> Result<()> {
    let items = reader.read(crop, false)?;
    let mut entries = vec![];
    for (k, v) in readers::killfeed(&lines(&items, LINE_TOLERANCE)) {
        let Some(killer_team) = hud::team_at(crop, k.x, k.y) else { continue }; // not on a bar: a ping or other text
        entries.push(FeedEntry {
            t: 0.0,
            killer: k.text.clone(),
            victim: v.text.clone(),
            killer_team: Some(killer_team),
            victim_team: hud::team_at(crop, v.x, v.y),
            headshot: hud::headshot(tall, v.x, v.y),
            conf: round3(k.conf.min(v.conf)),
        });
    }
    readers::merge_feed(&mut res.feed, entries, t);
    Ok(())
}

/// A magazine drop of 1-10 rounds is shots fired; then the Shooting Error is read.
fn read_shot<R: TextReader>(res: &mut ClipResult, reader: &mut R, frame: &Bgr, last: Option<i64>, now: Option<i64>, t: f64)
    -> Result<()> {
    let (Some(last), Some(now)) = (last, now) else { return Ok(()) };
    if !(1..=MAX_SHOTS_PER_SAMPLE).contains(&(last - now)) {
        return Ok(());
    }
    res.ocr_calls += 2;
    res.shots.push(Shot {
        t,
        count: last - now,
        firing_err: readers::degrees(&reader.read_one(&hud::crop(frame, Region::FireErr))?),
        movement_err: readers::degrees(&reader.read_one(&hud::crop(frame, Region::MoveErr))?),
    });
    Ok(())
}

fn read_report<R: TextReader>(reader: &mut R, crop: &Bgr) -> Result<Option<DeathReport>> {
    let (w, h) = (crop.w as f64, crop.h as f64);
    let items: Vec<(String, f64, f64)> = reader.read(crop, true)?.into_iter().map(|it| (it.text, it.x / w, it.y / h)).collect();
    Ok(readers::death_report(&items))
}

/// Your kills and deaths, from the finished (de-duplicated) kill feed. When the feed missed your death,
/// the death screen is proof of it.
fn score(res: &mut ClipResult, player: &str) {
    for e in &res.feed {
        if readers::same_name(&e.killer, player) {
            if e.victim_team != Some(Team::Ally) { // an ally on a teal bar is a Sage revive, not a kill
                res.kills.push(Kill { t: e.t, victim: e.victim.clone(), headshot: e.headshot });
            }
        } else if readers::same_name(&e.victim, player) {
            res.deaths.push(Death { t: e.t, killer: Some(e.killer.clone()), headshot: Some(e.headshot) });
        }
    }
    if let (true, Some(rep)) = (res.deaths.is_empty(), &res.death_report) {
        res.deaths.push(Death { t: rep.t, killer: rep.killer.clone(), headshot: None });
    }
}

#[cfg(test)]
mod tests;
