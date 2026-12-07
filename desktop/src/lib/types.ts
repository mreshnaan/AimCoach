// Mirrors of the Rust types the commands return (crates/coach, desktop/src-tauri/src/commands).

export const SKILLS = ['flick', 'precision', 'tracking', 'reaction', 'placement'] as const;
export type Skill = (typeof SKILLS)[number];
export type Skills = Partial<Record<Skill, number>>;

export interface ClickStats { acc: number; t: number; sd: number; over: number; under: number; hits: number; shots: number }
export interface TrackStats { on: number }
export interface PeekStats { rt: number; head: number; offN: number; offAbs: number; hits: number; peeks: number }
export interface RawDrills { flick?: ClickStats; precision?: ClickStats; tracking?: TrackStats; peek?: PeekStats }

export interface AimTest { d: string; skills: Skills; raw?: RawDrills }
export interface DrillRun { d: string; drill: DrillId; score: number }
export interface AimlabLog { d: string; task: string; score: number }

export type DrillId = 'flick' | 'precision' | 'tracking' | 'peek';

export interface MatchStats {
  rank: string | null;
  hs: number | null;
  adr: number | null;
  kd: number | null;
  dpi: number | null;
  sens: number | null;
}

export interface Mistake { skill: Skill | null; sev: number; title: string; saw: string; why: string }
export interface Rank { min: number; name: string; colour: string }

export interface CoachReport {
  test: AimTest | null;
  overall: number;
  rank: Rank;
  nextRank: Rank | null;
  mistakes: Mistake[];
  weakest: [Skill, Skill];
  ranks: Rank[];
  fixes: Record<Skill, Fix>;
  /** Fights in the analysed videos the mistakes were drawn from (0 = no videos). */
  videoFights: number;
}

/** What fixes a skill: our drill, Aim Lab tasks, Valorant practice, the coach's cue. */
export interface Fix { drill: string; aimlab: string[]; valorant: string; cue: string }

export type BlockSource = 'ac' | 'al' | 'va';
/** `task`: the range task the block opens, when it isn't one of the coach drills. */
export interface Block { id: string; src: BlockSource; name: string; mins: number; note: string; target: string; task?: string }
export interface DayPlan { title: string; focus: string; blocks: Block[] }
export interface PlanDay { date: string; plan: DayPlan; done: string[] }
export interface WeekDay { date: string; focus: string; trained: boolean }
export interface Streak { days: [string, number][]; trainingDays: number; current: number }

export interface TestRow extends AimTest { overall: number }
export interface LogRow extends AimlabLog { id: number }
export interface Progress { tests: TestRow[]; drills: DrillRun[]; logs: LogRow[]; tasks: string[]; ranks: Rank[] }

export interface ClipSummary {
  key: string;
  recordedAt: string;
  duration: number;
  kills: number;
  deaths: number;
  headshots: number;
  shots: number;
  killerAgent: string | null;
}

/** One video's report (coach::video). */
export type FightOutcome = 'won' | 'traded' | 'lost' | 'open';
export interface Fight {
  start: number; end: number; shots: number; kills: number; headshots: number; died: boolean; outcome: FightOutcome;
  moving: number | null; longSpray: boolean; timeToKill: number | null; notes: string[];
}
export interface VideoMistake { id: string; title: string; detail: string; fix: string; drills: string[]; weight: number }
export interface Habits { moving: number | null; movingReadings: number; spraying: number | null; sprayReadings: number }
export interface VideoReport {
  duration: number; kills: number; headshots: number; deaths: number; shots: number; habits: Habits; fights: Fight[]; mistakes: VideoMistake[];
}

export interface AnalysisProgress { done: number; total: number; clip: string; error: string | null; finished: boolean }

export type ClipSource = 'outplayed' | 'recorder';
/** Built-in recorder options (Rust `RecorderSettings`). */
export interface RecorderSettings { dir: string; monitor: number; fps: number; encoder: string; keepVideos: boolean }
export interface AppSettings {
  playerName: string;
  outplayedDir: string;
  ffmpeg: string;
  clipSource: ClipSource;
  recorder: RecorderSettings;
}
export interface SettingsView extends AppSettings { hasApiKey: boolean; clipDir: string; clipDirFound: boolean }

/** Commands reject with `{ message }`. */
export interface AppError { message: string }

/** A saved full assessment, with what the result screen shows. */
export interface SavedTest { skills: Skills; overall: number; rank: Rank; previous: number | null; ranks: Rank[] }
/** A saved single drill run. `bestBefore` 0 = first run. */
export interface SavedDrill { score: number; rank: Rank; bestBefore: number }

/** Totals over every analysed clip (computed in SQLite). */
export interface ClipTotals { clips: number; kills: number; headshots: number; deaths: number; shots: number }

/** One message of the Ask coach chat (Rust `ChatTurn`). */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** `advice` is set when no API key is saved: the written answer, no reply events follow. */
export interface AskStart {
  id: number;
  advice: string | null;
}

/** A piece of a streamed coach reply; `done` marks the end, with `error` when it failed. */
export interface CoachReply {
  id: number;
  text: string;
  done: boolean;
  error: string | null;
}

export type MatchStatus = 'recording' | 'analysing' | 'done' | 'failed';
/** A recorded match, kept long-term; `video` is null once analysed and deleted. */
export interface MatchRow {
  id: number;
  startedAt: string;
  endedAt: string | null;
  duration: number;
  status: MatchStatus;
  video: string | null;
  kills: number;
  deaths: number;
  headshots: number;
  shots: number;
  error: string | null;
}
export interface MatchTotals { matches: number; kills: number; deaths: number; headshots: number; shots: number; seconds: number }
/** What the recorder is doing. `recording` = [match id, started at]. */
export interface RecorderStatus {
  source: ClipSource;
  gameRunning: boolean;
  recording: [number, string] | null;
  analysing: number | null;
  error: string | null;
}

/** One of the player's matches from the local Riot Client; `rank` = tier after it ("Bronze 1"). */
export interface RiotMatch {
  matchId: string;
  startedMs: number;
  mode: string;
  map: string;
  agent: string;
  won: boolean;
  kills: number;
  deaths: number;
  assists: number;
  rounds: number;
  damage: number;
  headshots: number;
  bodyshots: number;
  legshots: number;
  tier: number;
  rank: string | null;
}
export interface RiotView { player: string | null; matches: RiotMatch[] }
export interface RiotSyncReport { player: string; region: string; checked: number; added: number; rank: string | null }
