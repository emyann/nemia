import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import {
  answerChat,
  chatStreamPath,
  markChatRead,
  readChat,
  sendChat,
  stopChat,
  type AskPick,
  type ChatEvent,
  type ChatSent,
} from './api/chat.ts';
import { followChat, mergeChatEvents, takenChat, unreadChat, type ChatFollowed } from './chatFollowing.ts';
import { knowing, personIds, stillSending, type Sending } from './chatSending.ts';
import { keptAfter, readKept, retryKept, sendingOnce, storeKept, withKept, withoutKept, type ChatKept } from './chatOutbox.ts';
import { animationFrames } from './follow.ts';
import { browserSharing, sharedStream, type Sharing } from './sharedStream.ts';

/** How long the board waits before it reads her chat again, or tries a kept message again, after one that did not work. */
const CHAT_RETRY_MS = 3_000;

/** The id her chat gives the message an outbox entry is. */
const personId = (entry: ChatSent) => `p:${entry.id}`;

/** The person's words once the api took them, under the id her chat gives the outbox entry, which the stream replaces by. */
const personEvent = (entry: ChatSent) =>
  ({
    kind: 'message',
    id: personId(entry),
    at: entry.at,
    from: 'person',
    text: entry.text,
    delivered: null,
  }) satisfies ChatEvent;

/** A write of the person's to her chat while it is out, or once the api refused it (the refusal's error, shown beside the control). */
type ChatWrite = { kind: 'out' } | { kind: 'refused'; error: Error };

/** An answer the person filed to an ask of hers: the picks it carried, where its write stands, and how many times they filed one. */
export type ChatAnswering = { picks: readonly AskPick[]; write: ChatWrite; tries: number };

/** The error a write failed with, as an `Error` whatever was thrown. */
const errorOf = (failure: unknown) => (failure instanceof Error ? failure : new Error(String(failure)));

/**
 * Her chat as a page holds it: what was read and followed (`state`), the messages this browser kept because the api would not take them
 * (`kept`), and what the panel does — send words, answer a question of hers, end the turn she is answering, try a kept message
 * again, change it, throw it away, and mark what was read.
 */
export type NemiaChat = {
  state: ChatFollowed;
  /** Words sent that the api has not answered yet, oldest first: her talk shows them from the press. */
  sending: readonly Sending[];
  /** The messages that did not go, oldest first, each told from the others by when it was written (`at`). */
  kept: readonly ChatKept[];
  /** The kept messages out because the person sent them again, by their `at`; the try that runs by itself does not say so. */
  resending: ReadonlySet<string>;
  answers: ReadonlyMap<string, ChatAnswering>;
  stopping: ChatWrite | null;
  /** Words a page put in her composer to be sent, with an id that is new for each ask; null when none waits. */
  draft: ChatDraft | null;
  ask: (words: string) => void;
  send: (text: string) => void;
  answer: (id: string, picks: readonly AskPick[]) => void;
  stop: () => void;
  sendKept: (one: ChatKept) => void;
  editKept: (one: ChatKept, text: string) => void;
  discardKept: (one: ChatKept) => void;
  markRead: (through: string) => void;
};

/** The words a page asked her with, waiting in the composer, under an id that changes for each ask. */
export type ChatDraft = { words: string; id: number };

/**
 * What the read and the stream write into: the state they change, the try they ask for again, and what is told of the history a read
 * brings (`onRead`), in the same update.
 */
type Reader = {
  setState: Dispatch<SetStateAction<ChatFollowed>>;
  tryAgain: () => void;
  onRead: (events: readonly ChatEvent[]) => void;
};

/** The name the board's tabs share her chat's one stream under (`sharedStream`): its Web Lock and its channel. */
const CHAT_SHARED = 'nemia-chat-stream';

/**
 * Reads her chat once and follows it from the cursor it answered, and asks for another try after `CHAT_RETRY_MS` where the read did not
 * work. Every read that works follows her, the panel open or closed: her docked face reads her presence from it. The stream is shared by
 * the board's tabs (`sharedStream`): one tab holds it and hands it to the others, so a person's open tabs spend one connection on her
 * between them, beside each tab's feed. A read that did not work is the end: it fills `error` and clears the `retrying` notice an
 * earlier stream may have left, as `follow`'s end does. Returns what stops it: the read abandoned, the retry dropped, the stream closed.
 * @param sharing The Web Locks and channels the tabs share her stream through; undefined, where the browser has none, opens one
 * in each tab.
 */
export function reading({ setState, tryAgain, onRead }: Reader, sharing: Sharing | undefined = browserSharing()) {
  const read = new AbortController();
  const shared = sharedStream(
    CHAT_SHARED,
    (after) => `${chatStreamPath}?after=${encodeURIComponent(after)}`,
    (url) => new EventSource(url),
    sharing,
  );
  let stop: (() => void) | undefined;
  let again: ReturnType<typeof setTimeout> | undefined;
  readChat({}, read.signal).then(
    (first) => {
      if (read.signal.aborted) return;
      onRead(first.events);
      setState((s) => ({
        ...unreadChat(false),
        events: mergeChatEvents(s.events, first.events),
        presence: first.presence,
        cursor: first.cursor,
        live: true,
      }));
      stop = followChat(shared.from(first.cursor), setState, animationFrames);
    },
    (err: unknown) => {
      if (read.signal.aborted) return;
      shared.close();
      setState((s) => ({ ...s, loading: false, live: false, error: err instanceof Error ? err.message : String(err), retrying: null }));
      again = setTimeout(tryAgain, CHAT_RETRY_MS);
    },
  );
  return () => {
    read.abort();
    if (again !== undefined) clearTimeout(again);
    if (stop) stop();
    else shared.close();
  };
}

