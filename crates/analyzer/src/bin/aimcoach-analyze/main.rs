//! aimcoach-analyze: analyse Valorant clips and check the results.
//!
//!   aimcoach-analyze analyze                       every Valorant clip in the Outplayed folder
//!   aimcoach-analyze analyze data\samples --out data\analysis-rs --force
//!   aimcoach-analyze audit
//!   aimcoach-analyze parity --reference data\reference --candidate data\analysis-rs
mod print;

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::Instant;

use analyzer::clip::ClipResult;
use analyzer::config::{find_root, Config};
use analyzer::ocr::default_models_dir;
use analyzer::runner::{self, RunEvent, RunOptions};
use analyzer::{audit, clips};
use anyhow::{bail, Result};
use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(about = "Aim Coach clip analyser")]
struct Cli {
    #[command(subcommand)]
    cmd: Cmd,
}

#[derive(Subcommand)]
enum Cmd {
    /// Analyse clips and save one JSON result per clip
    Analyze {
        /// clip files or folders (default: outplayed_dir from config.json)
        paths: Vec<PathBuf>,
        /// your Riot name, without #tag (default: player_name from config.json)
        #[arg(long)]
        player: Option<String>,
        /// analyse at most N clips
        #[arg(long)]
        limit: Option<usize>,
        /// re-analyse clips that already have results
        #[arg(long)]
        force: bool,
        /// clips analysed in parallel (default: half the CPU cores, at most 4)
        #[arg(long)]
        workers: Option<usize>,
        /// output folder (default: data/analysis)
        #[arg(long)]
        out: Option<PathBuf>,
        /// OCR model folder
        #[arg(long)]
        models: Option<PathBuf>,
    },
    /// Check saved results for signs of misreads
    Audit {
        #[arg(long)]
        player: Option<String>,
        /// flagged clips to list per problem type
        #[arg(long, default_value_t = 15)]
        show: usize,
        /// results folder (default: data/analysis)
        #[arg(long)]
        dir: Option<PathBuf>,
    },
    /// Compare Rust results with the Python reference, clip by clip
    Parity {
        #[arg(long)]
        reference: PathBuf,
        #[arg(long)]
        candidate: PathBuf,
    },
}

fn low_priority() {
    #[cfg(windows)]
    // SAFETY: plain Win32 calls on this process's own handle.
    unsafe {
        use windows_sys::Win32::System::Threading::{GetCurrentProcess, SetPriorityClass, BELOW_NORMAL_PRIORITY_CLASS};
        SetPriorityClass(GetCurrentProcess(), BELOW_NORMAL_PRIORITY_CLASS);
    }
}

/// Every result in a folder, keyed by file stem.
fn load_dir(dir: &Path) -> Result<BTreeMap<String, ClipResult>> {
    let mut out = BTreeMap::new();
    for p in std::fs::read_dir(dir)?.flatten().map(|e| e.path()) {
        if p.extension().is_some_and(|x| x == "json") {
            let r: ClipResult = serde_json::from_str(&std::fs::read_to_string(&p)?)?;
            out.insert(p.file_stem().unwrap_or_default().to_string_lossy().into_owned(), r);
        }
    }
    Ok(out)
}

fn analyze(cfg: &Config, paths: Vec<PathBuf>, limit: Option<usize>, force: bool, opts: RunOptions) -> Result<()> {
    let paths = if paths.is_empty() { vec![PathBuf::from(&cfg.outplayed_dir)] } else { paths };
    let (found, skipped) = clips::find(&paths);
    println!("Found {} Valorant clips, {skipped} from other games skipped.", found.len());
    let mut todo = runner::pending(found, &opts.out, force);
    todo.truncate(limit.unwrap_or(usize::MAX));
    if todo.is_empty() {
        return Ok(());
    }
    low_priority();
    let (total, start) = (todo.len(), Instant::now());
    let mut n = 0;
    runner::analyse_all(todo, &opts, |event| {
        n += 1;
        let line = match event {
            RunEvent::Done { path, result, secs } => print::summary(&path, &result, secs),
            RunEvent::Failed { path, error } => format!("{}: failed ({error})", print::short_name(&path)),
        };
        println!("[{n}/{total}] {line}");
    })?;
    println!("Done: {total} clips in {:.0}s with {} workers.", start.elapsed().as_secs_f64(), opts.workers);
    Ok(())
}

fn main() -> Result<()> {
    let cli = Cli::parse();
    let root = find_root(&std::env::current_dir()?)?;
    let cfg = Config::load(&root)?;
    let player = |p: Option<String>| match p.or_else(|| cfg.player_name.clone()) {
        Some(p) => Ok(p),
        None => bail!("Set player_name in config.json or pass --player"),
    };
    let results_dir = root.join("data").join("analysis");
    match cli.cmd {
        Cmd::Analyze { paths, player: p, limit, force, workers, out, models } => {
            let opts = RunOptions {
                player: player(p)?,
                out: out.unwrap_or(results_dir),
                models: models.unwrap_or_else(default_models_dir),
                workers: workers.unwrap_or_else(runner::default_workers),
                tools: cfg.tools(),
            };
            analyze(&cfg, paths, limit, force, opts)
        }
        Cmd::Audit { player: p, show, dir } => {
            let (totals, flags) = audit::audit(&load_dir(&dir.unwrap_or(results_dir))?, &player(p)?);
            print::audit(&totals, flags, show);
            Ok(())
        }
        Cmd::Parity { reference, candidate } => {
            print::parity(&load_dir(&reference)?, &load_dir(&candidate)?);
            Ok(())
        }
    }
}
