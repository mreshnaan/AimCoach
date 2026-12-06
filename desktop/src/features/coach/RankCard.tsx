// Left panel of the Coach screen: rank badge, aim score, points to the next rank, per-skill bars.
import { Panel } from '@/components/Panel';
import { RankEmblem } from '@/components/RankEmblem';
import { SkillBars } from '@/components/SkillBars';
import type { CoachReport } from '@/lib/types';

export function RankCard({ report }: { report: CoachReport }) {
  const { test, overall, rank, nextRank, ranks } = report;
  return (
    <Panel>
      <div className="grid grid-cols-[150px_minmax(0,1fr)] items-center gap-4.5">
        {test ? <RankEmblem score={overall} ranks={ranks} className="h-[166px] w-[150px]" /> : <div className="h-[166px]" />}
        <div>
          <div className="text-sm text-muted-foreground">Your aim rank</div>
          <div className="font-heading text-[clamp(34px,4vw,46px)] leading-none" style={{ color: test ? rank.colour : undefined }}>
            {test ? rank.name : 'Not ranked'}
          </div>
          {test && <div className="mt-1 font-heading text-[22px]">Aim score {overall} / 1000</div>}
          <div className="text-sm text-muted-foreground">
            {!test
              ? 'Take the full assessment to get your rank.'
              : nextRank ? `${nextRank.min - overall} points to ${nextRank.name}` : 'Top tier'}
          </div>
        </div>
      </div>
      {test && <SkillBars skills={test.skills} ranks={ranks} />}
      <p className="mt-2.5 text-sm text-muted-foreground">
        Aim rank measures aim only. Your Valorant rank also depends on game sense, utility and teamwork.
      </p>
    </Panel>
  );
}
