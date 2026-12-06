// The conversation, kept scrolled to the newest message.
import { useEffect, useRef } from 'react';

import { ChatBubble } from '@/features/ask/ChatBubble';
import type { ChatTurn } from '@/lib/types';

const GREETING: ChatTurn = {
  role: 'assistant',
  content: 'Hi, I’m your aim coach. I’ve read your tests, your plan and your clips. Ask me anything about your aim or your routine.',
};

export function ChatLog({ turns, writing }: { turns: ChatTurn[]; writing: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  const last = turns.at(-1)?.content.length ?? 0;
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [turns.length, last]);

  return (
    <div className="flex h-[min(60vh,560px)] flex-col gap-3 overflow-y-auto pr-1" role="log" aria-live="polite" aria-label="Chat with your coach">
      <ChatBubble turn={GREETING} />
      {turns.map((t, i) => (
        <ChatBubble key={i} turn={t} writing={writing && i === turns.length - 1} />
      ))}
      <div ref={end} />
    </div>
  );
}
