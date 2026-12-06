// Question box with Send, or Stop while the coach is answering.
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Props {
  busy: boolean;
  canStop: boolean;
  onAsk: (question: string) => void;
  onStop: () => void;
}

export function AskForm({ busy, canStop, onAsk, onStop }: Props) {
  const [question, setQuestion] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim() || busy) return;
    onAsk(question);
    setQuestion('');
  };
  return (
    <form className="mt-4 flex gap-2" onSubmit={submit}>
      <Input
        aria-label="Your question"
        className="h-11 flex-1"
        placeholder="Ask about your aim, your plan or your clips…"
        maxLength={1000}
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
      />
      {canStop ? (
        <Button type="button" size="lg" variant="outline" onClick={onStop}>Stop</Button>
      ) : (
        <Button type="submit" size="lg" disabled={busy || !question.trim()}>Send</Button>
      )}
    </form>
  );
}
