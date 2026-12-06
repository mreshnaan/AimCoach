//! Analyse many clips in parallel and save one JSON result per clip. Used by the CLI and (Plan 2) the app.
use std::collections::{HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Instant;

use anyhow::Result;

use crate::clip::{self, ClipResult};
use crate::clips;
use crate::ocr::Ocr;
use crate::video::Tools;

#[derive(Clone, Debug)]
pub struct RunOptions {
    pub player: String,
    pub out: PathBuf,
    pub models: PathBuf,
    pub workers: usize,
    pub tools: Tools,
}

#[derive(Debug)]
pub enum RunEvent {
    Done { path: PathBuf, result: Box<ClipResult>, secs: f64 },
    Failed { path: PathBuf, error: String },
}

/// Default workers: half the CPU cores, at most 4 (each loads its own OCR models, ~100 MB).
pub fn default_workers() -> usize {
    (cpus() / 2).clamp(1, 4)
}

fn cpus() -> usize {
    std::thread::available_parallelism().map_or(2, |n| n.get())
}

/// Clips without a result in `out` yet (matched by clip key, so moved or renamed clips count as done).
pub fn pending(found: Vec<PathBuf>, out: &Path, force: bool) -> Vec<PathBuf> {
    if force {
        return found;
    }
    let done: HashSet<String> = std::fs::read_dir(out)
        .map(|rd| rd.flatten().map(|e| clips::clip_key(&e.path())).collect())
        .unwrap_or_default();
    found.into_iter().filter(|c| !done.contains(&clips::clip_key(c))).collect()
}

/// Write `<out>/<clip file stem>.json`, stamped with the clip's recording time.
pub fn save(out: &Path, path: &Path, result: &mut ClipResult) -> Result<()> {
    result.recorded_at = Some(clips::recorded_at(path).format("%Y-%m-%dT%H:%M:%S").to_string());
    let stem = path.file_stem().unwrap_or_default().to_string_lossy();
    std::fs::write(out.join(format!("{stem}.json")), serde_json::to_string_pretty(result)?)?;
    Ok(())
}

/// Analyse `clips` on `opts.workers` threads; `on_event` is called on the caller's thread as each finishes.
pub fn analyse_all(clips: Vec<PathBuf>, opts: &RunOptions, mut on_event: impl FnMut(RunEvent)) -> Result<()> {
    std::fs::create_dir_all(&opts.out)?;
    let workers = opts.workers.clamp(1, clips.len().max(1));
    let threads = (cpus() / workers).max(1);
    let queue = Arc::new(Mutex::new(VecDeque::from(clips)));
    let (tx, rx) = mpsc::channel();
    let handles: Vec<_> = (0..workers)
        .map(|_| {
            let (queue, tx, opts) = (queue.clone(), tx.clone(), opts.clone());
            std::thread::spawn(move || worker(&queue, &tx, &opts, threads))
        })
        .collect();
    drop(tx);
    rx.iter().for_each(&mut on_event);
    for h in handles {
        let _ = h.join();
    }
    Ok(())
}

/// Analysis yields to the game and the UI: worker threads run below normal priority.
fn lower_thread_priority() {
    #[cfg(windows)]
    // SAFETY: plain Win32 call on the calling thread's own pseudo-handle.
    unsafe {
        use windows_sys::Win32::System::Threading::{GetCurrentThread, SetThreadPriority, THREAD_PRIORITY_BELOW_NORMAL};
        SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL);
    }
}

fn worker(queue: &Mutex<VecDeque<PathBuf>>, tx: &mpsc::Sender<RunEvent>, opts: &RunOptions, threads: usize) {
    lower_thread_priority();
    let mut ocr = match Ocr::new(&opts.models, threads) {
        Ok(o) => o,
        Err(e) => {
            // without a model this worker can do nothing: hand every remaining clip back as failed
            while let Some(path) = queue.lock().unwrap().pop_front() {
                let _ = tx.send(RunEvent::Failed { path, error: format!("OCR failed to load: {e:#}") });
            }
            return;
        }
    };
    while let Some(path) = { let next = queue.lock().unwrap().pop_front(); next } {
        let start = Instant::now();
        let event = match clip::analyse(&path, &opts.player, &mut ocr, &opts.tools)
            .and_then(|mut r| save(&opts.out, &path, &mut r).map(|_| r))
        {
            Ok(result) => RunEvent::Done { path, result: Box::new(result), secs: start.elapsed().as_secs_f64() },
            Err(e) => RunEvent::Failed { path, error: format!("{e:#}") },
        };
        if tx.send(event).is_err() {
            return;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pending_skips_clips_done_under_another_name() {
        let out = std::env::temp_dir().join(format!("aimcoach-pending-{}", std::process::id()));
        std::fs::create_dir_all(&out).unwrap();
        std::fs::write(out.join("Valorant_12-07-2026_1-2-3-0.json"), "{}").unwrap();
        let found = vec![PathBuf::from("Recently Deleted/abc_Valorant_12-07-2026_1-2-3-0.mp4"), PathBuf::from("x/Valorant_1-1-2026_1-1-1-0.mp4")];
        assert_eq!(pending(found.clone(), &out, false), vec![found[1].clone()]);
        assert_eq!(pending(found.clone(), &out, true).len(), 2);
        std::fs::remove_dir_all(&out).unwrap();
    }
}
