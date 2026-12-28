/**
 * The objects of a proposal being made, each sent as `edits` made the whole object it means (`objectsWhole`), before anything else judges
 * them: the definition read as it is now, at the version the caller read, the edits made in their order on its texts (`textEdited`), and
 * the texts read back as its spec (`specOfTexts`). So every later check, the stored proposal, its diff and its undo see an ordinary
 * object. An edit is refused, and the proposal with it, where it cannot be made or where what it changes is nothing the object reads.
 */
import { isDeepStrictEqual } from 'node:util';
import { Effect, Result } from 'effect';
import {
  type CauseCode,
  type DefinitionEdit,
  EDITABLE_KINDS,
  type EditableKind,
  type ProposedChange,
  type ProposedObject,
  RESOURCE_PLURALS,
  type StatusDetails,
} from 'objects';
import type { EditRefusal } from '../../contracts/definition-edit.contract.ts';
import { readAgainFixes } from '../fixes/index.ts';
import { Invalid } from '../refusal/refusal.ts';
import { AGENTS_FOLDER } from '../step/step.ts';
import { tried } from '../runtime-client.ts';
import { currentOf, thereRefusal, type ProposalPlace } from './current.verb.ts';
import { textEdited, textNamed } from './edit.ts';
import { keysUncarried, saysSame, settingsUnkept, specOfTexts, textsNow, type DefinitionTexts } from './texts.verb.ts';

/** The most of an edit's old words a refusal quotes. */
const QUOTED = 80;

/** What names the definition edited in a refusal: its kind, its name, its factory. */
type Edited = { readonly kind: ProposedObject['kind']; readonly name: string; readonly factory: string };

/** The refusal of an edit of `of`, or of its edits as a whole: its cause at `field` under the object, its words and its ways out. */
const refused = (of: Edited, field: string, reason: CauseCode, message: string, remedies: StatusDetails['remedies'] = []) =>
  new Invalid({
    details: {
      kind: 'Proposal',
      causes: [{ reason, field: `spec.objects[${of.kind}/${of.name}].${field}` }],
      ...(remedies.length > 0 && { remedies }),
    },
    message: `${of.kind} ${of.name}: ${message} Nothing was proposed.`,
  });

/** Whether a proposal changes `kind` by edits. */
const isEditable = (kind: ProposedObject['kind']): kind is EditableKind => (EDITABLE_KINDS as readonly string[]).includes(kind);

/** Why `object`, of a kind edits change, cannot be sent as `edits`, whatever they say, or undefined where it can. */
const shapeRefusal = (of: Edited, object: ProposedChange, edits: readonly DefinitionEdit[]) => {
  if (object.spec !== undefined) return refused(of, 'edits', 'FieldValueInvalid', 'it carries a spec and edits: send one of the two.');
  if (object.verb !== undefined && object.verb !== 'update')
    return refused(of, 'verb', 'FieldValueInvalid', `edits change what is there, and it says verb ${object.verb}: leave verb out.`);
  if (edits.length === 0) return refused(of, 'edits', 'FieldValueRequired', 'its edits are empty: give one at least, or its spec.');
  if (object.metadata.resourceVersion === undefined)
    return refused(
      of,
      'metadata.resourceVersion',
      'FieldValueRequired',
      'edits carry the resourceVersion the text was read at, as a search of the definitions and a read of the object say it: give it.',
      readAgainFixes(RESOURCE_PLURALS[of.kind], of.name, of.factory),
    );
  return undefined;
};

/** The text an edit names, as a refusal says it. */
const placeOf = ({ step, file }: Pick<DefinitionEdit, 'step' | 'file'>) =>
  step !== undefined ? `the step ${step}` : file !== undefined ? `the file ${file}` : 'its page';

/** What each refusal of `textEdited` is said as: its cause and its words, ending on the fix. */
const EDIT_REFUSED = {
  empty: { reason: 'FieldValueRequired', says: () => 'its old text is empty: give the words to replace, as they stand.' },
  absent: {
    reason: 'FieldValueNotFound',
    says: (old, place) => `${old} does not stand in ${place}: read the text again and give the words exactly, line breaks and spaces too.`,
  },
  repeated: {
    reason: 'FieldValueDuplicate',
    says: (old, place) => `${old} stands more than once in ${place}: lengthen old with the words around it until it stands there once.`,
  },
} as const satisfies Readonly<Record<EditRefusal, { reason: CauseCode; says: (old: string, place: string) => string }>>;

