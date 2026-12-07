// Right panel of the Coach screen: the headline finding, the report and where to go next. Works from whatever the
// coach has: the aim test, match stats (Riot sync or typed in) and the analysed videos.
import { Panel } from '@/components/Panel';
import { Button } from '@/components/ui/button';
import { MistakeList } from '@/features/coach/MistakeList';
import { parseDay } from '@/lib/dates';
import { SKILL_NAME } from '@/lib/format';
import type { CoachReport } from '@/lib/types';
import { useNav } from '@/stores/useNav';

export function CoachSession({ report, usesMatchStats }: { report: CoachReport; usesMatchStats: boolean }) {
  const { go, startDrill } = useNav();
  const { test, mistakes, weakest, fixes, videoFights } = report;
  const headline = test
    ? mistakes[0]?.skill ? `${SKILL_NAME[weakest[0]]} is holding you back` : 'No big mistakes. Time to sharpen.'
    : mistakes.length ? `Fix first: ${mistakes[0].title.toLowerCase()}` : 'Analyse a video or take the aim test to start';
  const when = test && parseDay(test.d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const sources = [
    test && `your test on ${when}`,
    usesMatchStats && 'your match stats',
    videoFights > 0 && `${videoFights} fight${videoFights === 1 ? '' : 's'} in your videos`,
  ].filter(Boolean);
  const basis = sources.length > 1 ? `${sources.slice(0, -1).join(', ')} and ${sources[sources.length - 1]}` : sources[0];

  return (
    <Panel>
      <h2 className="text-[clamp(26px,3.4vw,38px)] text-balance">{headline}</h2>
      {test || mistakes.length ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Based on {basis}.</p>
          <MistakeList mistakes={mistakes} fixes={fixes} />
          {!test && (
            <p className="mt-3 text-sm text-muted-foreground">
              The aim test is optional: it adds your aim score and a daily plan built around your weakest skill.
            </p>
          )}
        </>
      ) : (
        <p className="mt-3">
          Import or analyse a video on the Clips screen, sync your matches on the Matches screen, or take the 90-second
          aim test. Your coach will then explain your mistakes.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2.5">
        {!test && !mistakes.length && <Button size="lg" onClick={() => go('clips')}>Analyse a video</Button>}
        <Button size="lg" variant={test || !mistakes.length ? 'default' : 'outline'} onClick={() => startDrill('full')}>Take the aim test</Button>
        <Button size="lg" variant="outline" onClick={() => go('plan')}>Today&apos;s training</Button>
        <Button size="lg" variant="outline" onClick={() => go('ask')}>Ask your coach</Button>
      </div>
    </Panel>
  );
}
