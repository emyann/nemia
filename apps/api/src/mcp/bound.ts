/**
 * What an answer of the MCP port may be for a host to read it (`answerFit`, proved by `contracts/answer-fit.contract.ts`): the bound on
 * an answer's characters (`ANSWER_BOUND`), the text and any `structuredContent`'s JSON counted together, under the 50,000 characters
 * past which a host saves a tool's result to a file in place of reading it; the page a list is asked for where its call gives none
 * (`PORT_PAGE`, `objects`', whose tools' words say it); and what the port says of an answer past the bound that no smaller page can
 * bring under it (`pastTheBound`), which names the narrowings the read takes (`narrowingOf`, its keys in `objects`' `READS`), never a
 * cut answer; and what it says of a write whose answer is past the bound (`writtenPastTheBound`): that it was done, never an error. Pure.
 */
import { RESOURCE_PLURALS } from 'objects';
import type { AnswerFitOf } from '../../contracts/answer-fit.contract.ts';

export { PAGE_MOST } from './page.ts';
export { PORT_PAGE } from 'objects';

/** The most characters an answer of the port holds: under the 50,000 past which a host saves a result to a file, with margin. */
export const ANSWER_BOUND = 40_000;

/**
 * What the port does with an answer of `size` characters against `bound`, asked as a page of `limit` (null where it is no page): answer
 * it within the bound; past it, ask again for a page half as long where the page holds more than one; refuse it otherwise.
 * @param size The answer's length, in characters.
 * @param bound The most the port answers at once, in characters.
 * @param limit The page's limit the call was asked with, null where it is no page.
 */
export const answerFit: AnswerFitOf = (size, bound, limit) => {
  if (size <= bound) return { kind: 'answer' };
  if (limit === null || limit <= 1) return { kind: 'refuse' };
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

/**
 * The words of a refusal of `tool`'s answer of `size` characters, past `bound`: that it is past it, and how to narrow it — the
 * narrowing keys `keys` holds (`narrowingOf`), or, where it holds none, a narrower read of one object.
 * @param tool The tool's name.
 * @param size The answer's length, in characters.
 * @param bound The most the port answers at once, in characters.
 * @param keys The keys that narrow the read (narrowingOf), empty where none does.
 */
export const pastTheBound = (tool: string, size: number, bound: number, keys: readonly string[]) => {
  const how =
    keys.length > 0
      ? `narrow it: give ${keys.join(', ')}${keys.includes('limit') ? ' (a smaller limit, then continue for the next page)' : ''}`
      : 'ask a narrower read of one object: a list tool for the names, then the tool that reads one of them, or a sub-resource of it (a step, a try, its closeout)';
  return `${tool} answered ${size} characters, past the ${bound} this port answers at once, and was not sent: ${how}.`;
};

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
