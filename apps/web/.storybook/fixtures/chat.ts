/**
 * Nemia's chat as the stories of her panel hold it (`Frame/ChatPanel`, `Frame/ChatPanelWaits`): read with nothing said and every press
 * doing nothing (`CHAT`), and what the api answers of her while she rests (`RESTING`).
 */
import type { NemiaStatus } from '../../src/lib/api/nemia';
import { unreadChat } from '../../src/lib/chatFollowing';
import type { NemiaChat } from '../../src/lib/useNemiaChat';

/** Her chat read, nothing said yet, every press doing nothing. */
export const CHAT: NemiaChat = {
  state: unreadChat(false),
  sending: [],
  kept: [],
  resending: new Set(),
  answers: new Map(),
  stopping: null,
  draft: null,
  ask: () => undefined,
  send: () => undefined,
  answer: () => undefined,
  stop: () => undefined,
  sendKept: () => undefined,
  editKept: () => undefined,
  discardKept: () => undefined,
  markRead: () => undefined,
};

/** Where she is: no binding names her, no task of hers open, a message to wake her. */
export const RESTING: NemiaStatus = {
  task: null,
  phase: null,
  sessionId: null,
  reach: [],
  bridge: null,
  state: 'resting',
  outdated: false,
  spend: null,
  allows: [],
  bindings: [],
  untrusted: null,
  unkept: null,
};
