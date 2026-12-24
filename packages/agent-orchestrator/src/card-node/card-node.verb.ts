/**
 * A card node's pass (`cardNode`): one with no `forEach:` sends the run's own card back to the inbox (`sendBack`); any other applies the
 * changes a step signed off with (`actOnList`), each by its own `action` as `cardActOf` decides: `create` files a card, `patch` writes
 * one, `delete` removes one, and a card it must leave is skipped with a line, never failed. An item the person declined at the gate
 * before the node (`answersFor`, `changesChosen`) is acted on not at all and recorded `declined`; a definition item (`Proposal`) is
 * carried out by `proposalAct`, its yes the proposal's approval, and recorded in `sent.proposals`. Its record keeps `sent` once, naming
 * what was done to each card, and the pass says one line for each.
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE, type CardAct, type CardWrite, type ChangeAction, type ProposalAct } from 'objects';
import type { StepSpec } from '../workflow.ts';
import { FRONTMATTER, producerOf } from '../step/step.ts';
import type { Run, StepRecord } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import type { CardDoorShape } from '../cards/cards.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { inheritedLabels, parseLabelEdits, type Labels } from '../labels/labels.ts';
import { CardName } from '../inbox/inbox.model.ts';
import { cardText, fromLine, parseInboxCard, sendBackStep, type InboxCard } from '../inbox/index.ts';
import { cardFilesJudged } from '../inbox/inbox.store.ts';
import { withKey } from '../frontmatter/frontmatter.ts';
import { filesKept, replaceCard } from '../card-write/card-write.verb.ts';
import { AlreadyExists, Conflict, NotFound } from '../refusal/refusal.ts';
import type { Closeout } from '../closeout/index.ts';
import { cardActOf } from './index.ts';
import type { ChangeChoice } from '../../contracts/change-choice.contract.ts';
import { changesChosen, changesOf, type ChangeEntry, type ChangeItem } from '../changes/index.ts';
import { filedNameOf } from '../filed-name/filed-name.ts';
import { answersFor, approverOf } from '../gate-changes/gate-changes.ts';
import { itemWidens, proposalAct, type ProposalDone } from './proposal-act.verb.ts';

/** What a card of a list stands as now (`standing`). */
type Standing = { card: InboxCard | undefined; filed: boolean; versionNow: string; started: boolean; own: boolean };

/** A card's name as the Card door takes it. */
type CardNameOf = ReturnType<typeof CardName.read>;

/** The files a card carries, each its name in the card and the File it names. */
type CardFiles = NonNullable<InboxCard['files']>;

/** The run's own card as the pass read it, its name and the files it carries: undefined for a run started from no card. */
type OwnCard = { card: string; files: CardFiles } | undefined;

/** What a card node's pass reads of the run: the run, the notes the pass leaves, and the closeouts its list is read from. */
export type CardPass = {
  run: Run;
  notes: string[];
  reads: { signedOff: (step: string) => Closeout | undefined; steps: readonly StepSpec[] };
};

/** `labels` after the edits of `edits`, each taken with overwrite since the workflow's author wrote it; checked at load. */
const relabelled = (labels: Labels, edits: readonly string[]) => {
  const parsed = parseLabelEdits(edits);
  return inheritedLabels({ parents: [], card: labels, edits: 'edits' in parsed ? parsed.edits : [] }).labels;
};

/**
 * The card's text after the edits of `relabel`, its other lines as they are: the `labels:` of its frontmatter rewritten, taken off where
 * none is left. Undefined where the text does not read as a card.
 * @param name The card's name.
 * @param text The card's text as it stands.
 * @param relabel The node's label edits.
 */
const relabelledText = (name: string, text: string, relabel: readonly string[]) => {
  try {
    const labels = relabelled(parseInboxCard(`${name}.md`, text).labels ?? {}, relabel);
    const value = Object.keys(labels).length ? labels : undefined;
    const kept = text.replace(/^\u{FEFF}/u, '').replace(/\r\n/g, '\n');
    const m = FRONTMATTER.exec(kept);
    const block = withKey(`${name}.md`, m?.[1] ?? '', 'labels', value);
    return `---\n${block}---\n${m ? kept.slice(m[0].length) : kept}`;
  } catch {
    return undefined;
  }
};

