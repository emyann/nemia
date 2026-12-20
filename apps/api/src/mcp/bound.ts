/**
 * What an answer of the MCP port may be for a host to read it (`answerFit`, proved by `contracts/answer-fit.contract.ts`): the bound on
 * an answer's characters (`ANSWER_BOUND`), the text and any `structuredContent`'s JSON counted together, under the 50,000 characters
 * past which a host saves a tool's result to a file in place of reading it; the page a list is asked for where its call gives none
 * (`PORT_PAGE`, `objects`', whose tools' words say it); how an answer past the bound that no smaller page can bring under it is sent in
 * parts (`answerPartOf`, proved by `contracts/answer-part.contract.ts`: each part's note, its token, its digest), which also names the
 * narrowings the read takes (`narrowingOf`, its keys in `objects`' `READS`), never a cut answer; and what it says of a write whose
 * answer is past the bound (`writtenPastTheBound`): that it was done, never an error. Pure.
 */
import { createHash } from 'node:crypto';
import { RESOURCE_PLURALS } from 'objects';
import { opensPair } from './pair.ts';
import type { AnswerFitOf } from '../../contracts/answer-fit.contract.ts';
import type { AnswerPartOf } from '../../contracts/answer-part.contract.ts';

export { PAGE_MOST } from './page.ts';
export { PORT_PAGE } from 'objects';

/** The most characters an answer of the port holds: under the 50,000 past which a host saves a result to a file, with margin. */
export const ANSWER_BOUND = 40_000;

/**
 * What the port does with an answer of `size` characters against `bound`, asked as a page of `limit` (null where it is no page): answer
 * it within the bound; past it, ask again for a page half as long where the page holds more than one; send it in parts otherwise.
 * @param size The answer's length, in characters.
 * @param bound The most the port answers at once, in characters.
 * @param limit The page's limit the call was asked with, null where it is no page.
 */
export const answerFit: AnswerFitOf = (size, bound, limit) => {
  if (size <= bound) return { kind: 'answer' };
  if (limit === null || limit <= 1) return { kind: 'parts' };
  const half = limit / 2;
  return { kind: 'smaller', limit: Math.floor(half) };
};

/** The keys a call can narrow an answer by, where its tool takes them and its endpoint names none of its own in `READS`. */
const NARROWING = ['labelSelector', 'fieldSelector', 'limit', 'fields'];

/** The keys that count what a read answers: a list's page, a cursor's events, a log's lines, a body's characters. */
const COUNTS = ['limit', 'last', 'tail', 'bodyLimit'];

/**
 * Whether `key`, sent as `value`, already asks the least of its read: a count of 1, or a list of fields or diffs that names none. A
 * refusal never asks a call to narrow by it again.
 */
const atNarrowest = (key: string, value: unknown) =>
  COUNTS.includes(key) ? String(value) === '1' : (key === 'fields' || key === 'diffs') && value === '';

/**
 * The keys a refusal of a read names to narrow it: the read's own (`narrow`, its entry in `READS`), or, for an endpoint that names none,
 * those of `NARROWING` its query takes (`queryKeys`); less each the call already `sent` at its narrowest.
 * @param narrow The read's own narrowing keys, its entry in READS, or undefined where it names none.
 * @param queryKeys The keys the endpoint's query takes.
 * @param sent The arguments the call was sent with.
 */
export const narrowingOf = (narrow: readonly string[] | undefined, queryKeys: readonly string[], sent: Readonly<Record<string, unknown>>) =>
  (narrow ?? NARROWING.filter((key) => queryKeys.includes(key))).filter((key) => !(key in sent && atNarrowest(key, sent[key])));

/** The characters kept back in every part for its note: the note is never longer, so a part's size stays within `ANSWER_BOUND`. */
export const PART_NOTE_ROOM = 1_000;

/** The key of a read tool's input that names the part of a long answer to read. */
export const ANSWER_PART_KEY = 'answerPart';

/** Whether a part of `text` may end at `to`: at the text's end, or after a unit that opens no pair. */
const endsAPart = (text: string, to: number) => to === text.length || !opensPair(text.charAt(to - 1));

/**
 * Where the part of `text` that starts at `from` ends, holding at most `room` characters and never splitting a pair, and where the
 * next starts; refused where `from` starts no part.
 * @param text The answer's whole text.
 * @param room The most characters a part holds.
 * @param from Where the part starts.
 */
export const answerPartOf: AnswerPartOf = (text, room, from) => {
  if (!(Number.isInteger(from) && from >= 0 && from < text.length)) return { kind: 'refused' };
  const end = from + room < text.length ? from + room : text.length;
  const to = endsAPart(text, end) ? end : end - 1;
  return { kind: 'part', to, next: to < text.length ? to : null };
};

/**
 * The first 16 hex characters of the sha256 of `text`: what tells a part of an answer that the answer is the one it was cut from.
 * @param text The answer's whole text.
 */
export const answerDigestOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

/**
 * The token that names the part starting at `from` of the answer whose digest is `digest`.
 * @param from Where the part starts.
 * @param digest The answer's digest (`answerDigestOf`).
 */
export const partTokenOf = (from: number, digest: string) => `${from}.${digest}`;

