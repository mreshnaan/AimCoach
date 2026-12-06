import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AimlabLogForm } from '@/features/progress/AimlabLogForm';

describe('AimlabLogForm', () => {
  it('needs a score above 0', async () => {
    const onAdd = vi.fn();
    render(<AimlabLogForm tasks={['Gridshot']} onAdd={onAdd} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add score' }));
    expect(screen.getByRole('status')).toHaveTextContent('Enter a score above 0.');
    await userEvent.type(screen.getByLabelText('Score'), '0');
    await userEvent.click(screen.getByRole('button', { name: 'Add score' }));
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('needs a task', async () => {
    const onAdd = vi.fn();
    render(<AimlabLogForm tasks={[]} onAdd={onAdd} />);
    await userEvent.type(screen.getByLabelText('Score'), '70000');
    await userEvent.click(screen.getByRole('button', { name: 'Add score' }));
    expect(screen.getByRole('status')).toHaveTextContent('Pick a task first.');
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('saves and celebrates a new best', async () => {
    const onAdd = vi.fn().mockResolvedValue(74800);
    render(<AimlabLogForm tasks={['Gridshot']} onAdd={onAdd} />);
    await userEvent.type(screen.getByLabelText('Score'), '76000');
    await userEvent.click(screen.getByRole('button', { name: 'Add score' }));
    expect(onAdd).toHaveBeenCalledWith('Gridshot', 76000, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    expect(await screen.findByText('New best on Gridshot, up 1,200.')).toBeInTheDocument();
    expect(screen.getByLabelText('Score')).toHaveValue(null);
  });
});
