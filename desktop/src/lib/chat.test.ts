import { applyReply, toSend, withAnswer, withQuestion } from '@/lib/chat';
import type { CoachReply } from '@/lib/types';

const piece = (text: string, extra: Partial<CoachReply> = {}): CoachReply => ({ id: 1, text, done: false, error: null, ...extra });

describe('chat', () => {
  it('adds the question and an empty reply, and sends only real messages', () => {
    const turns = withQuestion([], '  Is my sens right? ');
    expect(turns).toEqual([{ role: 'user', content: 'Is my sens right?' }, { role: 'assistant', content: '' }]);
    expect(toSend(turns)).toEqual([{ role: 'user', content: 'Is my sens right?' }]);
  });

  it('appends streamed pieces to the last reply', () => {
    let turns = withQuestion([], 'Hi');
    turns = applyReply(turns, piece('Hel'));
    turns = applyReply(turns, piece('lo'));
    turns = applyReply(turns, piece('', { done: true }));
    expect(turns.at(-1)).toEqual({ role: 'assistant', content: 'Hello' });
  });

  it('drops an empty reply that failed but keeps a partial one', () => {
    const failed = applyReply(withQuestion([], 'Hi'), piece('', { done: true, error: 'no network' }));
    expect(failed).toEqual([{ role: 'user', content: 'Hi' }]);
    const partial = applyReply(applyReply(withQuestion([], 'Hi'), piece('Half')), piece('', { done: true, error: 'cut' }));
    expect(partial.at(-1)?.content).toBe('Half');
  });

  it('fills the reply with written advice', () => {
    expect(withAnswer(withQuestion([], 'Hi'), 'Do Flick.').at(-1)?.content).toBe('Do Flick.');
  });
});
