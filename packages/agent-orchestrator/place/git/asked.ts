/**
 * What the git place reads of a request before it acts on it: `readable[verb](request)` throws `Malformed`, naming the first field that
 * is not what the verb asks, and returns nothing for a request the verb can read. A request reaches the place typed, and one that is not
 * what its type says is answered unread in these words, never acted on.
 */
import type { PlaceVerb } from '../../src/place/place.ts';

/** A request as it arrived, before its fields are read. */
type Request = Readonly<Record<string, unknown>>;

/** A request the place cannot read: its message is what the verb's unread outcome says. */
export class Malformed extends Error {}

/** How a field that is not what was asked is said: its value, or that it is missing. */
const said = (value: unknown) => JSON.stringify(value) ?? 'missing';

/** Refuses a `key` of `request` that is no string. */
function text(request: Request, key: string) {
  if (typeof request[key] !== 'string') throw new Malformed(`the request's \`${key}\` is ${said(request[key])}, where a string is asked`);
}

/** Refuses a `key` of `request` that is no list of strings. */
function texts(request: Request, key: string) {
  const value = request[key];
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string'))
    throw new Malformed(`the request's \`${key}\` is ${said(value)}, where a list of strings is asked`);
}

/** Refuses a `key` of `request` that is no boolean. */
function flag(request: Request, key: string) {
  if (typeof request[key] !== 'boolean') throw new Malformed(`the request's \`${key}\` is ${said(request[key])}, where a boolean is asked`);
}

/** Whether `value` is what `standing` was last told of a branch: `{ tip, pastBase }`, a string or null and a boolean or null. */
const isKnown = (value: unknown) => {
  if (typeof value !== 'object' || value === null) return false;
  const { tip, pastBase } = value as Record<string, unknown>;
  return (typeof tip === 'string' || tip === null) && (typeof pastBase === 'boolean' || pastBase === null);
};

/** Refuses `branches` of `request` that is no list, and the first of them that is no branch `standing` can read. */
function branches(request: Request) {
  const value = request.branches;
  if (!Array.isArray(value)) throw new Malformed(`the request's \`branches\` is ${said(value)}, where a list of branches is asked`);
  value.forEach((b: unknown, i) => {
    const one = (b ?? {}) as Record<string, unknown>;
    const { tip, known } = one;
    const wellFormed =
      typeof one.branch === 'string' &&
      typeof one.baseRef === 'string' &&
      (tip === undefined || typeof tip === 'string') &&
      (known === undefined || isKnown(known));
    if (!wellFormed)
      throw new Malformed(
        `the request's \`branches[${i}]\` is ${JSON.stringify(b)}, where { branch, tip?, baseRef, known?: { tip, pastBase } } is asked`,
      );
  });
}

/** Refuses `trials` of `request` that is no list of pairs, each a string `onto` and `branch`. */
function pairs(request: Request) {
  const value = request.trials;
  const valid =
    Array.isArray(value) &&
    value.every((p: unknown) => {
      const one = (p ?? {}) as Record<string, unknown>;
      return typeof p === 'object' && typeof one.onto === 'string' && typeof one.branch === 'string';
    });
  if (!valid) throw new Malformed(`the request's \`trials\` is ${said(value)}, where a list of { onto, branch } is asked`);
}

/** Refuses a `given` of `request` that is there and is no `{ from, to }` of strings. */
function given(request: Request) {
  const value = request.given;
  if (value === undefined) return;
  const one = (value ?? {}) as Record<string, unknown>;
  if (typeof value !== 'object' || value === null || typeof one.from !== 'string' || typeof one.to !== 'string')
    throw new Malformed(`the request's \`given\` is ${said(value)}, where { from, to } of strings, or nothing, is asked`);
}

/** Refuses an `again` of `request` that is there and is not true. */
function again(request: Request) {
  if (request.again !== undefined && request.again !== true)
    throw new Malformed(`the request's \`again\` is ${said(request.again)}, where true, or nothing, is asked`);
}

/** Refuses a `most` of `request` that is neither a whole number from 0 nor null. */
function most(request: Request) {
  const value = request.most;
  if (value !== null && !(typeof value === 'number' && Number.isInteger(value) && value >= 0))
    throw new Malformed(`the request's \`most\` is ${said(value)}, where a whole number from 0, or null, is asked`);
}

/** `check` of each of `keys`, in order. */
const each =
  (check: (request: Request, key: string) => void, ...keys: string[]) =>
  (request: Request) =>
    keys.forEach((key) => check(request, key));

/** Refuses a `key` of `request` that is neither a string nor null. */
function textOrNull(request: Request, key: string) {
  if (request[key] !== null && typeof request[key] !== 'string')
    throw new Malformed(`the request's \`${key}\` is ${said(request[key])}, where a string or null is asked`);
}

/** Refuses a `key` of `request` that is no whole number from 0. */
function whole(request: Request, key: string) {
  const value = request[key];
  if (!(typeof value === 'number' && Number.isInteger(value) && value >= 0))
    throw new Malformed(`the request's \`${key}\` is ${said(value)}, where a whole number from 0 is asked`);
}

/** What each verb reads of its request, in the order it names what it cannot read. */
const READS: { readonly [V in PlaceVerb]: readonly ((request: Request) => void)[] } = {
  root: [each(text, 'dir')],
  open: [each(text, 'root'), each(flag, 'isolate')],
  follow: [each(text, 'repo')],
  locate: [each(text, 'repo'), each(textOrNull, 'ref')],
  fetch: [each(text, 'repo')],
  make: [each(text, 'repo', 'at', 'run', 'leaf', 'from'), each(texts, 'also'), given, again],
  beside: [each(text, 'workspace'), each(textOrNull, 'run')],
  handoff: [each(text, 'workspace', 'step', 'why'), each(textOrNull, 'run')],
  read: [each(text, 'repo'), each(texts, 'at', 'paths'), most],
  report: [each(text, 'repo', 'baseRef', 'onto'), each(texts, 'branches', 'diffOf', 'atBase')],
  changed: [each(text, 'repo', 'onto', 'branch')],
  list: [each(text, 'repo', 'commit'), each(textOrNull, 'path', 'match'), each(whole, 'skip', 'most')],
  search: [
    each(text, 'repo', 'commit', 'pattern'),
    each(flag, 'fixed', 'ignoreCase'),
    each(textOrNull, 'match'),
    each(whole, 'skip', 'most'),
  ],
  log: [each(text, 'repo', 'commit'), each(textOrNull, 'path'), each(whole, 'skip', 'most')],
  standing: [each(text, 'repo', 'base'), branches],
  trial: [each(text, 'repo'), pairs],
  inventory: [each(text, 'repo', 'under', 'run', 'base')],
  remove: [each(text, 'repo'), each(texts, 'workspaces', 'branches')],
  export: [each(text, 'repo', 'tag', 'into')],
  seal: [each(text, 'tree')],
  clone: [each(text, 'url', 'into')],
  snapshot: [each(text, 'url', 'into'), each(textOrNull, 'ref')],
  init: [each(text, 'dir')],
};

/** Throws `Malformed` for a `request` that `verb` cannot read. */
export function readable(verb: PlaceVerb, request: object) {
  for (const read of READS[verb]) read(request as Request);
}
