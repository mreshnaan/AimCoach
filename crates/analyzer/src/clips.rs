//! Find Valorant clips: Outplayed folders, a single folder, or files. Other games are skipped.
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

use chrono::{DateTime, Local, NaiveDate, NaiveDateTime};
use regex::Regex;

use crate::config::expand_vars;

const VIDEO_EXT: [&str; 3] = ["mp4", "mkv", "mov"];
// Outplayed names clips like <id>_Valorant_12-05-2026_22-39-8-300.mp4
static OUTPLAYED_NAME: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)_Valorant_(\d{1,2})-(\d{1,2})-(\d{4})_(\d{1,2})-(\d{1,2})-(\d{1,2})").unwrap());
static CLIP_KEY: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)Valorant_\d{1,2}-\d{1,2}-\d{4}_[\d-]+$").unwrap());

fn stem(p: &Path) -> String {
    p.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()
}

/// A clip's identity. Outplayed adds id prefixes when it moves a clip to Recently Deleted
/// (abc_def_Valorant_12-07-2026_1-51-23-900.mp4), so the key is the Valorant_<time> part of the name.
pub fn clip_key(p: &Path) -> String {
    let s = stem(p);
    CLIP_KEY.find(&s).map(|m| m.as_str().to_string()).unwrap_or(s)
}

pub fn is_valorant(p: &Path) -> bool {
    let name = p.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
    let parent = p.parent().map(|d| d.to_string_lossy().to_lowercase()).unwrap_or_default();
    name.contains("valorant") || parent.contains("valorant")
}

/// Clip start time from an Outplayed file name, else the file's modified time.
pub fn recorded_at(p: &Path) -> NaiveDateTime {
    let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    if let Some(c) = OUTPLAYED_NAME.captures(&name) {
        let n = |i: usize| c[i].parse::<u32>().unwrap_or(0);
        if let Some(d) = NaiveDate::from_ymd_opt(n(3) as i32, n(1), n(2)).and_then(|d| d.and_hms_opt(n(4), n(5), n(6))) {
            return d;
        }
    }
    let mtime = std::fs::metadata(p).and_then(|m| m.modified()).map(DateTime::<Local>::from);
    mtime.map(|t| t.naive_local()).unwrap_or_default()
}

fn walk(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        if p.is_dir() {
            walk(&p, out);
        } else if p.extension().is_some_and(|x| VIDEO_EXT.contains(&x.to_string_lossy().to_lowercase().as_str())) {
            out.push(p);
        }
    }
}

/// Files and folders -> Valorant clips, oldest first, one file per clip key (a live copy is preferred
/// over one in Recently Deleted). Returns (clips, other-game files skipped).
pub fn find(paths: &[PathBuf]) -> (Vec<PathBuf>, usize) {
    let mut files = vec![];
    for p in paths {
        let p = PathBuf::from(expand_vars(&p.to_string_lossy()));
        if p.is_file() { files.push(p) } else { walk(&p, &mut files) }
    }
    let (val, other): (Vec<PathBuf>, Vec<PathBuf>) = files.into_iter().partition(|f| is_valorant(f));
    let mut val = val;
    val.sort();
    val.dedup();
    val.sort_by_key(|f| f.to_string_lossy().to_lowercase().contains("recently deleted"));
    let mut seen = std::collections::HashSet::new();
    let mut clips: Vec<PathBuf> = val.into_iter().filter(|f| seen.insert(clip_key(f))).collect();
    clips.sort_by_key(|f| recorded_at(f));
    (clips, other.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clip_key_ignores_outplayed_id_prefixes() {
        let live = Path::new("Valorant/Valorant_12-07-2026_0-41-39-271/Valorant_12-07-2026_1-51-23-900.mp4");
        let deleted = Path::new("Recently Deleted/052b19d6_d8476572_91b71228_Valorant_12-07-2026_1-51-23-900.mp4");
        assert_eq!(clip_key(live), "Valorant_12-07-2026_1-51-23-900");
        assert_eq!(clip_key(deleted), "Valorant_12-07-2026_1-51-23-900");
        assert_eq!(clip_key(Path::new("data/samples/my_clip.mp4")), "my_clip");
    }

    #[test]
    fn recorded_at_reads_the_name() {
        let t = recorded_at(Path::new("abc_Valorant_12-05-2026_22-39-8-300.mp4"));
        assert_eq!(t.format("%Y-%m-%dT%H:%M:%S").to_string(), "2026-12-05T22:39:08");
    }

    #[test]
    fn find_keeps_one_copy_per_clip_and_skips_other_games() {
        let dir = std::env::temp_dir().join(format!("aimcoach-find-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("Valorant")).unwrap();
        std::fs::create_dir_all(dir.join("Recently Deleted")).unwrap();
        std::fs::write(dir.join("Valorant/Valorant_12-07-2026_1-2-3-0.mp4"), b"").unwrap();
        std::fs::write(dir.join("Recently Deleted/abc_Valorant_12-07-2026_1-2-3-0.mp4"), b"").unwrap();
        std::fs::write(dir.join("Recently Deleted/abc_Deadlock_12-07-2026_1-2-3-0.mp4"), b"").unwrap();
        let (found, skipped) = find(std::slice::from_ref(&dir));
        assert_eq!(found.len(), 1);
        assert!(!found[0].to_string_lossy().contains("Recently Deleted"));
        assert_eq!(skipped, 1);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
