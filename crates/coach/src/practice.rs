//! How the player's practice on one task is going, from the score log: range runs are logged as
//! "Range: <task>" (recoil tasks per gun, "Range: <task> (<gun>)"), Aim Lab runs under the task's own name.
use crate::model::State;
use crate::text::thousands;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Progress {
    pub runs: usize,
    pub first: u32,
    pub last: u32,
    pub best: u32,
}

/// The log name of a range task.
pub fn range_log(task_name: &str) -> String {
    format!("Range: {task_name}")
}

/// Runs logged under `name` (or `name (gun)`), oldest first.
pub fn progress(state: &State, name: &str) -> Option<Progress> {
    let per_gun = format!("{name} (");
    let mut runs: Vec<(&str, u32)> = state.logs.iter()
        .filter(|l| l.task == name || l.task.starts_with(&per_gun))
        .map(|l| (l.d.as_str(), l.score))
        .collect();
    // stable: runs on the same day keep their logged order
    runs.sort_by(|a, b| a.0.cmp(b.0));
    let first = runs.first()?.1;
    Some(Progress { runs: runs.len(), first, last: runs.last()?.1, best: runs.iter().map(|r| r.1).max()? })
}

/// "4 runs: last 1,180, best 1,240, up 18% on your first" (or how to start).
pub fn summary(p: Option<Progress>) -> String {
    let Some(p) = p else { return "No runs yet: play it to set your score.".into() };
    let mut s = format!("{} run{}: last {}, best {}", p.runs, if p.runs == 1 { "" } else { "s" }, thousands(p.last as u64), thousands(p.best as u64));
    if p.runs > 1 && p.first > 0 {
        let change = (p.last as f64 / p.first as f64 - 1.0) * 100.0;
        if change.abs() >= 1.0 {
            s += &format!(", {} {}% on your first", if change > 0.0 { "up" } else { "down" }, change.abs().round());
        }
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::AimlabLog;

    fn log(d: &str, task: &str, score: u32) -> AimlabLog {
        AimlabLog { d: d.into(), task: task.into(), score }
    }

    #[test]
    fn follows_a_task_across_days_and_guns() {
        let state = State {
            logs: vec![
                log("2026-12-02", "Range: Spray Control (Vandal)", 50),
                log("2026-12-01", "Range: Spray Control (Phantom)", 40),
                log("2026-12-03", "Range: Spray Control (Vandal)", 60),
                log("2026-12-03", "Sixshot", 900),
            ],
            ..State::default()
        };
        let p = progress(&state, &range_log("Spray Control")).unwrap();
        assert_eq!(p, Progress { runs: 3, first: 40, last: 60, best: 60 });
        assert_eq!(summary(Some(p)), "3 runs: last 60, best 60, up 50% on your first");
        assert_eq!(summary(progress(&state, "Sixshot")), "1 run: last 900, best 900");
        assert!(progress(&state, "Microshot").is_none());
        assert!(summary(None).starts_with("No runs yet"));
    }
}
