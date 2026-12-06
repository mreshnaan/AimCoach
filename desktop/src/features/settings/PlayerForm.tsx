// Who you are in Valorant and where your clips and FFmpeg are.
import { useState, type FormEvent } from 'react';

import { TextField } from '@/components/TextField';
import { Button } from '@/components/ui/button';
import type { AppSettings, SettingsView } from '@/lib/types';

type Fields = Pick<AppSettings, 'playerName' | 'outplayedDir' | 'ffmpeg'>;

interface Props {
  view: SettingsView;
  onSave: (s: Partial<AppSettings>) => Promise<string>;
}

export function PlayerForm({ view, onSave }: Props) {
  const [form, setForm] = useState<Fields>({ playerName: view.playerName, outplayedDir: view.outplayedDir, ffmpeg: view.ffmpeg });
  const [message, setMessage] = useState('');
  const field = (key: keyof Fields) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(await onSave({ ...form, playerName: form.playerName.trim().replace(/#.*$/, '') }));
  };
  return (
    <form onSubmit={submit} className="grid gap-3">
      <TextField id="set-player" label="Riot name" placeholder="Eurus" hint="Your in-game name without the #tag. The analyser uses it to find your kills." {...field('playerName')} />
      <TextField id="set-clips" label="Clip folder" hint={view.clipDirFound ? `Found: ${view.clipDir}` : `Not found: ${view.clipDir}`} {...field('outplayedDir')} />
      <TextField id="set-ffmpeg" label="FFmpeg (ffmpeg.exe)" placeholder="Leave empty to use FFmpeg from PATH" {...field('ffmpeg')} />
      <div className="flex items-center gap-2.5">
        <Button type="submit" size="lg">Save</Button>
        <span className="text-sm text-muted-foreground" role="status">{message}</span>
      </div>
    </form>
  );
}
