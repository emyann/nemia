/**
 * A proposal of before titles made new (the Proposal door's migration, `proposal.store.ts`): its `spec.why`, the reason it was proposed
 * with, becomes a `spec.title` and a `spec.body`, and a record that gave no reason is titled by what it changes. Pure: the door writes
 * what it answers. A title made here is held to no most, since an old reason's first sentence may be long.
 */
import type { WhyTitledOf } from '../../contracts/proposal-why-titled.contract.ts';

/** The lesser of two positions. */
const lesser = (a: number, b: number) => (a < b ? a : b);

/** Where `mark` first is in `text`, or the text's length where it is not. */
const at = (text: string, mark: string) => {
  const i = text.indexOf(mark);
  return i < 0 ? text.length : i;
};

/** Where the first line of `text` ends: its first line break of either kind, or its length. */
const lineEnd = (text: string) => lesser(at(text, '\n'), at(text, '\r'));

/** Where the first stop of a sentence is in `text`: a `.`, `!` or `?` followed by a space, or the text's length. */
const stopAt = (text: string) => lesser(lesser(at(text, '. '), at(text, '! ')), at(text, '? '));

/** Whether the reason `text` ends its first sentence at a stop, before any line break. */
const endsAtStop = (text: string) => stopAt(text) < lineEnd(text);

/** Whether the reason `text` ends its first sentence at a line break, no stop before it. */
const endsAtLine = (text: string) => lineEnd(text) <= stopAt(text) && lineEnd(text) < text.length;

/** What follows the first sentence of `text`, untrimmed. */
const restOf = (text: string) => (endsAtStop(text) ? text.slice(stopAt(text) + 1) : endsAtLine(text) ? text.slice(lineEnd(text) + 1) : '');

/** The title of the trimmed reason `text`: its first sentence, or its first line, or itself. */
const titleOf = (text: string) =>
  endsAtStop(text) ? text.slice(0, stopAt(text) + 1) : endsAtLine(text) ? text.slice(0, lineEnd(text)).trimEnd() : text;

/**
 * An old reason read as a title and a body: its first sentence (to its first stop, or its first line) is the title, the rest trimmed the
 * body, absent where nothing is left.
 *
 * @param why The reason, not blank.
 */
export const whyTitled: WhyTitledOf = (why) => {
  const text = why.trim();
  const rest = restOf(text).trim();
  return { title: titleOf(text), body: rest === '' ? undefined : rest };
};

/** What a verb is called in a title. */
const VERB_WORD = { create: 'Add', update: 'Change', delete: 'Remove' } as const;

/** A record's object read as far as a title needs: its kind, name, verb and version. */
type Carried = {
  readonly kind?: unknown;
  readonly metadata?: { readonly name?: unknown; readonly resourceVersion?: unknown };
  readonly verb?: unknown;
};

/** One object of a record said as "<Add|Change|Remove> <Kind> <name>". */
function objectSaid(object: Carried) {
  const verb =
    object.verb === 'create' || object.verb === 'update' || object.verb === 'delete'
      ? object.verb
      : typeof object.metadata?.resourceVersion === 'string' && object.metadata.resourceVersion !== ''
        ? 'update'
        : 'create';
  return `${VERB_WORD[verb]} ${String(object.kind)} ${String(object.metadata?.name)}`;
}

/** The title of a record that gave no reason: what it changes, each object said, joined by ", ". */
function titleOfObjects(objects: unknown) {
  const said = Array.isArray(objects) ? objects.filter((o) => typeof o === 'object' && o !== null).map(objectSaid) : [];
  return said.length === 0 ? 'Change nothing' : said.join(', ');
}

/**
 * A stored proposal of before titles, rewritten: `spec.why` gone, its first sentence `spec.title` and the rest `spec.body`; a record
 * with no reason titled by its objects. Undefined where the record is not a proposal's or already carries a title, which is left alone.
 *
 * @param raw The record's JSON as it is stored.
 */
export function proposalRewritten(raw: unknown) {
  if (typeof raw !== 'object' || raw === null || !('spec' in raw)) return undefined;
  const spec = raw.spec;
  if (typeof spec !== 'object' || spec === null || ('title' in spec && typeof spec.title === 'string')) return undefined;
  const { why, ...rest } = spec as { why?: unknown } & Record<string, unknown>;
  const made =
    typeof why === 'string' && why.trim() !== ''
      ? whyTitled(why)
      : { title: titleOfObjects('objects' in rest ? rest.objects : undefined), body: undefined };
  const first = made.title.charAt(0).toUpperCase() + made.title.slice(1);
  const title = typeof why === 'string' && why.trim() !== '' ? made.title : first;
  return { ...raw, spec: { ...rest, title, ...(made.body === undefined ? {} : { body: made.body }) } };
}
