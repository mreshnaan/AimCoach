//! Console output of the CLI: progress lines, the audit report and the parity report.
use std::collections::BTreeMap;
use std::path::Path;

use analyzer::audit::{Flag, Totals};
use analyzer::clip::ClipResult;
use analyzer::{clips, parity};

const NAME_WIDTH: usize = 40;

pub fn short_name(path: &Path) -> String {
    path.file_name().unwrap_or_default().to_string_lossy().chars().take(NAME_WIDTH).collect()
}

/// One progress line, like the Python analyser printed.
pub fn summary(path: &Path, r: &ClipResult, secs: f64) -> String {
    let report = r.death_report.as_ref()
        .map(|d| format!("  report: {}", d.killer_agent.as_deref().unwrap_or("None")))
        .unwrap_or_default();
    format!("{:<NAME_WIDTH$}  {:5.1}s  kills {} deaths {} shots {}{report}  ({secs:.1}s, {} OCR)",
            short_name(path), r.duration, r.kills.len(), r.deaths.len(), r.shots_fired(), r.ocr_calls)
}

pub fn audit(t: &Totals, flags: Vec<Flag>, show: usize) {
    let g = |k: &str| t.get(k).copied().unwrap_or(0);
    println!("{} clips: {} kills ({} headshots), {} deaths ({} death screens), {} revives, {} shots",
             g("clips"), g("kills"), g("headshot_kills"), g("deaths"), g("death_reports"), g("revives"), g("shots"));
    if g("shot_reads") > 0 {
        println!("firing error unreadable on {}/{} shot reads ({:.0}%)", g("fire_err_missing"), g("shot_reads"),
                 100.0 * g("fire_err_missing") as f64 / g("shot_reads") as f64);
    }
    let mut by_kind: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for (clip, problem, detail) in flags {
        // clip key: unique per clip and readable, with or without Outplayed id prefixes
        let key = clips::clip_key(Path::new(&clip));
        by_kind.entry(problem).or_default().push(format!("{key}  {detail}"));
    }
    let mut kinds: Vec<_> = by_kind.into_iter().collect();
    kinds.sort_by_key(|(_, items)| std::cmp::Reverse(items.len()));
    for (kind, items) in kinds {
        println!("\n{} x {kind}", items.len());
        items.iter().take(show).for_each(|line| println!("    {line}"));
    }
}

pub fn parity(reference: &BTreeMap<String, ClipResult>, candidate: &BTreeMap<String, ClipResult>) {
    let mut same = 0;
    let mut sums = [[0i64; 2]; 3]; // kills, deaths, shots: [python, rust]
    for (name, r) in reference {
        let Some(c) = candidate.get(name) else {
            println!("{name}: no Rust result");
            continue;
        };
        let diffs = parity::compare(r, c);
        if diffs.is_empty() {
            same += 1;
        } else {
            println!("{}: {}", clips::clip_key(Path::new(name)), diffs.join("; "));
        }
        let pairs = [(r.kills.len() as i64, c.kills.len() as i64), (r.deaths.len() as i64, c.deaths.len() as i64),
                     (r.shots_fired(), c.shots_fired())];
        for (sum, (a, b)) in sums.iter_mut().zip(pairs) {
            sum[0] += a;
            sum[1] += b;
        }
    }
    println!("\n{same}/{} clips identical. Python vs Rust: kills {} vs {}, deaths {} vs {}, shots {} vs {}",
             reference.len(), sums[0][0], sums[0][1], sums[1][0], sums[1][1], sums[2][0], sums[2][1]);
}
