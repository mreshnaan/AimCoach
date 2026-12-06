// The app's card: a bordered panel on the range-concrete background.
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

export function Panel({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn('rounded-xl border bg-card p-[clamp(16px,2.2vw,24px)]', className)} {...props} />;
}