/** `old` as a refusal quotes it: its start, on one line. */
const quoted = (old: string) => `${JSON.stringify(old.slice(0, QUOTED))}${old.length > QUOTED ? '…' : ''}`;

/** Why no text of `now` is the one `edit` names: both a step and a file, a step of what has none, or none by that name. */
const unnamed = (of: Edited, edit: DefinitionEdit, at: string, now: DefinitionTexts) => {
  if (edit.step !== undefined && edit.file !== undefined)
    return refused(of, at, 'FieldValueInvalid', 'an edit names a step or a file, not both: make two edits of it.');
  if (edit.step !== undefined && of.kind !== 'Workflow')
    return refused(of, `${at}.step`, 'FieldValueInvalid', `a ${of.kind} has no steps: leave step out for its page, or name a file.`);
  const key = edit.step !== undefined ? 'step' : 'file';
  const names = now.texts.flatMap((t) => t[key] ?? []);
  const field = edit.step === undefined && edit.file === undefined ? at : `${at}.${key}`;
  const there = names.length === 0 ? `it has no ${key}` : `its ${key}s are ${names.join(', ')}`;
  return refused(
    of,
    field,
    'FieldValueNotFound',
    `${placeOf(edit)} is not there: ${there}; with neither step nor file, an edit is of its page.`,
  );
};

/**
 * The part of the spec the text at `at` says: a Workflow's text alone, another definition's texts together; none where it does not read.
 */
const reading = (kind: EditableKind, name: string, now: DefinitionTexts, at: number) =>
  Effect.map(
    Effect.result(tried(() => specOfTexts(kind, name, kind === 'Workflow' ? { ...now, texts: now.texts.slice(at, at + 1) } : now))),
    Result.getOrUndefined,
  );

/** The first key of a page's frontmatter that differs between `was` and `is` and that no spec carries, none where the page is no other. */
const lostKey = (kind: EditableKind, was: string, is: string) => {
  const [before, after] = [keysUncarried(kind, was), keysUncarried(kind, is)] as const;
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].find((key) => !isDeepStrictEqual(before[key], after[key]));
};

/** The text of a definition's page, empty where it has none. */
const pageOf = ({ texts }: DefinitionTexts) => texts[textNamed(texts, {})]?.text ?? '';

/** The first key of the page `is` a write of the spec over `was`, the page there now, would not leave as it says; none where all are. */
const lostKeyOf = (kind: EditableKind, was: string, is: string) =>
  lostKey(kind, was, is) ?? (kind === 'Workflow' && settingsUnkept(was, is) ? 'settings' : undefined);

/** `now` with `edit`, the `index`th of its object's, made. */
const editMade = Effect.fnUntraced(function* (
  of: Edited & { kind: EditableKind },
  now: DefinitionTexts,
  edit: DefinitionEdit,
  index: number,
) {
  const field = `edits[${index}]`;
  const at = textNamed(now.texts, edit);
  const held = now.texts[at];
  if (held === undefined || (edit.step !== undefined && edit.file !== undefined)) return yield* Effect.fail(unnamed(of, edit, field, now));
  const made = textEdited(held.text, edit.old, edit.new);
  if (made.kind === 'refused') {
    const { reason, says } = EDIT_REFUSED[made.reason];
    return yield* Effect.fail(refused(of, `${field}.old`, reason, says(quoted(edit.old), placeOf(edit))));
  }
  const next = { ...now, texts: now.texts.map((text, i) => (i === at ? { ...held, text: made.text } : text)) } satisfies DefinitionTexts;
  const [was, is] = [yield* reading(of.kind, of.name, now, at), yield* reading(of.kind, of.name, next, at)];
  const read = was !== undefined && is !== undefined;
  const lost = read && edit.step === undefined && edit.file === undefined ? lostKey(of.kind, held.text, made.text) : undefined;
  if (lost !== undefined)
    return yield* Effect.fail(
      refused(
        of,
        field,
        'FieldValueInvalid',
        `it changes \`${lost}\`, which a proposal of a ${of.kind} does not carry: take that out of the edit.`,
      ),
    );
  if (read ? isDeepStrictEqual(was, is) : saysSame(held.text, made.text))
    return yield* Effect.fail(
      refused(
        of,
        field,
        'FieldValueInvalid',
        `${quoted(edit.old)} in ${placeOf(edit)} is nothing the object reads, or its new text says the same: leave the edit out.`,
      ),
    );
  return next;
});

