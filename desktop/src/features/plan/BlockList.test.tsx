import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { BlockList } from '@/features/plan/BlockList';
import type { Block } from '@/lib/types';

const blocks: Block[] = [
  { id: 'w1', src: 'al', name: 'Gridshot', mins: 2, note: 'One run.', target: 'Target 78,540' },
  { id: 'w2', src: 'ac', name: 'Flick drill', mins: 1, note: 'Wake up.', target: '' },
  { id: 'r1', src: 'ac', name: 'Full assessment', mins: 2, note: 'Re-test.', target: '' },
];

describe('BlockList', () => {
  it('reports ticks and unticks', async () => {
    const onToggle = vi.fn();
    render(<BlockList blocks={blocks} done={['w2']} onToggle={onToggle} onStart={vi.fn()} />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Done: Gridshot' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Done: Flick drill' }));
    expect(onToggle.mock.calls).toEqual([['w1', true], ['w2', false]]);
  });

  it('offers to start our own drills only', async () => {
    const onStart = vi.fn();
    render(<BlockList blocks={blocks} done={[]} onToggle={vi.fn()} onStart={onStart} />);
    const buttons = screen.getAllByRole('button', { name: 'Start drill' });
    expect(buttons).toHaveLength(2);
    await userEvent.click(buttons[0]);
    await userEvent.click(buttons[1]);
    expect(onStart.mock.calls).toEqual([['flick'], ['full']]);
  });
});
