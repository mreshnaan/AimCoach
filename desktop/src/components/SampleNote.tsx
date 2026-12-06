// Shown while the app holds the made-up sample player instead of the user's own data.
import { Button } from '@/components/ui/button';
import { useNav } from '@/stores/useNav';

export function SampleNote() {
  const startDrill = useNav((s) => s.startDrill);
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal/40 bg-teal/15 px-3.5 py-2.5 text-sm">
      <p>
        <b>Sample player, not you.</b> These scores and match stats are made up to show how the coach works. Take the
        aim test to get your own aim rank; the sample is then deleted. Match stats you enter below are kept.
      </p>
      <Button size="sm" onClick={() => startDrill('full')}>Take the aim test</Button>
    </div>
  );
}