/** Each part of its page a Workflow's spec `was`, served now, has and `is` has not, given empty: a write keeps a part it is not given. */
const emptied = (was: object, is: object) =>
  Object.fromEntries(
    Object.entries({ description: null, needs: [], takes: [], handsBack: [], settings: [], body: null }).filter(
      ([part]) => Object.hasOwn(was, part) && !Object.hasOwn(is, part),
    ),
  );

/** `object` as the proposal holds it: its edits made and gone, its spec whole; one with no edits as it is. */
const objectWhole = Effect.fnUntraced(function* (place: ProposalPlace, factory: string, { edits, ...object }: ProposedChange) {
  const { name, namespace } = object.metadata;
  if (edits === undefined || (namespace !== undefined && namespace !== factory)) return object satisfies ProposedObject;
  const { kind } = object;
  const of = { kind, name, factory };
  if (!isEditable(kind))
    return yield* Effect.fail(
      refused(of, 'edits', 'FieldValueNotSupported', `edits change ${EDITABLE_KINDS.join(', ')} alone: send its spec whole.`),
    );
  const shape = shapeRefusal(of, object, edits);
  if (shape !== undefined) return yield* Effect.fail(shape);
  const current = yield* currentOf(place, factory, kind, name);
  const gone = thereRefusal(factory, object, 'update', current);
  if (gone !== undefined) return yield* Effect.fail(gone);
  const now = yield* textsNow(place, factory, kind, name);
  let next = now;
  for (const [index, edit] of edits.entries()) next = yield* editMade({ ...of, kind }, next, edit, index);
  const is = yield* tried(() => specOfTexts(kind, name, next)).pipe(
    Effect.mapError((err) =>
      refused(
        of,
        'edits',
        'FieldValueInvalid',
        `with its edits made it does not read: ${err.message.replaceAll(`${AGENTS_FOLDER}/${name}.md`, 'its page')}`,
      ),
    ),
  );
  const lost = lostKeyOf(kind, pageOf(now), pageOf(next));
  if (lost !== undefined)
    return yield* Effect.fail(
      refused(
        of,
        'edits',
        'FieldValueInvalid',
        `applied, its page would not hold \`${lost}\` as its edits leave it, since a proposal of a ${kind} does not write it: make the edits without it, or ask the person to change that key in the file.`,
      ),
    );
  if (isDeepStrictEqual(current.spec, is))
    return yield* Effect.fail(
      refused(of, 'edits', 'FieldValueInvalid', 'with its edits made it reads as it does now, so they change nothing: leave it out.'),
    );
  const spec = kind === 'Workflow' ? { ...is, ...emptied(Object(current.spec), is) } : is;
  return { ...object, spec } satisfies ProposedObject;
});

/**
 * `objects` as the proposal of `factory` holds them, each sent as edits made whole. Refused: edits of a kind they do not change, beside a
 * spec, under another verb than update, none given or with no version (`Invalid`); nothing at the name (`NotFound`) or a version no longer
 * served (`Conflict`); an edit whose text is not there, whose old words are empty, absent or repeated, or that changes nothing the object
 * reads, and edits after which it no longer reads (`Invalid`, the cause naming the edit). Writes nothing.
 * @param place Where the definitions are read.
 * @param factory The factory the proposal is in.
 * @param objects The objects as the caller sent them.
 */
export const objectsWhole = (place: ProposalPlace, factory: string, objects: readonly ProposedChange[]) =>
  Effect.forEach(objects, (object) => objectWhole(place, factory, object));
