// "Analyse new clips" and "Import video", with a progress bar fed by the Rust analyser's events.
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { AnalysisProgress } from '@/lib/types';

interface Props {
  running: boolean;
  progress: AnalysisProgress | null;
  message: string | null;
  onAnalyse: () => void;
  onImport: () => void;
  onImportVideos: () => void;
}

export function AnalysePanel({ running, progress, message, onAnalyse, onImport, onImportVideos }: Props) {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <Button size="lg" disabled={running} onClick={onAnalyse}>{running ? 'Analysing…' : 'Analyse new clips'}</Button>
        <Button size="lg" variant="outline" disabled={running} onClick={onImportVideos}>Import video…</Button>
        <Button size="lg" variant="outline" disabled={running} onClick={onImport}>Import saved results…</Button>
        {message && <span className="text-sm text-muted-foreground" role="status">{message}</span>}
      </div>
      {running && progress && (
        <div className="grid gap-1.5">
          <Progress value={(100 * progress.done) / Math.max(1, progress.total)} aria-label="Analysis progress" />
          <p className="text-sm text-muted-foreground">
            {progress.done} of {progress.total} clips · {progress.clip}
            {progress.error && <span className="text-red"> · failed: {progress.error}</span>}
          </p>
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        Reads the kill feed, headshots, deaths, ammo and shooting error from each Valorant clip in your clip folder
        (set it in Settings), or from videos you pick with Import video. Import saved results loads earlier results (.json files) from a
        folder, such as a backup. Analysis runs in the background; you can keep
        using the app. Open a clip for its fights, mistakes and drills. Moving and spraying are read from the game's shooting
        error readout, so keep it on screen when you record.
      </p>
    </div>
  );
}
