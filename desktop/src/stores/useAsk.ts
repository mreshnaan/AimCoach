// Ask coach chat. The conversation lives for the session; replies stream in as `coach-reply` events.
import { create } from 'zustand';

import { api, errorText } from '@/lib/api';
import { applyReply, toSend, withAnswer, withQuestion } from '@/lib/chat';
import type { ChatTurn, CoachReply } from '@/lib/types';

interface AskState {
  turns: ChatTurn[];
  /** Id of the reply being streamed; null when the coach is idle. */
  replyId: number | null;
  /** True between sending a question and Rust accepting it. */
  sending: boolean;
  /** Written advice was given because no API key is saved. */
  offline: boolean;
  error: string | null;
  ask: (question: string) => Promise<void>;
  onReply: (reply: CoachReply) => void;
  stop: () => Promise<void>;
  clear: () => void;
}

/** Reply pieces that arrive before the question's id is known. */
let early: CoachReply[] = [];

export const useAsk = create<AskState>()((set, get) => ({
  turns: [],
  replyId: null,
  sending: false,
  offline: false,
  error: null,
  ask: async (question) => {
    if (!question.trim() || get().sending || get().replyId !== null) return;
    const turns = withQuestion(get().turns, question);
    early = [];
    set({ turns, sending: true, error: null });
    try {
      const start = await api.askCoach(toSend(turns));
      if (start.advice !== null) {
        set({ turns: withAnswer(get().turns, start.advice), sending: false, offline: true });
        return;
      }
      set({ replyId: start.id, sending: false, offline: false });
      early.filter((r) => r.id === start.id).forEach(get().onReply);
      early = [];
    } catch (e) {
      set({ turns: get().turns.slice(0, -1), sending: false, error: errorText(e) });
    }
  },
  onReply: (reply) => {
    const { replyId, sending, turns } = get();
    if (replyId === null && sending) {
      early.push(reply);
      return;
    }
    if (reply.id !== replyId) return;
    set({ turns: applyReply(turns, reply) });
    if (reply.done) set({ replyId: null, error: reply.error });
  },
  stop: async () => {
    try {
      await api.stopCoach();
    } catch (e) {
      set({ error: errorText(e) });
    }
  },
  clear: () => {
    if (get().replyId === null && !get().sending) set({ turns: [], error: null });
  },
}));
