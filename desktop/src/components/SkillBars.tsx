// One bar per skill, coloured by the rank that skill's score reaches.
import { SKILL_NAME } from '@/lib/format';
import { rankOf } from '@/lib/ranks';
import { SKILLS, type Rank, type Skills } from '@/lib/types';

export function SkillBars({ skills, ranks }: { skills: Skills; ranks: Rank[] }) {
  return (
    <ul className="mt-5 grid gap-3">
      {SKILLS.map((k) => {
        const v = skills[k] ?? 0;
        const { name, colour } = rankOf(v, ranks);
        return (
          <li key={k} className="grid grid-cols-[9.5em_minmax(0,1fr)_7.5em] items-center gap-2.5 text-[15px]">
            <span>{SKILL_NAME[k]}</span>
            <div className="relative h-3 overflow-hidden rounded-md bg-foreground/10" role="meter"
              aria-label={SKILL_NAME[k]} aria-valuemin={0} aria-valuemax={1000} aria-valuenow={v}>
              <i className="absolute inset-y-0 left-0 rounded-md" style={{ width: `${v / 10}%`, background: colour }} />
            </div>
            <b className="text-right text-sm font-semibold whitespace-nowrap" style={{ color: colour }}>
              {name} · {v}
            </b>
          </li>
        );
      })}
    </ul>
  );
}
