// The only place the UI talks to Rust: one typed wrapper per Tauri command.
import { invoke } from '@tauri-apps/api/core';

import type {
  AppSettings, AskStart, ChatTurn, ClipSummary, ClipTotals, CoachReport, DrillId, MatchRow, MatchStats, MatchTotals, PlanDay, Progress, RawDrills, RecorderStatus, RiotSyncReport, RiotView, SavedDrill, SavedTest, SettingsView, Streak, VideoReport, WeekDay,
} from '@/lib/types';

export const ANALYSIS_PROGRESS = 'analysis-progress';
export const COACH_REPLY = 'coach-reply';
export const RECORDER_STATUS = 'recorder-status';

export const api = {
  coachReport: () => invoke<CoachReport>('coach_report'),
  matchStats: () => invoke<MatchStats>('match_stats'),
  setMatchStats: (stats: MatchStats) => invoke<void>('set_match_stats', { stats }),

  planDay: (date: string) => invoke<PlanDay>('plan_day', { date }),
  planWeek: (date: string) => invoke<WeekDay[]>('plan_week', { date }),
  planStreak: () => invoke<Streak>('plan_streak'),
  setDone: (date: string, blockId: string, done: boolean) => invoke<void>('set_done', { date, blockId, done }),

  progress: () => invoke<Progress>('progress'),
  /** Resolves to the task's best score before this run (0 = first run). */
  addLog: (task: string, score: number, date?: string) => invoke<number>('add_log', { task, score, date: date ?? null }),
  deleteLog: (id: number) => invoke<boolean>('delete_log', { id }),

  saveTest: (raw: RawDrills) => invoke<SavedTest>('save_test', { raw }),
  saveDrill: (drill: DrillId, raw: RawDrills) => invoke<SavedDrill>('save_drill', { drill, raw }),

  /** The imported weapon pack's weapons.json, or null when none is imported. */
  weaponPack: () => invoke<unknown | null>('weapon_pack'),
  /** A file of the weapon pack (model, texture, sound), as raw bytes. */
  weaponPackFile: (name: string) => invoke<ArrayBuffer>('weapon_pack_file', { name }),

  clips: (limit: number) => invoke<ClipSummary[]>('clips', { limit }),
  clipTotals: () => invoke<ClipTotals>('clip_totals'),
  analyseClips: () => invoke<number>('analyse_clips'),
  importAnalysisDir: (dir?: string) => invoke<number>('import_analysis_dir', { dir: dir ?? null }),
  importVideos: (paths: string[]) => invoke<number>('import_videos', { paths }),
  videoReport: (key: string) => invoke<VideoReport>('video_report', { key }),

  matches: (limit: number) => invoke<MatchRow[]>('matches', { limit }),
  matchTotals: () => invoke<MatchTotals>('match_totals'),
  recorderStatus: () => invoke<RecorderStatus>('recorder_status'),
  retryMatch: (id: number) => invoke<void>('retry_match', { id }),
  deleteMatch: (id: number) => invoke<boolean>('delete_match', { id }),

  riotMatches: (limit: number) => invoke<RiotView>('riot_matches', { limit }),
  riotSync: () => invoke<RiotSyncReport>('riot_sync'),

  settings: () => invoke<SettingsView>('get_settings'),
  setApiKey: (key: string) => invoke<void>('set_api_key', { key }),
  setSettings: (settings: AppSettings) => invoke<void>('set_settings', { settings }),
  askCoach: (turns: ChatTurn[]) => invoke<AskStart>('ask_coach', { turns }),
  stopCoach: () => invoke<void>('stop_coach'),

  importBrowserData: (json: string) => invoke<[number, number]>('import_browser_data', { json }),
};

/** A command's error as text. */
export const errorText = (e: unknown): string =>
  typeof e === 'object' && e !== null && 'message' in e ? String((e as { message: unknown }).message) : String(e);
