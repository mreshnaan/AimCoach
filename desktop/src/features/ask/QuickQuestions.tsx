// Ready-made questions, one tap to ask.
import { Button } from '@/components/ui/button';
import { QUICK_QUESTIONS } from '@/lib/chat';

export function QuickQuestions({ disabled, onAsk }: { disabled: boolean; onAsk: (q: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {QUICK_QUESTIONS.map((q) => (
        <Button key={q} variant="outline" size="sm" disabled={disabled} onClick={() => onAsk(q)}>{q}</Button>
      ))}
    </div>
  );
}