/**
 * The part a token names, or none where it is no token this port wrote.
 * @param token The `answerPart` a call gave.
 */
export const partTokenRead = (token: string) => {
  const found = /^(\d{1,12})\.([0-9a-f]{16})$/.exec(token);
  return found === null ? undefined : { from: Number(found[1]), digest: found[2] ?? '' };
};

/**
 * The note that opens a part of a long answer: which characters it holds, of how many, the call that reads the next, the count the call
 * must be given again where the port halved a page, and the keys that narrow the read instead.
 * @param tool The tool's name.
 * @param size The answer's whole length, in characters.
 * @param from Where the part starts.
 * @param to Where the part ends, exclusive.
 * @param next The token of the next part, none where this is the last.
 * @param counted The count key and value the read was answered with where the port halved a page, none otherwise.
 * @param keys The keys that narrow the read (narrowingOf), empty where none does.
 */
export const partNote = (
  tool: string,
  size: number,
  from: number,
  to: number,
  next: string | undefined,
  counted: { readonly key: string; readonly value: unknown } | undefined,
  keys: readonly string[],
) => {
  const held = `${tool} answered ${size} characters of text, too long to send at once (this port sends ${ANSWER_BOUND}, its text and structured content together): this part holds characters ${from} to ${to} of them`;
  const more =
    next === undefined
      ? 'This is the last part.'
      : `Read the next part: call ${tool} again with the same arguments${counted === undefined ? '' : `, ${counted.key} ${String(counted.value)}`} and ${ANSWER_PART_KEY} ${next}.`;
  const narrow = keys.length > 0 ? ` Or read less: give ${keys.slice(0, 8).join(', ')}.` : '';
  return `${held}. ${more}${narrow}`.slice(0, PART_NOTE_ROOM);
};

/**
 * The words of the refusal of a call whose `answerPart` was cut from an answer that has since changed: how to read it again from its start.
 * @param tool The tool's name.
 */
export const answerChanged = (tool: string) =>
  `${tool}'s answer changed since that part was read: call ${tool} again with the same arguments and no ${ANSWER_PART_KEY}, which answers its first part.`;

/**
 * The words of the refusal of an `answerPart` that names no part of the answer.
 * @param tool The tool's name.
 */
export const unknownPart = (tool: string) =>
  `${tool} was given an ${ANSWER_PART_KEY} that names no part of its answer: call it again with the same arguments and no ${ANSWER_PART_KEY}, which answers its first part and names the next.`;

/**
 * The words of the refusal of a write given an `answerPart`, which is sent to nothing: a part is asked of a read or a dry run, and a
 * write sent for one would write again.
 * @param tool The tool's name.
 */
export const partOfAWrite = (tool: string) =>
  `${tool} was not called: ${ANSWER_PART_KEY} reads a part of a long answer, and this call would write. Give the dry run's dryRun with it, or leave it out to write.`;

/** What a write past the bound names of what it wrote, read off its answer's JSON: its kind, name, namespace and revision, where held. */
const writtenOf = (answer: unknown) => {
  const object =
    typeof answer === 'object' && answer !== null && !Array.isArray(answer) ? (answer as Readonly<Record<string, unknown>>) : {};
  const metadata =
    typeof object.metadata === 'object' && object.metadata !== null ? (object.metadata as Readonly<Record<string, unknown>>) : {};
  const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined);
  return {
    kind: text(object.kind),
    name: text(metadata.name),
    namespace: text(metadata.namespace),
    resourceVersion: text(metadata.resourceVersion),
  };
};

/**
 * What the port answers for a write (`tool`, a call whose method is no GET) whose answer of `size` characters is past `bound`: never an
 * error, since the write happened and is never sent again. Its text says that it was written, what it wrote (its kind, name, namespace
 * and revision, where `answer` holds them) and the read that answers it whole (`get`, by the kind's plural); its structured content
 * holds those fields alone.
 * @param tool The tool's name.
 * @param size The answer's length, in characters.
 * @param bound The most the port answers at once, in characters.
 * @param answer The write's answer, as its JSON reads; undefined where it is not JSON.
 */
export const writtenPastTheBound = (tool: string, size: number, bound: number, answer: unknown) => {
  const { kind, name, namespace, resourceVersion } = writtenOf(answer);
  const plural = kind === undefined ? undefined : (RESOURCE_PLURALS as Readonly<Record<string, string | undefined>>)[kind];
  const what = [kind, namespace === undefined ? name : name && `${namespace}/${name}`].filter(Boolean).join(' ');
  const at = resourceVersion === undefined ? '' : ` at resourceVersion ${resourceVersion}`;
  const read =
    plural !== undefined && name !== undefined
      ? `get with resource ${plural}, name ${name}${namespace === undefined ? '' : `, namespace ${namespace}`}`
      : 'the tool that reads what it wrote';
  const written = Object.fromEntries(Object.entries({ kind, name, namespace, resourceVersion }).filter(([, v]) => v !== undefined));
  return {
    text: `${tool} was done${what === '' ? '' : `: ${what} written${at}`}. Its answer, ${size} characters, is past the ${bound} this port answers at once, so it is left out: read it whole with ${read}.`,
    written: { written: true, ...written },
  };
};
