// The screen over the range between drills: intro, saving, result, stopped or error.
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import type { Mode } from '@/features/train/engine/phases';
import { PHASES } from '@/features/train/engine/phases';
import { ResultCard, resultTitle } from '@/features/train/ResultCard';
import type { Overlay } from '@/features/train/stages';
import { useNav } from '@/stores/useNav';

interface Props {
  overlay: Overlay;
  onBegin: () => void;
  onStart: (mode: Mode) => void;
}

function Screen({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-background/80 p-5 text-center">
      <div className="grid max-w-[520px] justify-items-center gap-3">
        <h3 className="text-2xl">{title}</h3>
        {text && <p className="text-muted-foreground">{text}</p>}
        {children}
      </div>
    </div>
  );
}

const Buttons = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap justify-center gap-2.5">{children}</div>;

export function RangeOverlay({ overlay, onBegin, onStart }: Props) {
  const go = useNav((s) => s.go);
  switch (overlay.kind) {
    case 'ready':
      return <Screen title="Ready when you are" text="Pick the full assessment or a drill above." />;
    case 'intro':
      return (
        <Screen title={`${overlay.step}${PHASES[overlay.drill].label}`} text={PHASES[overlay.drill].tip}>
          <Buttons><Button size="lg" autoFocus onClick={onBegin}>Start</Button></Buttons>
        </Screen>
      );
    case 'saving':
      return <Screen title="Scoring your run…" />;
    case 'stopped':
      return (
        <Screen title="Run stopped" text="Nothing was saved.">
          <Buttons><Button size="lg" onClick={() => onStart('full')}>Full assessment</Button></Buttons>
        </Screen>
      );
    case 'error':
      return (
        <Screen title="Couldn't save this run" text={overlay.message}>
          <Buttons><Button size="lg" onClick={() => onStart(overlay.mode)}>Try again</Button></Buttons>
        </Screen>
      );
    case 'result': {
      const { result } = overlay;
      const test = result.kind === 'test';
      return (
        <Screen title={resultTitle(result)}>
          <ResultCard result={result} />
          <Buttons>
            {test ? (
              <>
                <Button size="lg" onClick={() => go('coach')}>See my coaching report</Button>
                <Button size="lg" variant="outline" onClick={() => onStart('full')}>Run again</Button>
              </>
            ) : (
              <>
                <Button size="lg" onClick={() => onStart(result.drill)}>Again</Button>
                <Button size="lg" variant="outline" onClick={() => go('plan')}>Back to plan</Button>
              </>
            )}
          </Buttons>
        </Screen>
      );
    }
  }
}