/**
 * Send a card node's own card back and write `sent` on the node; false where nothing could be written this pass. A run with no
 * card is written `refused`. The step is read from the card's claim on every pass (`sendBackStep`): while the run holds it the card's
 * labels are edited as `relabel:` lists (skipped where the text already reads so) and the claim released, in that order; once it is
 * released only `sent` is written, so a pass that died between never edits a label twice.
 */
const sendBack = Effect.fnUntraced(function* (f: CardPass, door: CardDoorShape, node: StepSpec, at: StepRecord) {
  const { run } = f;
  const card = run.from?.inbox;
  if (card === undefined) {
    const message = `${node.name}: this run was started from no card, so it has none to send back: file the idea as a card (nemia inbox add) and start the card`;
    if (run.steps[node.name]?.refused?.message === message) return false;
    run.steps[node.name] = { ...at, refused: { message, at: new Date().toISOString() } };
    f.notes.push(`${message}.`);
    return true;
  }
  const runs = (yield* RunDoor).runs;
  const held = (yield* runs.claims()).get(card) ?? null;
  if (sendBackStep(run.id, held) === 'send') {
    const text = yield* Effect.orElseSucceed(door.cards.read(CardName.read(card)), () => null);
    const edited = text === null ? undefined : relabelledText(card, text, node.relabel ?? []);
    if (text !== null && edited !== undefined && edited !== text) {
      const written = yield* Effect.result(door.cards.rewrite(CardName.read(card), edited));
      if (written._tag === 'Failure') {
        f.notes.push(`${node.name}: its card ${card} could not be relabelled — ${written.failure.message}. The next pass tries again.`);
        return false;
      }
    }
    yield* runs.release(RunId.read(run.id));
  }
  run.steps[node.name] = { ...at, sent: { card, at: new Date().toISOString() } };
  f.notes.push(`${node.name}: sent the card ${card} back to the inbox, unqueued.`);
  return true;
});

/** The card name read as one, or undefined for a name no card has. */
const cardNameOf = (name: string) => {
  try {
    return CardName.read(name);
  } catch {
    return undefined;
  }
};

/** The text of the card `name` read as a card, or undefined where the text does not read. */
const parsed = (name: string, text: string) => {
  try {
    return parseInboxCard(`${name}.md`, text);
  } catch {
    return undefined;
  }
};

/** What the pass says of a definition item, by its act. */
const PROPOSAL_SAID: Record<ProposalAct, string> = {
  approved: 'its proposal was approved by your yes',
  waiting: 'its proposal is filed and waits for a person on the proposals page',
  declined: 'you declined it at the gate',
  stale: 'an object changed since the step read it, so nothing was filed or applied',
  refused: 'the proposal machinery refused it',
  unanswered: 'it widens access and no one answered it',
};

/** The line the pass says of one card: what was done to it, or why it was left. */
const lineOf = (node: StepSpec, card: string, act: CardAct) => {
  const said: Record<CardAct, string> = {
    create: `filed the card ${card}`,
    patch: `wrote the card ${card}`,
    delete: `removed the card ${card}`,
    filed: `left the card ${card}: filed already`,
    patched: `left the card ${card}: it reads so already`,
    gone: `left the card ${card}: there is no such card`,
    own: `left the card ${card}: it is the run's own card, which a list never changes`,
    started: `left the card ${card}: a run has started it`,
    written: `left the card ${card}: it was written since the step read it`,
    declined: `left the card ${card}: you declined it at the gate`,
  };
  return `${node.name}: ${said[act]}.`;
};

/**
 * What the card `name` of the list stands as, read once on this pass: its name as a card's, its text and the card it reads as, its
 * revision and its claim. Undefined for a name no card has.
 */