/**
 * The person's answers and stop, each with where its write stands (`answers`, `stopping`), as `useHeldChat` documents. The stop is held
 * only while `answering` says she is, and let go whenever that changes.
 * @param answering Whether her presence says she is answering a turn.
 */
function useWrites(answering: boolean) {
  const [answers, setAnswers] = useState<ReadonlyMap<string, ChatAnswering>>(() => new Map());
  const [stopping, setStopping] = useState<ChatWrite | null>(null);
  const [was, setWas] = useState(false);
  if (answering !== was) {
    setWas(answering);
    setStopping(null);
  }

  const answer = useCallback(
    (id: string, picks: readonly AskPick[]) => {
      const held = (write: ChatWrite, tries: number) => setAnswers((now) => new Map(now).set(id, { picks, write, tries }));
      const tries = (answers.get(id)?.tries ?? 0) + 1;
      held({ kind: 'out' }, tries);
      answerChat(id, picks).catch((failure: unknown) => held({ kind: 'refused', error: errorOf(failure) }, tries));
    },
    [answers],
  );

  const stop = useCallback(() => {
    setStopping({ kind: 'out' });
    stopChat().catch((failure: unknown) => setStopping({ kind: 'refused', error: errorOf(failure) }));
  }, []);

  return { answers, stopping: answering ? stopping : null, answer, stop };
}

/**
 * The messages the api did not take, as this browser keeps them: in the page and in its storage, which other tabs write too, so a change
 * is made to what each holds. The oldest one lost is tried again on its own, then the next.
 * @param took Puts what the api took among her chat's events.
 */
function useKept(took: (entry: ChatSent) => void) {
  const [kept, setKept] = useState<readonly ChatKept[]>(() => readKept());
  const [resending, setResending] = useState<ReadonlySet<string>>(() => new Set());

  const change = useCallback((by: (now: readonly ChatKept[]) => readonly ChatKept[]) => {
    storeKept(by(readKept()));
    setKept(by);
  }, []);

  const failed = useCallback(
    (text: string, at: string, failure: unknown) => change((now) => withKept(now, keptAfter(text, at, failure))),
    [change],
  );

  const tryKept = useCallback(
    ({ text, at }: ChatKept) =>
      sendingOnce(at, () => sendChat(text)).then((entry) => {
        change((now) => withoutKept(now, at));
        took(entry);
      }),
    [change, took],
  );

  const lost = kept.find((one) => one.refused === undefined);
  useEffect(() => {
    if (lost === undefined) return;
    return retryKept(
      () => tryKept(lost),
      CHAT_RETRY_MS,
      (failure) => failed(lost.text, lost.at, failure),
    );
  }, [lost, tryKept, failed]);

  const sendKept = useCallback(
    (one: ChatKept) => {
      setResending((now) => new Set([...now, one.at]));
      void tryKept(one)
        .catch((failure: unknown) => failed(one.text, one.at, failure))
        .finally(() => setResending((now) => new Set([...now].filter((at) => at !== one.at))));
    },
    [tryKept, failed],
  );

  const editKept = useCallback(
    (one: ChatKept, text: string) => {
      const words = text.trim();
      if (words) change((now) => now.map((each) => (each.at === one.at ? { ...each, text: words } : each)));
    },
    [change],
  );

  const discardKept = useCallback((one: ChatKept) => change((now) => withoutKept(now, one.at)), [change]);

  return { kept, resending, failed, sendKept, editKept, discardKept };
}

/**
 * The person's sends while each is out: `send` holds the words at once, and they leave in the same update as what follows them, the
 * event her chat holds once the api took them or the kept message where it did not. A taken message's id is then known to the sends
 * still out, so it settles none of them that say the same words, and so is every message of a history read while they are out
 * (`readBefore`), which may say them too.
 * @param events Her chat's events, oldest first.
 * @param took Puts what the api took among her chat's events.
 * @param failed Keeps the words where the api refused them or did not answer.
 */
