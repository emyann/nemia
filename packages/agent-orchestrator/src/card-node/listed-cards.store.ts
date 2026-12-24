/**
 * The cards a step lists, read against the store: the run's own card and the files an item names on it (`ownCardOf`, `filesNamed`), the
 * labels an item gives its card (`labelsTaken`), and, before a person sees the gate, why each listed card its factory would not take is
 * refused (`cardsRefused`), which `readAsks` keeps on the step's record. The card node (`card-node.verb.ts`) asks the same of each card
 * again when it carries the list out, since the factory and the run's card can change in between. What an item is as data is judged
 * without the store, by `changesRefusals`.
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE } from 'objects';
import { CardDoor, type CardDoorShape } from '../cards/cards.store.ts';
import { changeFields, changesOf, type ChangeItem } from '../changes/index.ts';
import type { Closeout } from '../closeout/index.ts';
import { labelValuesJudged } from '../factory/door/factories.store.ts';
import { CardName } from '../inbox/inbox.model.ts';
import { parseInboxCard, type InboxCard } from '../inbox/index.ts';
import { inheritedLabels, parseLabelEdits, type Labels } from '../labels/labels.ts';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';

/** The files a card carries, each its name in the card and the File it names. */
export type CardFiles = NonNullable<InboxCard['files']>;

/** The run's own card as the pass read it, its name and the files it carries: undefined for a run started from no card. */
export type OwnCard = { card: string; files: CardFiles } | undefined;

/**
 * `labels` after the edits of `edits`, each taken with overwrite since the workflow's author wrote it; checked at load.
 * @param labels The labels the card holds.
 * @param edits The label edits, as `key=value` or `key-`.
 */
export const relabelled = (labels: Labels, edits: readonly string[]) => {
  const parsed = parseLabelEdits(edits);
  return inheritedLabels({ parents: [], card: labels, edits: 'edits' in parsed ? parsed.edits : [] }).labels;
};

/**
 * The card name read as one, or undefined for a name no card has.
 * @param name The name, as the list or the run gives it.
 */
export const cardNameOf = (name: string) => {
  try {
    return CardName.read(name);
  } catch {
    return undefined;
  }
};

/**
 * The text of the card `name` read as a card, or undefined where the text does not read.
 * @param name The card's name.
 * @param text The card's text.
 */
export const parsed = (name: string, text: string) => {
  try {
    return parseInboxCard(`${name}.md`, text);
  } catch {
    return undefined;
  }
};

/** The card `name` as the inbox holds it now: undefined where there is none, or it does not read. */
const cardNow = Effect.fnUntraced(function* (door: CardDoorShape, name: string) {
  const card$ = cardNameOf(name);
  const text = card$ === undefined ? null : yield* Effect.orElseSucceed(door.cards.read(card$), () => null);
  return text === null ? undefined : parsed(name, text);
});

/**
 * The card as it stands, where it is a card of the run's own namespace (its factory): the only cards a list may patch or remove.
 * @param at$ The card as it was read, or undefined where none was.
 * @param namespace The run's namespace.
 */
export const cardInNamespace = (at$: { card: InboxCard | undefined } | undefined, namespace: string) =>
  at$?.card !== undefined && (at$.card.factory ?? DEFAULT_NAMESPACE) === namespace ? at$.card : undefined;

/**
 * The files an item names, each read on the run's own card by its name there, or why one cannot be: a name the run's card does not
 * carry, or any name in a run started from no card. A card of a list carries a File by reference, never another copy of its bytes.
 * @param item The item of the list.
 * @param own The run's own card, undefined for a run started from no card.
 */
export const filesNamed = (item: ChangeItem, own: OwnCard) => {
  const files: { name: string; file: string }[] = [];
  for (const name of item.files) {
    if (own === undefined)
      return `its \`files\` names \`${name}\`, and this run was started from no card: a card of the list carries only files of the run's card, so this one carries none; give the file to its card by hand (nemia inbox attach <card> <path>)`;
    const held = own.files.find((f) => f.name === name);
    if (held === undefined)
      return `its \`files\` names \`${name}\`, which the run's card ${own.card} does not carry: a card of the list carries only the files of the run's card, as nemia get cards/${own.card} lists them; give it to the card by hand (nemia inbox attach <card> <path>)`;
    files.push({ name: held.name, file: held.file });
  }
  return files satisfies CardFiles;
};

/**
 * The run's own card as it stands, read once for a list that names a file: its files none where the card is gone or does not read.
 * @param door The Card door.
 * @param run The run the list is of.
 */
export const ownCardOf = Effect.fnUntraced(function* (door: CardDoorShape, run: Run) {
  const name = run.from?.inbox;
  if (name === undefined) return undefined;
  const own: OwnCard = { card: name, files: (yield* cardNow(door, name))?.files ?? [] };
  return own;
});

/**
 * Refuses `Invalid` a label the item gives its card with a value the run's factory does not take (`labelValuesJudged`): of a card to file
 * its whole map, of one to edit what the edits change, never a value that stands on it, as `nemia label` judges them.
 * @param run The run the list is of, whose factory its cards are of.
 * @param item The item of the list.
 * @param held The labels the card holds now: none for a card to file.
 * @param notDone What was not done, or what to do, said at the end of the refusal.
 */
export const labelsTaken = (run: Run, item: ChangeItem, held: Labels, notDone: string) =>
  labelValuesJudged(
    run.factory,
    Object.fromEntries(Object.entries(relabelled(held, item.labels)).filter(([key, value]) => held[key] !== value)),
    notDone,
  );

/** What a step whose list is refused does next. */
const MEND = 'Mend the field and sign off again.';

/** Why the factory or the run's card would refuse one listed card now, in words that name the fix, or null. */
const cardRefused = Effect.fnUntraced(function* (door: CardDoorShape, run: Run, item: ChangeItem, own: OwnCard) {
  const files = filesNamed(item, own);
  if (typeof files === 'string') return `${files}. ${MEND}`;
  const card =
    item.action === 'patch' ? cardInNamespace({ card: yield* cardNow(door, item.name) }, run.factory ?? DEFAULT_NAMESPACE) : undefined;
  const taken = yield* Effect.result(labelsTaken(run, item, card?.labels ?? {}, MEND));
  return taken._tag === 'Failure' ? taken.failure.message : null;
});

/**
 * Why the store refuses each card a step lists to file or edit that it refuses, by its field and its name, in words that name the fix: a
 * label value the run's factory does not take, or a file the run's own card does not carry. None for a list that does not decode, which
 * `changesRefusals` says, and nothing read for a step that lists no such card.
 * @param run The run the step is of.
 * @param step The step that signed off.
 * @param said The step's closeout, or undefined where it has none.
 */
export const cardsRefused = Effect.fnUntraced(function* (run: Run, step: StepSpec, said: Closeout | undefined) {
  const refused: Record<string, string> = {};
  const listed = changeFields(step).flatMap((field) => {
    const items = changesOf(said?.output?.[field]);
    if (!Array.isArray(items)) return [];
    return items.flatMap((item) => (item.kind === 'Card' && item.action !== 'delete' ? [{ field, item }] : []));
  });
  if (!listed.length) return refused;
  const door = yield* CardDoor;
  const own = listed.some(({ item }) => item.files.length > 0) ? yield* ownCardOf(door, run) : undefined;
  for (const { field, item } of listed) {
    const why = yield* cardRefused(door, run, item, own);
    if (why !== null) refused[`${field}[${item.name}]`] = `\`${field}\` lists the card ${item.name}, which cannot be carried out: ${why}`;
  }
  return refused;
});
