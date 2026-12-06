// Right panel of the Coach screen: the headline finding, the report and where to go next.
import { Panel } from '@/components/Panel';
import { Button } from '@/components/ui/button';
import { MistakeList } from '@/features/coach/MistakeList';
import { parseDay } from '@/lib/dates';
import { SKILL_NAME } from '@/lib/format';
import type { CoachReport } from '@/lib/types';
import { useNav } from '@/stores/useNav';

export function CoachSession({ report, usesMatchStats }: { report: CoachReport; usesMatchStats: boolean }) {
  const { go, startDrill } = useNav();
  const { test, mistakes, weakest, fixes } = report;
  const headline = !test
    ? 'Take the aim test to start'
    : mistakes[0]?.skill ? `${SKILL_NAME[weakest[0]]} is holding you back` : 'No big mistakes. Time to sharpen.';
  const when = test && parseDay(test.d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Panel>
      <h2 className="text-[clamp(26px,3.4vw,38px)] text-balance">{headline}</h2>
      {test ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            Based on your test on {when}{usesMatchStats ? ' and your match stats' : ''}.
          </p>
          <MistakeList mistakes={mistakes} fixes={fixes} />
        </>
      ) : (
        <p className="mt-3">
          The full assessment takes about 90 seconds. Your coach will then explain your mistakes and build your plan.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2.5">
        <Button size="lg" onClick={() => startDrill('full')}>Take the aim test</Button>
        <Button size="lg" variant="outline" onClick={() => go('plan')}>Today&apos;s training</Button>
        <Button size="lg" variant="outline" onClick={() => go('ask')}>Ask your coach</Button>
      </div>
    </Panel>
  );
}