function useSending(
  events: readonly ChatEvent[],
  took: (entry: ChatSent) => void,
  failed: (text: string, at: string, failure: unknown) => void,
) {
  const [sending, setSending] = useState<readonly Sending[]>([]);
  const count = useRef(0);
  const send = useCallback(
    (text: string) => {
      const words = text.trim();
      if (!words) return;
      count.current += 1;
      const one: Sending = { id: `sending:${count.current}`, text: words, at: new Date().toISOString(), known: personIds(events) };
      setSending((now) => [...now, one]);
      sendChat(words).then(
        (entry) => {
          setSending((now) =>
            knowing(
              now.filter((each) => each.id !== one.id),
              [personId(entry)],
            ),
          );
          took(entry);
        },
        (failure: unknown) => {
          setSending((now) => now.filter((each) => each.id !== one.id));
          failed(words, one.at, failure);
        },
      );
    },
    [events, took, failed],
  );
  const readBefore = useCallback((read: readonly ChatEvent[]) => setSending((now) => knowing(now, personIds(read))), []);
  return { sending: stillSending(sending, events), send, readBefore };
}

/**
 * Nemia's chat, read once and then followed for as long as the page is open: held by `NemiaChatProvider` over the frame, not by a
 * route, so navigating keeps the one stream, and her docked face and the chat page read the same state from it.
 *
 * The read gives her history, the cursor a stream resumes from and where she is; an `EventSource` on the stream route follows it from
 * that cursor, as `followChat` says, and leaves a dropped connection to the EventSource, which reconnects with the id of the last event
 * it was sent. A read that did not work is said and made again after `CHAT_RETRY_MS`, so a daemon that comes back is followed without a
 * reload.
 *
 * What the person writes goes to her outbox (`sendChat`), and is held in `sending` from the press until the api answers (`useSending`), so
 * her talk never loses it. Taken, it is one of her chat's events under the id her chat gives it, which the stream replaces by
 * (`mergeChatEvents`). One the api did not take is kept in this browser (`lib/chatOutbox.ts`,
 * `useKept`), beside any other it did not take, and survives a reload: another message taken leaves it where it is. One the api refused
 * (a 4xx) keeps the api's words of why and is never sent again on its own: the person sends it again, changes it or throws it away. One
 * the board lost (nothing answered, or a 5xx) is tried again every `CHAT_RETRY_MS` through `sendingOnce`, so
 * the api coming back takes it once and no more.
 *
 * The read mark is posted for the event the panel says is on screen (`markRead`), once for each: the api never moves it back, and a
 * refusal lets the panel ask again.
 *
 * `answer` files the person's picks against a question of hers (`answerChat`), and `answers` holds each by the ask's call while its
 * write is out or refused. A write that worked stays out: the choice is written on her chat, which the stream brings down with the rest,
 * and the ask then reads answered and draws no control, so the button is not pressable between the api's answer and the stream's. A
 * refusal is kept with its error, beside the ask, and the person may press again.
 *
 * `stop` ends the turn she is answering (`stopChat`) and leaves her session open, and `stopping` is its write the same way, out or
 * refused. It is held only while her presence says she is answering, and let go whenever that changes, so a refusal that comes back
 * after her turn ended is not drawn, and the next turn starts clean.
 */
function useHeldChat() {
  const [state, setState] = useState<ChatFollowed>(() => unreadChat(true));
  const [attempt, setAttempt] = useState(0);
  const marked = useRef<string | null>(null);
  const [draft, setDraft] = useState<ChatDraft | null>(null);
  const asked = useRef(0);
  const { answers, stopping, answer, stop } = useWrites(state.presence.answering);

  const took = useCallback((entry: ChatSent) => setState((s) => takenChat(s, personEvent(entry))), []);
  const { failed, ...outbox } = useKept(took);
  const { sending, send: sendWords, readBefore } = useSending(state.events, took, failed);

  useEffect(() => reading({ setState, tryAgain: () => setAttempt((n) => n + 1), onRead: readBefore }), [attempt, readBefore]);

  const send = useCallback(
    (text: string) => {
      if (text.trim()) setDraft(null);
      sendWords(text);
    },
    [sendWords],
  );

  const ask = useCallback((words: string) => {
    asked.current += 1;
    setDraft({ words, id: asked.current });
  }, []);

  const markRead = useCallback((through: string) => {
    if (marked.current === through) return;
    marked.current = through;
    markChatRead(through).then(
      () => setState((s) => ({ ...s, presence: { ...s.presence, unread: 0 } })),
      () => {
        marked.current = null;
      },
    );
  }, []);

  return {
    state,
    sending,
    ...outbox,
    answers,
    stopping,
    draft,
    ask,
    send,
    answer,
    stop,
    markRead,
  };
}

/** Her chat as the frame holds it; a story of a part that asks her puts a chat of its own here (`.storybook/asksHer.tsx`). @public */
export const HeldChat = createContext<NemiaChat | null>(null);

/**
 * Holds her chat, its read and its one stream, for as long as it is mounted: the frame mounts it once over every page
 * (`routes/__root.tsx`), so the page's visit holds one stream of hers beside the feed's, whatever route it is on.
 */
export function NemiaChatProvider({ children }: { children?: ReactNode }) {
  return createElement(HeldChat.Provider, { value: useHeldChat() }, children);
}

/** Her chat as the frame's `NemiaChatProvider` holds it; a component drawn outside one is refused. */
export function useNemiaChat() {
  const chat = useContext(HeldChat);
  if (chat === null)
    throw new Error('useNemiaChat reads her chat from NemiaChatProvider: draw this component under it (routes/__root.tsx).');
  return chat;
}
