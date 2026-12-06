// Optional exact stats from the Riot Client: sync button and the player's recent matches.
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { pct } from '@/lib/format';
import { kd } from '@/lib/matches';
import { adr, headshotRate, modeName, record } from '@/lib/riot';
import { useRiot } from '@/stores/useRiot';

const num = 'text-right tabular-nums';

export function RiotPanel() {
  const { view, syncing, message, load, sync } = useRiot();
  useEffect(() => {
    load();
  }, [load]);
  const matches = view?.matches ?? [];
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-xl">Riot Client stats</h3>
        {view?.player && <span className="text-sm text-muted-foreground">{view.player} · {record(matches)}</span>}
        <Button className="ml-auto" disabled={syncing} onClick={sync}>{syncing ? 'Syncing…' : 'Sync from Riot Client'}</Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Optional. With the Riot Client open and signed in, this reads your recent matches from your own session (no API key):
        exact ADR, headshot rate, result and rank. Login tokens stay in memory for the sync only.
      </p>
      {message && <p role="status" className="text-sm">{message}</p>}
      {matches.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Played</TableHead>
              <TableHead>Mode</TableHead>
              <TableHead>Map</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Result</TableHead>
              <TableHead className={num}>K / D / A</TableHead>
              <TableHead className={num}>K/D</TableHead>
              <TableHead className={num}>ADR</TableHead>
              <TableHead className={num}>Headshot %</TableHead>
              <TableHead>Rank</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {matches.map((m) => {
              const hs = headshotRate(m);
              return (
                <TableRow key={m.matchId}>
                  <TableCell>{new Date(m.startedMs).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</TableCell>
                  <TableCell>{modeName(m.mode)}</TableCell>
                  <TableCell>{m.map}</TableCell>
                  <TableCell>{m.agent}</TableCell>
                  <TableCell className={m.won ? 'font-semibold text-teal' : 'text-red'}>{m.won ? 'Win' : 'Loss'}</TableCell>
                  <TableCell className={num}>{m.kills} / {m.deaths} / {m.assists}</TableCell>
                  <TableCell className={num}>{kd(m.kills, m.deaths) ?? '–'}</TableCell>
                  <TableCell className={num}>{adr(m) ?? '–'}</TableCell>
                  <TableCell className={num}>{hs === null ? '–' : pct(hs)}</TableCell>
                  <TableCell>{m.mode === 'competitive' ? (m.rank ?? 'Unranked') : ''}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
