import { useEffect } from 'react';

import { ErrorNote } from '@/components/ErrorNote';
import { Panel } from '@/components/Panel';
import { BlockList } from '@/features/plan/BlockList';
import { SourceTag } from '@/features/plan/SourceTag';
import { StreakGrid } from '@/features/plan/StreakGrid';
import { WeekStrip } from '@/features/plan/WeekStrip';
import { DAY_NAMES, parseDay, today as todayKey, weekday } from '@/lib/dates';
import { SKILL_NAME } from '@/lib/format';
import { useCoach } from '@/stores/useCoach';
import { useNav } from '@/stores/useNav';
import { usePlan } from '@/stores/usePlan';

export function PlanPage() {
  const { date, day, week, streak, error, load, toggle } = usePlan();
  const report = useCoach((s) => s.report);
  const loadCoach = useCoach((s) => s.load);
  const startDrill = useNav((s) => s.startDrill);
  useEffect(() => {
    load();
    loadCoach();
  }, [load, loadCoach]);

  if (!day) return <ErrorNote message={error} />;
  const today = todayKey();
  const { plan, done } = day;
  const mins = plan.blocks.reduce((s, b) => s + b.mins, 0);
  const label = date === today ? 'Today’s session' : DAY_NAMES[weekday(parseDay(date))];
  return (
    <>
      <ErrorNote message={error} />
      <div className="grid items-start gap-5 min-[860px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Panel>
          <h2 className="text-[clamp(26px,3.4vw,38px)]">{label} · {plan.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {mins ? `About ${mins} minutes. ` : ''}{done.length} of {plan.blocks.length} done.
            {report?.test
              ? ` Built from your weakest skills: ${report.weakest.map((k) => SKILL_NAME[k]).join(' and ')}.`
              : ' Take the aim test so the plan follows your own weakest skills. Until then it trains crosshair placement and precision, the most common weaknesses.'}
          </p>
          <WeekStrip week={week} selected={date} today={today} onSelect={(d) => load(d)} />
          <BlockList blocks={plan.blocks} done={done} onToggle={toggle} onStart={startDrill} />
        </Panel>
        <Panel>
          <h3 className="text-xl">Last 28 days</h3>
          {streak && <StreakGrid streak={streak} />}
          <h3 className="mt-6 text-xl">How a session works</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Six training days, one re-test day. The plan follows your two weakest skills.
          </p>
          <ul className="mt-3 grid gap-2.5 text-sm">
            <li className="grid grid-cols-[6.5em_1fr] items-baseline gap-2">
              <span><SourceTag src="ac" /></span>Our drills, scored against your rank.
            </li>
            <li className="grid grid-cols-[6.5em_1fr] items-baseline gap-2">
              <span><SourceTag src="al" /></span>Tasks in Aim Lab (free on Steam). Log your score on Progress.
            </li>
            <li className="grid grid-cols-[6.5em_1fr] items-baseline gap-2">
              <span><SourceTag src="va" /></span>Apply it in the Range or Deathmatch with one cue in mind.
            </li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
