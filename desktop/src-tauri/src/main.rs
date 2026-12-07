//! Aim Coach desktop app: Tauri shell around the coach, the store and the clip analyser.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod app_settings;
mod clip_import;
mod clip_row;
mod commands;
mod error;
mod paths;
mod recorder;
mod riot;
mod sample_cleanup;
mod secrets;
mod state;

use tauri::Manager;

use commands::{ask, clips, coach, matches, plan, progress, range, riot as riot_cmd, settings, train, videos};

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let paths = paths::Paths::resolve(app.handle())?;
            app.manage(state::AppState::open(paths)?);
            recorder::Recorder::start(app.handle())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            coach::coach_report,
            coach::match_stats,
            coach::set_match_stats,
            plan::plan_day,
            plan::plan_week,
            plan::plan_streak,
            plan::set_done,
            progress::progress,
            progress::add_log,
            progress::delete_log,
            train::save_test,
            train::save_drill,
            clips::clips,
            clips::clip_totals,
            clips::analyse_clips,
            clips::import_analysis_dir,
            clips::import_videos,
            videos::video_report,
            settings::get_settings,
            settings::set_settings,
            settings::set_api_key,
            settings::import_browser_data,
            ask::ask_coach,
            ask::stop_coach,
            matches::matches,
            matches::match_totals,
            matches::recorder_status,
            matches::retry_match,
            matches::delete_match,
            riot_cmd::riot_matches,
            riot_cmd::riot_sync,
            range::weapon_pack,
            range::weapon_pack_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Aim Coach");
}
