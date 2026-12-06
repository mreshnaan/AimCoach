// Recorded-match helpers for the Matches screen.
import type { MatchRow, MatchStatus, RecorderStatus } from '@/lib/types';

export const STATUS_LABEL: Record<MatchStatus, string> = {
  recording: 'Recording',
  analysing: 'Waiting for analysis',
  done: 'Analysed',
  failed: 'Failed',
};

/** Kills per death; kills alone when there were no deaths; null with no kills or deaths. */
export function kd(kills: number, deaths: number): number | null {
  if (!kills && !deaths) return null;
  return deaths ? Math.round((kills / deaths) * 100) / 100 : kills;
}

/** What the recorder card says right now. */
export function recorderLine(s: RecorderStatus): string {
  if (s.source !== 'recorder') return 'Off: clips come from Outplayed. Turn the recorder on in Settings.';
  if (s.recording) return 'Recording your game. It is analysed after Valorant closes.';
  if (s.analysing !== null) return 'Analysing your last game in the background.';
  if (s.gameRunning) return 'Valorant is running.';
  return 'Waiting for Valorant to start.';
}

/** A failed match can be retried while its video is still there. */
export const canRetry = (m: MatchRow): boolean => m.status === 'failed' && m.video !== null;
