// Ask coach screen: a chat about the player's data and routine, with quick questions.
import { useEffect } from 'react';

import { ErrorNote } from '@/components/ErrorNote';
import { Panel } from '@/components/Panel';
import { Button } from '@/components/ui/button';
import { AskForm } from '@/features/ask/AskForm';
import { ChatLog } from '@/features/ask/ChatLog';
import { CoachStatus } from '@/features/ask/CoachStatus';
import { QuickQuestions } from '@/features/ask/QuickQuestions';
import { useTauriEvent } from '@/hooks/useTauriEvent';
import { COACH_REPLY } from '@/lib/api';
import type { CoachReply } from '@/lib/types';
import { useAsk } from '@/stores/useAsk';
import { useNav } from '@/stores/useNav';
import { useSettings } from '@/stores/useSettings';

export function AskPage() {
  const { turns, replyId, sending, error, ask, onReply, stop, clear } = useAsk();
  const { view, load } = useSettings();
  const go = useNav((s) => s.go);
  useEffect(() => {
    load();
  }, [load]);
  useTauriEvent<CoachReply>(COACH_REPLY, onReply);

  const busy = sending || replyId !== null;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[clamp(26px,3.4vw,38px)]">Ask your coach</h2>
          {turns.length > 0 && <Button variant="ghost" size="sm" disabled={busy} onClick={clear}>New chat</Button>}
        </div>
        <div className="mt-4">
          <ChatLog turns={turns} writing={busy} />
        </div>
        <div className="mt-3"><ErrorNote message={error} /></div>
        <AskForm busy={busy} canStop={replyId !== null} onAsk={ask} onStop={stop} />
      </Panel>
      <div className="grid gap-5">
        <Panel>
          <h3 className="text-xl">Quick questions</h3>
          <div className="mt-3">
            <QuickQuestions disabled={busy} onAsk={ask} />
          </div>
        </Panel>
        <Panel>
          <h3 className="text-xl">Your coach</h3>
          <div className="mt-3">
            <CoachStatus live={view ? view.hasApiKey : null} onSettings={() => go('settings')} />
          </div>
        </Panel>
      </div>
    </div>
  );
}
