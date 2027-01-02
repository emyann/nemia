/**
 * The cards a step lists, read against the store: the run's own card and the files an item names on it (`ownCardOf`, `filesNamed`), the
 * labels and the workflow an item gives its card (`labelsTaken`, `workflowTaken`), how a listed card stands now and what `cardActOf` is
 * asked of it (`standing`, `askOf`),
 * and, before a person sees the gate, why each listed card that its factory would not take, or that was written since the step read it,
 * is refused (`cardsRefused`), which `readAsks` keeps on the step's record. The card node (`card-node.verb.ts`) asks the same of each card
 * again when it carries the list out, since the factory, the run's card and the listed card can change in between. What an item is as
 * data is judged without the store, by `changesRefusals`.
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE, type ChangeAction } from 'objects';
import { CardDoor, type CardDoorShape } from '../cards/cards.store.ts';
import { changeFields, changesOf, type ChangeItem } from '../changes/index.ts';
import type { Closeout } from '../closeout/index.ts';
import { factoryOrNone, labelValuesJudged } from '../factory/door/factories.store.ts';
import { unattachedRefusal } from '../factory/factory.ts';
import { CardName } from '../inbox/inbox.model.ts';
import { parseInboxCard, type InboxCard } from '../inbox/index.ts';
import { inheritedLabels, parseLabelEdits, standingLabelRefusal, type Labels } from '../labels/labels.ts';
import type { Run } from '../record/record.ts';
import { Invalid } from '../refusal/refusal.ts';
import { RunDoor } from '../runs/runs.store.ts';
import type { StepSpec } from '../step/step.ts';
import { cardActOf } from './card-act.ts';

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
  const parsed = parseLabelEdits(edits, standingLabelRefusal);
  return inheritedLabels({ parents: [], card: labels, edits: 'edits' in parsed ? parsed.edits : [] }).labels;
};

/**
 * The card name read as one, or undefined for a name no card has.
 * @param name The name, as the list or the run gives it.
 */
