/**
 * A page of a session's stream, cut from one window of its bytes: a stream of a process kept running has no end, so a read of it takes a
 * bounded window (`outputWindowOf`), and answers whole lines of it with the exact bytes they are at (`outputPageIn`), so that the next
 * read, back or on, starts where this one stopped and loses nothing between. Which lines a page holds is `outputPageCut`'s, proved by its
 * contract. The oldest of what such a process printed is let go (`output-part.ts`), and the output of its oldest starts (`outputKept`): a
 * byte keeps its place in all the stream ever held, and a page says where what was before it is `gone`. Pure.
 */
import type { OutputPageCut, OutputPageCutOf } from '../../contracts/output-page.contract.ts';
import type { OutputKept, OutputWindowOf } from '../../contracts/output-window.contract.ts';

/**
 * What a read of a page asks: at most `lines` lines out of at most `bytes` bytes, read on from the byte `from`, or back before the byte
 * `before`; back from the stream's end where it names neither.
 */
export type OutputPageAsk = { readonly from?: number; readonly before?: number; readonly lines: number; readonly bytes: number };

/**
 * A page of a stream: its text, the bytes `[from, to)` it is at, and how many bytes the stream had printed when it was read. `gone` where
 * the page starts at the first byte still kept and the bytes before it are not; absent otherwise.
 */
export type OutputPage = {
  readonly text: string;
  readonly from: number;
  readonly to: number;
  readonly size: number;
  readonly gone?: true;
};

/** How many of a task's latest attempts keep what they printed, where the runtime starts it again each time it ends. */
const ATTEMPTS_KEPT = 5;

/**
 * Whether an attempt of a task the runtime starts again each time it ends keeps its output, for the runner that removes it and the verb
 * that answers for it to agree.
 * @param attempt The attempt, by its number from 1.
 * @param latest The number of the task's latest attempt.
 */
export const outputKept = (attempt: number, latest: number) => attempt > latest - ATTEMPTS_KEPT;

/** The page of an attempt whose output is no longer kept (`outputKept`), whatever the read asks. */
export const PAGE_GONE: OutputPage = { text: '', from: 0, to: 0, size: 0, gone: true };

/** The byte that ends a line. */
const LINE_END = 0x0a;

/** The most bytes of a UTF-8 character after its first. */
const CONTINUED = 3;

/**
 * Which of the lines a window holds a page is.
 * @param window The window: its lines, the way it is read, and which of its ends may fall inside a line.
 * @param limit The most lines the page holds.
 * @public
 */
export const outputPageCut: OutputPageCutOf = (window, limit) => {
  const cut = window.back ? window.cutHead : window.cutTail;
  const whole = cut && window.held > 1 ? window.held - 1 : window.held;
  const size = whole < limit ? whole : limit;
  return window.back ? { from: window.held - size, to: window.held } : { from: 0, to: size };
};

/**
 * The bytes of the stream a read takes, `length` of them from `at`: never more than it asks, out of those still kept, a place whose bytes
 * are gone read as the first byte kept and one past the end as the end.
 * @param kept The position of the first byte the stream still keeps, and of its end.
 * @param ask What the read asks.
 */
export const outputWindowOf: OutputWindowOf = (kept, ask) => {
  const { first, size } = kept;
  const { from, before, bytes } = ask;
  const asked = from ?? before ?? size;
  const place = asked < first ? first : asked > size ? size : asked;
  const there = from === undefined ? place - first : size - place;
  const length = there < bytes ? there : bytes;
  return { at: from === undefined ? place - length : place, length };
};

/** Where each line of `window` starts, and where the last one ends: one more offset than it holds lines. */
const edgesOf = (window: Uint8Array) => {
  const edges = [0];
  for (let end = window.indexOf(LINE_END); end !== -1; end = window.indexOf(LINE_END, end + 1)) edges.push(end + 1);
  if (edges.at(-1) !== window.length) edges.push(window.length);
  return edges;
};

/** Whether `byte` continues a UTF-8 character rather than starting one. */
const continues = (byte: number | undefined) => byte !== undefined && (byte & 0xc0) === 0x80;

/** How many bytes the UTF-8 character `byte` starts is long. */
const lengthFrom = (byte: number) => (byte >= 0xf0 ? 4 : byte >= 0xe0 ? 3 : byte >= 0xc0 ? 2 : 1);

/** `start` moved past the bytes that continue a character cut before it. */
const headEdge = (window: Uint8Array, start: number) => {
  let edge = start;
  while (edge - start < CONTINUED && continues(window[edge])) edge += 1;
  return edge;
};

/** `end` moved back to the start of the character it cuts, or `end` where it cuts none. */
const tailEdge = (window: Uint8Array, end: number) => {
  let start = end - 1;
  while (end - start <= CONTINUED && continues(window[start])) start -= 1;
  const first = window[start];
  return first !== undefined && lengthFrom(first) > end - start ? start : end;
};

/** The bytes of `window` the lines `cut` names are at, an end that falls inside a character moved to its edge unless that leaves none. */
const bytesOf = (window: Uint8Array, edges: readonly number[], cut: OutputPageCut, cutHead: boolean) => {
  const [first, last] = [edges[cut.from] ?? 0, edges[cut.to] ?? 0];
  const start = cutHead ? headEdge(window, first) : first;
  const end = tailEdge(window, last);
  return start < end ? { start, end } : { start: first, end: last };
};

/**
 * The page a read answers out of the window of bytes it took (`outputWindowOf`).
 * @param window The bytes read.
 * @param at Where in the stream the window starts.
 * @param kept The position of the first byte the stream still kept when it was read, and of its end.
 * @param ask What the read asks.
 */
export const outputPageIn = (window: Uint8Array, at: number, kept: OutputKept, ask: OutputPageAsk) => {
  const { first, size } = kept;
  const back = ask.from === undefined;
  const edges = edgesOf(window);
  const cutTail = at + window.length < size && window.at(-1) !== LINE_END;
  const atFirst = at === first;
  const cut = outputPageCut({ held: edges.length - 1, back, cutHead: !atFirst, cutTail }, ask.lines);
  const { start, end } = bytesOf(window, edges, cut, atFirst ? first > 0 : back);
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(window.subarray(start, end));
  const gone = first > 0 && atFirst && cut.from === 0;
  return { text, from: at + start, to: at + end, size, ...(gone ? { gone } : {}) } satisfies OutputPage;
};

/** Whether `n` is a whole number from `least`. */
const wholeFrom = (n: unknown, least: number) => typeof n === 'number' && Number.isSafeInteger(n) && n >= least;

/**
 * Why a page is refused for what it asks, whatever the stream, or `undefined` for one a stream can be read by.
 * @param ask What the read asks.
 */
export const outputPageRefusal = (ask: OutputPageAsk) => {
  if (ask.from !== undefined && ask.before !== undefined)
    return '`from` and `before` read from two ends: give `from` to read on from a place, or `before` to read back from one.';
  for (const place of ['from', 'before'] as const)
    if (ask[place] !== undefined && !wholeFrom(ask[place], 0))
      return `\`${place}: ${String(ask[place])}\` is no place in a stream: give a byte a page answered, a whole number from 0.`;
  for (const count of ['lines', 'bytes'] as const)
    if (!wholeFrom(ask[count], 1)) return `\`${count}: ${String(ask[count])}\` bounds no page: give a whole number from 1.`;
  return undefined;
};
