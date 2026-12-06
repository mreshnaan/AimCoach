// Says whether the live coach (Claude) or written advice will answer, and what the coach can see.
import { Button } from '@/components/ui/button';

export function CoachStatus({ live, onSettings }: { live: boolean | null; onSettings: () => void }) {
  return (
    <div className="grid gap-3 text-sm">
      {live === false && (
        <div className="rounded-lg border border-dashed p-3">
          <p>No Claude API key is saved, so you get written advice from your report.</p>
          <Button className="mt-2" size="sm" variant="outline" onClick={onSettings}>Add a key in Settings</Button>
        </div>
      )}
      {live && <p>Live coach: Claude answers with your own numbers.</p>}
      <p className="text-muted-foreground">
        The coach sees your aim tests, mistakes, today&apos;s plan, streak, Aim Lab bests, match stats and clip totals.
        It never sees your Riot name or your clips themselves.
      </p>
    </div>
  );
}