const cardNameOf = (name: string) => {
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
const parsed = (name: string, text: string) => {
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

/** What a card of a list stands as now (`standing`). */
type Standing = { card: InboxCard | undefined; filed: boolean; versionNow: string; started: boolean; own: boolean };

/**
 * What the card `name` of the list stands as, read once on this pass: its name as a card's, its text and the card it reads as, its
 * revision and its claim. Undefined for a name no card has.
 * @param door The Card door.
 * @param run The run the list is of, whose own card `own` says.
 * @param name The card's name, as the list gives it.
 */
export const standing = Effect.fnUntraced(function* (door: CardDoorShape, run: Run, name: string) {
  const card$ = cardNameOf(name);
  if (card$ === undefined) return undefined;
  const text = yield* Effect.orElseSucceed(door.cards.read(card$), () => null);
  const card = text === null ? undefined : parsed(name, text);
  const revision = yield* Effect.orElseSucceed(door.cards.revision(card$), () => null);
  const held = (yield* (yield* RunDoor).runs.claims()).get(name) ?? null;
  return {
    card$,
    filed: text !== null,
    card,
    versionNow: String(revision ?? 0),
    started: held !== null && !held.released,
    own: name === run.from?.inbox,
  };
});

/** Whether `held` are the very files of `files`, in their order. */
const sameFiles = (held: CardFiles, files: CardFiles) =>
  held.length === files.length && held.every((h, i) => h.name === files[i]?.name && h.file === files[i]?.file);

/**
 * Whether `card` already reads as the patch of `item` makes it: its body, its labels, its workflow and the files it names, read on the
 * run's own card as `files` (undefined where they could not be).
 */
const readsAsPatched = (card: InboxCard, item: ChangeItem, files: CardFiles | undefined) => {
  const want = relabelled(card.labels ?? {}, item.labels);
  const have = card.labels ?? {};
  const sameLabels = Object.keys(want).length === Object.keys(have).length && Object.entries(want).every(([k, v]) => have[k] === v);
  const sameBody = item.body === null || item.body.trimEnd() === card.body.trimEnd();
  const filesRead = item.files.length === 0 || (files !== undefined && sameFiles(card.files ?? [], files));
  const sameWorkflow = item.workflow === null || item.workflow === card.workflow;
  return sameLabels && sameBody && sameWorkflow && filesRead;
};

/**
 * What `cardActOf` is asked of one card: the item's action, how the card stands now and what the item says.
 * @param verb The item's action.
 * @param at$ The card as `standing` read it, or undefined for a name no card has.
 * @param card That card where a list may write it (`cardInNamespace`), or undefined.
 * @param item The item of the list.
 * @param files The files the item names, read on the run's own card, or undefined where they could not be.
 */
export const askOf = (
  verb: ChangeAction,
  at$: Standing | undefined,
  card: InboxCard | undefined,
  item: ChangeItem,
  files: CardFiles | undefined,
) => ({
  verb,
  there: verb === 'create' ? at$?.filed === true : card !== undefined,
  own: at$?.own === true,
  started: at$?.started === true,
  versionRead: item.resourceVersion ?? '',
  versionNow: at$?.versionNow ?? '',
  reads: verb === 'patch' && card !== undefined && readsAsPatched(card, item, files),
});

/**
 * The words of a card written since the step read it: the version the item gives and the one the card stands at.
 * @param item The item of the list.
 * @param versionNow The version the card stands at now.
 */
export const writtenSince = (item: ChangeItem, versionNow: string) =>
  `it was written since the step read it, at resourceVersion ${item.resourceVersion ?? ''}, and stands at resourceVersion ${versionNow} now`;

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

/**
 * Refuses `Invalid` a workflow the run's factory does not attach (`unattachedRefusal`, naming those it does). Silent for no workflow, one
 * the card holds already, a run of no factory, and a factory not filed or one that does not read, as `labelValuesJudged` is.
 * @param run The run the list is of, whose factory its cards are of.
 * @param workflow The workflow the card is to name, or undefined where it names none.
 * @param held The workflow the card names now: undefined for a card to file.
 * @param notDone What was not done, or what to do, said at the end of the refusal.
 */
export const workflowTaken = Effect.fnUntraced(function* (
  run: Run,
  workflow: string | undefined,
  held: string | undefined,
  notDone: string,
) {
  const { factory } = run;
  if (workflow === undefined || workflow === held || factory === undefined || factory === DEFAULT_NAMESPACE) return;
  const filed = yield* factoryOrNone(factory).pipe(Effect.orElseSucceed(() => undefined));
  const refused = filed === undefined ? undefined : unattachedRefusal(filed, workflow);
  if (refused !== undefined)
    return yield* Effect.fail(
      new Invalid({
        message: `${refused} ${notDone}`,
        details: { kind: 'Factory', name: factory, causes: [{ reason: 'FieldValueNotSupported', field: 'workflow' }] },
      }),
    );
});

/** What a step whose list is refused does next. */
const MEND = 'Mend the field and sign off again.';

/**
 * Why one listed card would be refused now, in words that name the fix, or null: every reason at once, since a step is asked to mend its
 * sign-off once a round. An edit is judged as the node will judge it (`cardActOf`), and refused only where the card was `written` since:
 * one gone, started or the run's own is the node's to leave.
 */
const cardRefused = Effect.fnUntraced(function* (door: CardDoorShape, run: Run, item: ChangeItem, own: OwnCard) {
  const why: string[] = [];
  const named = filesNamed(item, own);
  if (typeof named === 'string') why.push(`${named}.`);
  const at$ = item.action === 'patch' ? yield* standing(door, run, item.name) : undefined;
  const card = cardInNamespace(at$, run.factory ?? DEFAULT_NAMESPACE);
  const files = typeof named === 'string' ? undefined : named;
  if (at$ !== undefined && cardActOf(askOf(item.action, at$, card, item, files)) === 'written')
    why.push(
      `${writtenSince(item, at$.versionNow)}: read the card again, make the edit on what it says now and give the version it is served at.`,
    );
  const offered = yield* Effect.result(
    workflowTaken(run, item.workflow ?? undefined, card?.workflow, 'Name one it offers, or write null to name none.'),
  );
  if (offered._tag === 'Failure') why.push(offered.failure.message);
  const taken = yield* Effect.result(labelsTaken(run, item, card?.labels ?? {}, MEND));
  if (taken._tag === 'Failure') return [...why, taken.failure.message].join(' ');
  return why.length ? [...why, MEND].join(' ') : null;
});

/**
 * Why the store refuses each card a step lists to file or edit that it refuses, by its field and its name, in words that name the fix: a
 * label value the run's factory does not take, a workflow it does not attach, a file the run's own card does not carry, or an edit of a
 * card written since the step read it. None for a list that does not decode, which `changesRefusals` says, and nothing read for a step
 * that lists no such card.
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
