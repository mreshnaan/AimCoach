// Where clips come from (Outplayed or the built-in full-match recorder) and the recorder's options.
import { useState, type FormEvent } from 'react';

import { SelectField, type Option } from '@/components/SelectField';
import { TextField } from '@/components/TextField';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { AppSettings, ClipSource, RecorderSettings } from '@/lib/types';

const SOURCES: Option<ClipSource>[] = [
  { value: 'outplayed', label: 'Outplayed clips' },
  { value: 'recorder', label: 'Aim Coach records full matches' },
];
const ENCODERS: Option<string>[] = [
  { value: 'h264_nvenc', label: 'NVIDIA (NVENC)' },
  { value: 'h264_amf', label: 'AMD (AMF)' },
  { value: 'h264_qsv', label: 'Intel (Quick Sync)' },
  { value: 'libx264', label: 'CPU (slowest)' },
];
const FPS: Option<string>[] = ['30', '60'].map((v) => ({ value: v, label: `${v} fps` }));
const MONITORS: Option<string>[] = ['0', '1', '2', '3'].map((v) => ({ value: v, label: v === '0' ? 'Main screen' : `Screen ${Number(v) + 1}` }));

interface Props {
  source: ClipSource;
  recorder: RecorderSettings;
  onSave: (patch: Partial<AppSettings>) => Promise<string>;
}

export function RecorderForm({ source: savedSource, recorder: saved, onSave }: Props) {
  const [source, setSource] = useState(savedSource);
  const [rec, setRec] = useState(saved);
  const [message, setMessage] = useState('');
  const set = (patch: Partial<RecorderSettings>) => setRec({ ...rec, ...patch });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(await onSave({ clipSource: source, recorder: rec }));
  };
  const recording = source === 'recorder';
  return (
    <form onSubmit={submit} className="grid gap-3">
      <SelectField id="set-source" label="Clip source" options={SOURCES} value={source} onChange={setSource}
        hint={recording ? 'Records while Valorant runs, analyses each match after the game closes.' : 'Analyses the clips Outplayed saves.'} />
      {recording && (
        <>
          <TextField id="set-rec-dir" label="Video folder" value={rec.dir} onChange={(e) => set({ dir: e.target.value })}
            hint="Videos wait here until they are analysed." />
          <div className="grid gap-3 sm:grid-cols-3">
            <SelectField id="set-rec-encoder" label="Encoder" options={ENCODERS} value={rec.encoder} onChange={(encoder) => set({ encoder })} />
            <SelectField id="set-rec-fps" label="Frame rate" options={FPS} value={String(rec.fps)} onChange={(v) => set({ fps: Number(v) })} />
            <SelectField id="set-rec-monitor" label="Screen" options={MONITORS} value={String(rec.monitor)} onChange={(v) => set({ monitor: Number(v) })} />
          </div>
          <div className="flex items-center gap-2.5">
            <Checkbox id="set-rec-keep" checked={rec.keepVideos} onCheckedChange={(keepVideos) => set({ keepVideos })} />
            <Label htmlFor="set-rec-keep">Keep videos after analysis (uses a lot of disk space)</Label>
          </div>
        </>
      )}
      <div className="flex items-center gap-2.5">
        <Button type="submit" size="lg">Save</Button>
        <span className="text-sm text-muted-foreground" role="status">{message}</span>
      </div>
    </form>
  );
}
