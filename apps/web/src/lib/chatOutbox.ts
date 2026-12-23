/**
 * The messages to Nemia the api did not take, each kept in this browser until it does: refused, where the api answered with a 4xx and its
 * words of why, which the board says and never sends again on its own; or lost, where nothing answered or the api failed (a 5xx),
 * which the board tries again every few seconds (`retryKept`). It is no fact of the store — the store's outbox holds
 * what the api took — so it is this browser's alone, under one key, through `lib/stored.ts`: a storage that
 * is refused or full keeps nothing, and the message lasts as long as the page does.
 *
 * Pure, apart from the storage calls, so a node test proves each rule.
 */
import { Option, Schema } from 'effect';
import { WriteRefusal } from './api/read.ts';
import { forgetStored, readStored, store } from './stored.ts';

/** The key this browser keeps the messages that did not go under. */
export const CHAT_OUTBOX_KEY = 'nemia:chat-outbox';

/**
 * A message that did not go: its words, when the person wrote them, which also tells it from the others kept, and `refused`, the api's
 * own words where it answered and refused them; absent where the board lost the daemon.
 */
export type ChatKept = { text: string; at: string; refused?: string };

/** A kept message as it is stored: its text, when it was written, and the api's words where it refused it. */
const Kept = Schema.Struct({ text: Schema.String, at: Schema.String, refused: Schema.optional(Schema.Unknown) });

/** What storage holds under the key, before it is read as kept messages. */
const Stored = Schema.fromJsonString(Schema.Unknown);

/**
 * The kept messages `raw` names, oldest first: none for words that are no list of them, and what is no message of a list left out. A
 * browser may still hold one message on its own, as the board stored it when it kept no more than one: it is read as a list of it.
 * @param raw What storage holds under the key.
 */
export function parseKept(raw: string) {
  const stored = Option.getOrNull(Schema.decodeUnknownOption(Stored)(raw));
  return (Array.isArray(stored) ? stored : [stored]).flatMap((one: unknown) => {
    const kept = Option.getOrNull(Schema.decodeUnknownOption(Kept)(one));
    if (kept === null || kept.text === '') return [];
    const { text, at, refused } = kept;
    const message: ChatKept = typeof refused === 'string' && refused !== '' ? { text, at, refused } : { text, at };
    return [message];
  });
}

/** The messages this browser keeps, oldest first; none where storage is refused. */
export function readKept() {
  return readStored(CHAT_OUTBOX_KEY, parseKept, []);
}

/**
 * Stores `kept` as the messages this browser keeps: where storage is refused or full, nothing is.
 * @param kept The messages that did not go, oldest first.
 */
export function storeKept(kept: readonly ChatKept[]) {
  if (kept.length === 0) forgetStored(CHAT_OUTBOX_KEY);
  else store(CHAT_OUTBOX_KEY, JSON.stringify(kept));
}

/**
 * `kept` with `one` among them, in the place of the message written at the same moment where there is one, and by that moment otherwise.
 * @param kept The messages that did not go, oldest first.
 * @param one The message that did not go, or did not go again.
 */
export const withKept = (kept: readonly ChatKept[], one: ChatKept) =>
  [...kept.filter((each) => each.at !== one.at), one].sort((a, b) => a.at.localeCompare(b.at));

/**
 * `kept` without the message written at `at`: taken by the api, or thrown away. The others stay.
 * @param kept The messages that did not go, oldest first.
 * @param at When the person wrote the one that goes.
 */
export const withoutKept = (kept: readonly ChatKept[], at: string) => kept.filter((each) => each.at !== at);

/**
 * What the api said where `failure` is its refusal, an answer with a 4xx status: its own words. Null where nothing answered (the fetch
 * failed) or the api failed (a 5xx): the board lost the daemon.
 */
function refusalOf(failure: unknown) {
  return failure instanceof WriteRefusal && failure.status >= 400 && failure.status < 500 ? failure.message : null;
}

/**
 * The message `text`, written at `at`, as a send that failed with `failure` leaves it: refused with the api's words, or lost.
 * @param text The message's words.
 * @param at When the person wrote them.
 * @param failure What the send failed with: a refusal of the api's, or any other error.
 */
export function keptAfter(text: string, at: string, failure: unknown) {
  const refused = refusalOf(failure);
  return refused === null ? { text, at } : { text, at, refused };
}

/**
 * Tries `send` every `ms` until it resolves or is refused, the first try `ms` from now: a failure that is no refusal (`refusalOf`) is
 * tried again, a refusal is handed to `refused` and never tried again on its own. Returns what stops it.
 * @param send Sends the kept message once.
 * @param ms How long to wait before each try, in ms.
 * @param refused Called with the refusal that stops the tries.
 */
export function retryKept(send: () => Promise<unknown>, ms: number, refused: (failure: unknown) => void) {
  let timer: ReturnType<typeof setTimeout>;
  let stopped = false;
  const attempt = () => {
    send().catch((failure: unknown) => {
      if (stopped) return;
      if (refusalOf(failure) !== null) refused(failure);
      else timer = setTimeout(attempt, ms);
    });
  };
  timer = setTimeout(attempt, ms);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

/** The sends in flight, each under its message's moment, so a second try while the first is still going is the first. */
const flights = new Map<string, Promise<unknown>>();

/**
 * Runs `send` unless one of the same message is already in flight, in which case that one is answered: the pace and the person each try
 * a kept message, and it must reach her once. Resolves and rejects as `send` does, and the next call runs it again.
 * @param at When the person wrote the message, which tells it from the others.
 * @param send Sends the message once.
 */
export function sendingOnce<T>(at: string, send: () => Promise<T>) {
  const out = flights.get(at);
  if (out !== undefined) return out as Promise<T>;
  const flight = send();
  flights.set(at, flight);
  return flight.finally(() => {
    if (flights.get(at) === flight) flights.delete(at);
  });
}
