import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { PlayerForm } from '@/features/settings/PlayerForm';
import type { SettingsView } from '@/lib/types';

const view: SettingsView = {
  playerName: '', outplayedDir: '%USERPROFILE%\Videos', ffmpeg: '', hasApiKey: false, clipDir: 'C:\Users\me\Videos', clipDirFound: true,
  clipSource: 'outplayed', recorder: { dir: '', monitor: 0, fps: 30, encoder: 'h264_nvenc', keepVideos: false },
};

describe('PlayerForm', () => {
  it('saves the Riot name without its #tag', async () => {
    const onSave = vi.fn().mockResolvedValue('Saved.');
    render(<PlayerForm view={view} onSave={onSave} />);
    await userEvent.type(screen.getByLabelText('Riot name'), 'Eurus#EUW');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ playerName: 'Eurus', outplayedDir: '%USERPROFILE%\Videos', ffmpeg: '' });
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(screen.getByText('Found: C:\Users\me\Videos')).toBeInTheDocument();
  });
});
