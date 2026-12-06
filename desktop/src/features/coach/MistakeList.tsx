// The coach's report: the most important mistakes first, or a clean-test note.
import { MistakeCard } from '@/features/coach/MistakeCard';
import type { Fix, Mistake, Skill } from '@/lib/types';

const MAX_MISTAKES = 4;

const CLEAN = {
  title: 'Clean test',
  saw: 'Nothing stood out as a clear weakness.',
  why: 'Keep the routine and push your weakest skill toward the next rank.',
};

interface Props {
  mistakes: Mistake[];
  fixes: Record<Skill, Fix>;
}

export function MistakeList({ mistakes, fixes }: Props) {
  return (
    <ul className="mt-2">
      {mistakes.length === 0 && <MistakeCard mistake={CLEAN} />}
      {mistakes.slice(0, MAX_MISTAKES).map((m, i) => (
        <MistakeCard key={m.title} mistake={m} fix={m.skill ? fixes[m.skill] : undefined} first={i === 0} />
      ))}
    </ul>
  );
}
