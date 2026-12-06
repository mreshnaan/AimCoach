// A labelled text input with an optional hint underneath.
import type { ComponentProps } from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props extends ComponentProps<typeof Input> {
  id: string;
  label: string;
  hint?: string;
}

export function TextField({ id, label, hint, ...input }: Props) {
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} className="h-11" {...input} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