const standing = Effect.fnUntraced(function* (door: CardDoorShape, run: Run, name: string) {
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

/**
 * The card as a `patch` writes it: its spec as it stands, its body the item's where it says one, its labels after the item's edits.
 * @param card The card as it stands.
 * @param item The item of the list.
 * @param version The `resourceVersion` the step read.
 * @param files The files the item names, read on the run's own card: none keeps the card's own.
 */
const writeOf = (card: InboxCard, item: ChangeItem, version: string, files: CardFiles) =>
  ({
    metadata: { resourceVersion: version, labels: { ...relabelled(card.labels ?? {}, item.labels) } },
    spec: {
      ...(card.workflow !== undefined ? { workflow: card.workflow } : {}),
      ...(card.queued !== undefined ? { queued: card.queued } : {}),
      ...(card.repo !== undefined ? { repo: card.repo } : {}),
      ...(card.gate !== undefined ? { gate: card.gate } : {}),
      ...(card.model !== undefined ? { model: card.model } : {}),
      ...(card.from !== undefined ? { from: card.from } : {}),
      ...(card.after !== undefined ? { after: card.after } : {}),
      ...(files.length ? { files: [...files] } : card.files !== undefined ? { files: card.files } : {}),
      body: item.body ?? card.body,
    },
  }) satisfies CardWrite;

/** Whether `held` are the very files of `files`, in their order. */
const sameFiles = (held: CardFiles, files: CardFiles) =>
  held.length === files.length && held.every((h, i) => h.name === files[i]?.name && h.file === files[i]?.file);

/**
 * Whether `card` already reads as the patch of `item` makes it: its body, its labels and the files it names, read on the run's own card
 * as `files` (undefined where they could not be).
 */
const readsAsPatched = (card: InboxCard, item: ChangeItem, files: CardFiles | undefined) => {
  const want = relabelled(card.labels ?? {}, item.labels);
  const have = card.labels ?? {};
  const sameLabels = Object.keys(want).length === Object.keys(have).length && Object.entries(want).every(([k, v]) => have[k] === v);
  const sameBody = item.body === null || item.body.trimEnd() === card.body.trimEnd();
  const filesRead = item.files.length === 0 || (files !== undefined && sameFiles(card.files ?? [], files));
  return sameLabels && sameBody && filesRead;
};

/**
 * The files an item names, each read on the run's own card by its name there, or why one cannot be: a name the run's card does not
 * carry, or any name in a run started from no card. A card of a list carries a File by reference, never another copy of its bytes.
 * @param item The item of the list.
 * @param own The run's own card, undefined for a run started from no card.
 */
const filesNamed = (item: ChangeItem, own: OwnCard) => {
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

/** The run's own card as it stands, read once on a pass whose list names a file: its files none where the card is gone or does not read. */
const ownCardOf = Effect.fnUntraced(function* (door: CardDoorShape, run: Run) {
  const name = run.from?.inbox;
  if (name === undefined) return undefined;
  const card$ = cardNameOf(name);
  const text = card$ === undefined ? null : yield* Effect.orElseSucceed(door.cards.read(card$), () => null);
  const card = text === null ? undefined : parsed(name, text);
  const own: OwnCard = { card: name, files: card?.files ?? [] };
  return own;
});

/** The pass carried out `act` on a card, or left it for it: the card's act. */
const said = (act: CardAct) => ({ act });

/** The pass is refused at a card the door will not take: the node reads `refused` with this, and is tried again. */
const stopped = (node: StepSpec, name: string, what: string, why: string) => ({
  refused: `${node.name}: the card ${name} could not be ${what} — ${why}`,
});

/** File the card `name` of an item of a `create` node: a name taken by a pass that died, or a race, reads as filed. */
const fileOne = Effect.fnUntraced(function* (
  door: CardDoorShape,
  run: Run,
  node: StepSpec,
  item: ChangeItem,
  name: string,
  card$: CardNameOf,
  named: CardFiles,
) {
  const namespace = run.factory ?? DEFAULT_NAMESPACE;
  const judged = named.length
    ? yield* Effect.result(Effect.flatMap(filesKept(namespace, named), (kept) => cardFilesJudged(name, kept, [], false)))
    : undefined;
  if (judged?._tag === 'Failure') return stopped(node, name, 'filed', judged.failure.message);
  const files = judged?._tag === 'Success' ? judged.success : [];
  const text = cardText(
    {
      name,
      file: `${name}.md`,
      body: item.body ?? '',
      ...(run.factory !== undefined && run.factory !== DEFAULT_NAMESPACE ? { factory: run.factory } : {}),
    },
    { from: fromLine([run.id]), labels: relabelled({}, item.labels), ...(files.length ? { files } : {}) },
  );
  const filed = yield* Effect.result(door.cards.add(card$, text));
  if (filed._tag === 'Success') return said('create');
  return filed.failure instanceof AlreadyExists || filed.failure instanceof Conflict
    ? said('filed')
    : stopped(node, name, 'filed', filed.failure.message);
});

/** Write the card `card` as the item of a `patch` node says, at the version the step read, as `nemia apply` writes a card. */
const writeOne = Effect.fnUntraced(function* (run: Run, node: StepSpec, item: ChangeItem, card: InboxCard, named: CardFiles) {
  const written = yield* Effect.result(
    replaceCard(card.name, run.factory ?? DEFAULT_NAMESPACE, writeOf(card, item, item.resourceVersion ?? '', named)),
  );
  if (written._tag === 'Success') return said('patch');
  if (written.failure instanceof Conflict) return said('written');
  return written.failure instanceof NotFound ? said('gone') : stopped(node, card.name, 'written', written.failure.message);
});

/** Remove the card `name` for a `delete` node: a card gone since the pass read it reads as gone. */
const removeOne = Effect.fnUntraced(function* (door: CardDoorShape, node: StepSpec, name: string, card$: CardNameOf) {
  const dropped = yield* Effect.result(door.cards.drop(card$));
  if (dropped._tag === 'Failure') return stopped(node, name, 'removed', dropped.failure.message);
  return said(dropped.success ? 'delete' : 'gone');
});

/** The card as it stands, where it is a card of the run's own namespace (its factory): the only cards a list may patch or remove. */
const cardInNamespace = (at$: { card: InboxCard | undefined } | undefined, namespace: string) =>
  at$?.card !== undefined && (at$.card.factory ?? DEFAULT_NAMESPACE) === namespace ? at$.card : undefined;

/** What `cardActOf` is asked of one card: the node's verb, how the card stands now and what the item says. */
const askOf = (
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
 * What a card node does to one card of its list: decide (`cardActOf`) from the card as it stands now and carry the act out through the
 * Card door, where a race (a name taken, a card written since, a card gone) turns the act into the skip it is. A card to file or write
 * whose item names a file the run's own card does not carry (`filesNamed`) is refused, as a card the door will not take is.
 */
const actOne = Effect.fnUntraced(function* (door: CardDoorShape, run: Run, node: StepSpec, item: ChangeItem, name: string, own: OwnCard) {
  const at$ = yield* standing(door, run, name);
  const card = cardInNamespace(at$, run.factory ?? DEFAULT_NAMESPACE);
  const named = filesNamed(item, own);
  const act = cardActOf(askOf(item.action, at$, card, item, typeof named === 'string' ? undefined : named));
  if (at$ === undefined) return said(act);
  if (act === 'delete') return yield* removeOne(door, node, name, at$.card$);
  const writes = act === 'create' || (act === 'patch' && card !== undefined);
  if (writes && typeof named === 'string') return stopped(node, name, act === 'create' ? 'filed' : 'written', named);
  const files = typeof named === 'string' ? [] : named;
  if (act === 'create') return yield* fileOne(door, run, node, item, name, at$.card$, files);
  if (act === 'patch' && card !== undefined) return yield* writeOne(run, node, item, card, files);
  return said(act);
});

/** What the gate's answers choose for each item of the list, in its order: a definition item widens as the machinery judges it now. */
const chosenOf = Effect.fnUntraced(function* (
  run: Run,
  steps: readonly StepSpec[],
  node: StepSpec,
  producer: string,
  items: readonly ChangeEntry[],
) {
  const widens: boolean[] = [];
  for (const item of items) widens.push(item.kind === 'Proposal' ? yield* itemWidens(run, steps, node, producer, item) : false);
  return changesChosen(
    items.map((i, at) => ({ name: i.name, widens: widens[at] === true })),
    answersFor(run, node.name, steps),
  );
});

/** Carries out each item of the list as its choice says, in the list's order: what was done, or the first refusal. */
const actOnItems = Effect.fnUntraced(function* (
  f: CardPass,
  door: CardDoorShape,
  node: StepSpec,
  producer: string,
  chosen: readonly { item: ChangeEntry; choice: ChangeChoice }[],
  own: OwnCard | undefined,
) {
  const { run } = f;
  const done: { card: string; act: CardAct }[] = [];
  const proposals: ProposalDone[] = [];
  for (const { item, choice } of chosen) {
    if (item.kind === 'Proposal') {
      proposals.push(yield* proposalAct(run, f.reads.steps, node, producer, item, choice, approverOf(run, node.name, f.reads.steps)));
      continue;
    }
    const name = item.action === 'create' ? filedNameOf(run.id, node.name, item.name) : item.name;
    if (choice === 'decline') {
      done.push({ card: name, act: 'declined' });
      continue;
    }
    const acted = yield* actOne(door, run, node, item, name, own);
    if ('refused' in acted) return { refused: acted.refused };
    done.push({ card: name, act: acted.act });
  }
  return { done, proposals };
});

/**
 * Act on each card of a `forEach:` card node's list, in the list's order, and write `sent` once every card is done. A list that is not
 * there or does not read, and a card the door refuses (a label it will not take, a body that does not read), are written as `refused` and
 * tried again on each pass; a card filed, written or removed stays so, and reads as done on the next pass (`cardActOf`), so a pass that
 * died half way files, writes and removes nothing twice.
 */
const actOnList = Effect.fnUntraced(function* (f: CardPass, door: CardDoorShape, node: StepSpec, at: StepRecord) {
  const { run } = f;
  const now = new Date().toISOString();
  const refuse = (message: string) => {
    if (run.steps[node.name]?.refused?.message === message) return false;
    run.steps[node.name] = { ...at, refused: { message, at: now } };
    f.notes.push(`${message}. The next pass tries again.`);
    return true;
  };
  const [thing = '', field = ''] = (node.forEach ?? '').split('.');
  const producer = producerOf(f.reads.steps, thing)?.name ?? thing;
  const closeout = f.reads.signedOff(producer);
  if (!closeout || 'error' in closeout) return refuse(`${node.name}: ${producer} has no closeout to read the cards of ${field} from`);
  const items = changesOf(closeout.output?.[field], node.formerAction);
  if (!Array.isArray(items)) return refuse(`${node.name}: ${producer}'s \`${field}\` cannot be acted on as changes: ${items.error}`);
  const chosen = yield* chosenOf(run, f.reads.steps, node, producer, items);
  const own = items.some((i, at) => i.kind === 'Card' && i.files.length > 0 && chosen[at] === 'apply')
    ? yield* ownCardOf(door, run)
    : undefined;
  const acted = yield* actOnItems(
    f,
    door,
    node,
    producer,
    items.map((item, at) => ({ item, choice: chosen[at] ?? 'unanswered' })),
    own,
  );
  if (acted.refused !== undefined) return refuse(acted.refused);
  const { done, proposals } = acted;
  for (const d of done) f.notes.push(lineOf(node, d.card, d.act));
  for (const p of proposals)
    f.notes.push(`${node.name}: ${p.item}: ${PROPOSAL_SAID[p.act]}${p.message === undefined ? '' : ` — ${p.message}`}.`);
  run.steps[node.name] = { ...at, sent: { cards: done, ...(proposals.length ? { proposals } : {}), at: now } };
  return true;
});

/**
 * One card node's pass: send the run's own card back (a node with no `forEach:`) or carry out its list of changes. Writes `sent` on the
 * node and answers whether it wrote the record this pass; a node already `sent` is not passed here.
 * @param f What the pass read of the run: the run, its notes and its closeouts.
 * @param door The Card door.
 * @param node The card node.
 * @param at The node's record as the pass read it, without its `refused`.
 */
export const cardNode = Effect.fnUntraced(function* (f: CardPass, door: CardDoorShape, node: StepSpec, at: StepRecord) {
  return node.forEach === undefined ? yield* sendBack(f, door, node, at) : yield* actOnList(f, door, node, at);
});
