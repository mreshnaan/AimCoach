// Shown for screens not built yet.
import { Panel } from '@/components/Panel';

export function Placeholder({ title }: { title: string }) {
  return (
    <Panel>
      <h2 className="text-3xl">{title}</h2>
      <p className="mt-2 text-muted-foreground">Coming in the next step.</p>
    </Panel>
  );
}
