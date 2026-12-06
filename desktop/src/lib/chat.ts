// Pure chat helpers for the Ask coach screen: how questions and streamed reply pieces change the conversation.
import type { ChatTurn, CoachReply } from '@/lib/types';

export const QUICK_QUESTIONS = [
  'What should I fix first?',
  'Walk me through today’s plan',
  'Build me a 15-minute warm-up',
  'Why do I miss my first shot?',
  'How do I fix my crosshair placement?',
  'Is my sensitivity right?',
] as const;

/** The conversation with the question added and an empty coach reply to fill. */
export function withQuestion(turns: ChatTurn[], question: string): ChatTurn[] {
  return [...turns, { role: 'user', content: question.trim() }, { role: 'assistant', content: '' }];
}

/** What is sent to Rust: everything except the empty reply being written. */
export function toSend(turns: ChatTurn[]): ChatTurn[] {
  return turns.filter((t) => t.content.trim() !== '');
}

/** Adds a reply piece to the last coach message; a failed empty reply is removed. */
export function applyReply(turns: ChatTurn[], reply: CoachReply): ChatTurn[] {
  const last = turns.at(-1);
  if (!last || last.role !== 'assistant') return turns;
  const content = last.content + reply.text;
  if (reply.done && reply.error && !content.trim()) return turns.slice(0, -1);
  return [...turns.slice(0, -1), { role: 'assistant', content }];
}

/** Puts a full written answer in place of the empty reply. */
export function withAnswer(turns: ChatTurn[], answer: string): ChatTurn[] {
  return applyReply(turns, { id: 0, text: answer, done: true, error: null });
}
