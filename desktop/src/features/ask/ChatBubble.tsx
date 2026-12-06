// One chat message: the player's on the right, the coach's on the left.
import { cn } from '@/lib/utils';
import type { ChatTurn } from '@/lib/types';

export function ChatBubble({ turn, writing = false }: { turn: ChatTurn; writing?: boolean }) {
  const mine = turn.role === 'user';
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <p
        className={cn(
          'max-w-[85%] rounded-xl px-4 py-2.5 whitespace-pre-wrap',
          mine ? 'rounded-br-sm bg-foreground text-background' : 'rounded-bl-sm border bg-muted',
        )}
      >
        {turn.content || (writing ? <span className="text-muted-foreground">Thinking…</span> : null)}
      </p>
    </div>
  );
}
