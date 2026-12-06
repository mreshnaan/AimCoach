import { render, screen, within } from '@testing-library/react';

import { MistakeList } from '@/features/coach/MistakeList';
import type { Fix, Mistake, Skill } from '@/lib/types';

const fix: Fix = { drill: 'Peek drill', aimlab: ['Sixshot'], valorant: 'Custom game: walk each site', cue: 'Head height.' };
const fixes = { flick: fix, precision: fix, tracking: fix, reaction: fix, placement: fix } as Record<Skill, Fix>;
const mistake = (title: string, skill: Skill | null = 'placement'): Mistake => ({ skill, sev: 1, title, saw: 'saw', why: 'why' });

describe('MistakeList', () => {
  it('marks only the first mistake to fix first, with its drills', () => {
    render(<MistakeList mistakes={[mistake('Low crosshair'), mistake('Few headshots')]} fixes={fixes} />);
    const items = screen.getAllByRole('listitem');
    expect(within(items[0]).getByText('Fix first')).toBeInTheDocument();
    expect(within(items[1]).queryByText('Fix first')).not.toBeInTheDocument();
    expect(within(items[0]).getByText('Aim Lab: Sixshot')).toBeInTheDocument();
    expect(within(items[0]).getByText('Valorant: Custom game')).toBeInTheDocument();
  });

  it('shows at most four mistakes', () => {
    render(<MistakeList mistakes={['a', 'b', 'c', 'd', 'e'].map((t) => mistake(t))} fixes={fixes} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
  });

  it('says the test was clean when there is nothing to fix', () => {
    render(<MistakeList mistakes={[]} fixes={fixes} />);
    expect(screen.getByText('Clean test')).toBeInTheDocument();
  });

  it('has no fix for rank-gap notes', () => {
    render(<MistakeList mistakes={[mistake('Your aim is ahead of your rank', null)]} fixes={fixes} />);
    expect(screen.queryByText('Fix first')).not.toBeInTheDocument();
  });
});
