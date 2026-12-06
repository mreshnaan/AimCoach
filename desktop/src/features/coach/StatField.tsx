// A number field that saves when the player leaves it (not on every keystroke).
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  id: string;
  label: string;
  value: number | null;
  min: number;
  max: number;
  step?: number;
  onCommit: (value: number | null) => void;
}

export function StatField({ id, label, value, min, max, step = 1, onCommit }: Props) {
  const commit = (raw: string) => {
    const next = raw.trim() === '' ? null : Number(raw);
    if (next === null || Number.isFinite(next)) onCommit(next);
  };
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id} key={value ?? 'empty'} type="number" inputMode="decimal" min={min} max={max} step={step}
        defaultValue={value ?? ''} className="h-11" onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </div>
  );
}
