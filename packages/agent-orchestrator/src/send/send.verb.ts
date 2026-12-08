/**
 * A workflow node starts its run (`sendCards`): each node due (`Assessment.send`) starts a run of the workflow it names, directly, with no
 * card filed, handed the run as context and briefed by its title (`brief: title`) or the run's own card (`brief: card`), and its record
 * keeps `sent` once; a `forEach:` node starts one run for each part of a list a step signed off with, in order, each after the runs of the
 * parts it needs, and keeps `sent` once every part has its run; a `card: backlog` node sends the run's own card back to the inbox: it
 * edits the card's labels as its `relabel:` lists, then releases the card's claim, and keeps `sent` naming the card.
 * A verb.
 */
import { Effect } from 'effect';
import type { StepSpec } from '../workflow.ts';
import { FRONTMATTER } from '../step/step.ts';
import { isRepositoryRun, type CloseoutAsked, type Run, type StepRecord, type TaskPhase } from '../record/record.ts';
import { stepStatus, type SpendOf } from '../status/status.ts';
import { CardDoor, type CardDoorShape } from '../cards/cards.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { inheritedLabels, parseLabelEdits, type Labels } from '../labels/labels.ts';
import { DEFAULT_NAMESPACE } from 'objects';
import { CardName } from '../inbox/inbox.model.ts';
import { parseInboxCard } from '../inbox/index.ts';
import { cardFilesAt, workflowPlace } from '../inbox/place.store.ts';
import { startRun } from '../start/start.verb.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { firstPiece } from '../piece/piece.ts';
import { answeredRoute } from '../route/routed/index.ts';
import { conditionOf } from '../route/index.ts';
import type { Closeout } from '../closeout/index.ts';
import { found } from '../tick/told.verb.ts';
import { withKey } from '../frontmatter/frontmatter.ts';
import { sendBackStep } from '../runs/card-claim.ts';
import type { Verdict } from '../check/index.ts';
import { partsOf, partsProblem, type Part } from '../parts/parts.ts';

/** What a pass files of its due work: the steps ready (`Assessment.ready`) and the workflow nodes due their card (`Assessment.send`). */
export type Due = { ready: readonly string[]; send: readonly string[] };

/** What a pass read that a route's words are read by: the tick's `RunRead`, which this names no further to keep the import one way. */
export type SendReads = {
  steps: StepSpec[];
  phaseOf: (taskId: string) => TaskPhase;
  signedOff: (step: string) => Closeout | undefined;
  asked: (taskId: string) => CloseoutAsked;
  verdictOf: (step: string) => Verdict | undefined;
  spendOf: SpendOf;
};

/**
 * Each step's own word on the pass, as the pass read it (`stepStatus`): what a route's producer is read by. `pending` for no such step.
 * @param run The run the pass read.
 * @param reads The pass's reads: the steps, the tasks' phases, the closeouts, what each cost and each check's verdict.
 */
export const wordReader = (run: Run, reads: SendReads) => (name: string) => {
  const step = reads.steps.find((s) => s.name === name);
  return step ? stepStatus(step, run, reads.phaseOf, reads.signedOff, reads.asked, reads.steps, reads.spendOf, reads.verdictOf) : 'pending';
};

/**
 * The step whose closeout a condition's route was read from: a table's producer (`route: { from: <producer>.<field> }`), else the
 * condition itself, a judge or a script whose own closeout said the route.
 * @param condition The condition whose route was read.
 */
const routeProducer = (condition: StepSpec) => (condition.route?.kind === 'table' ? firstPiece(condition.route.from, '.') : condition.name);

/**
 * The title the run a node starts opens with: the first line of the `title` its condition's producer signed off on, where its
 * `output:` declares one and it says one; else the first line of the run's brief, the run's own title.
 * @param run The run, whose brief and id title the run where the producer says none.
 * @param producer How the condition's producer signed off, or undefined where it has not.
 */
function sentCardTitle(run: Run, producer: Closeout | undefined) {
  const said = producer?.output?.title;
  const title = typeof said === 'string' ? firstPiece(said.trim(), '\n').trim() : '';
  return title || firstPiece(run.brief, '\n').trim() || `Work routed on from run ${run.id}`;
}

/**
 * The run's own card as it was given, which a `brief: card` node carries on: its body, its labels, its files and the
 * namespace that keeps them (its factory, `default` for none).
 */
export type GivenCard = {
  readonly body: string;
  readonly labels: Labels;
  readonly files?: readonly { readonly name: string; readonly file: string }[];
  readonly namespace?: string;
};

/** Why a node acted, worded once for its text: the run's condition, the route it took and the reason the producer gave. */
type Why = { readonly condition: string; readonly route: string | undefined; readonly reason: string | undefined };

/** The line a run or a card says it came from, and the producer's reason where it gave one. */
function whyLines(run: Run, node: StepSpec, why: Why, part?: string) {
  const took = `its condition \`${why.condition}\`${why.route ? ` took the route \`${why.route}\`, which` : ''}`;
  const where = `Started from run ${run.id}: ${took} starts this run of the workflow \`${node.workflow ?? ''}\` (its node \`${node.name}\`${part === undefined ? '' : `, as its part \`${part}\``}). What the condition read is handed to this run under \`## From run ${run.id}\`.`;
  const reason = why.reason?.trim();
  return [where, ...(reason ? ['', `Its reason: ${reason}`] : [])];
}

/** `labels` after the edits of `relabel`, kubectl's, each taken with overwrite since the workflow's author wrote it; checked at load. */
const relabelled = (labels: Labels, relabel: readonly string[]) => {
  const parsed = parseLabelEdits(relabel);
  return inheritedLabels({ parents: [], card: labels, edits: 'edits' in parsed ? parsed.edits : [] }).labels;
};

/** Whether the given card's Files are kept by the run's factory, whose inbox the onward card is filed in. */
const sameFactory = (run: Run, given: GivenCard | undefined) =>
  (given?.namespace ?? DEFAULT_NAMESPACE) === (run.factory ?? DEFAULT_NAMESPACE);

/**
 * The brief of the run a `workflow:` node starts: by default (`brief: title`) the title its condition's producer gave, then why the run
 * was started; with `brief: card` the run's own card as it was given, its body (else the run's brief), then why it was started and the
 * producer's reason.
 * @param run The run the node is in.
 * @param node The workflow node: its name, its workflow and its `brief:`.
 * @param why The name of the condition whose route started the run, the route it took where one is said, and the producer's reason.
 * @param title The title the run opens with (`sentCardTitle`), for `brief: title`.
 * @param given The run's own card, where it was started from one that reads; undefined otherwise.
 */
export function childBrief(run: Run, node: StepSpec, why: Why, title: string, given: GivenCard | undefined) {
  const card = node.brief === 'card';
  const lead = card ? (given?.body ?? run.brief).trim() : title;
  return [lead, '', ...whyLines(run, node, card ? why : { ...why, reason: undefined }), ''].join('\n');
}

/**
 * The names of the given card's files the run a `brief: card` node starts does not carry, since the given card is of another namespace
 * than the run's factory, whose inbox keeps none of its Files; none where it carries them all, or where the node carries none.
 * @param run The run the node is in: its factory.
 * @param node The node: its `brief:`.
 * @param given The run's own card, where it was started from one that reads; undefined otherwise.
 */
export function filesLeftOff(run: Run, node: Pick<StepSpec, 'brief'>, given: GivenCard | undefined) {
  return node.brief !== 'card' || sameFactory(run, given) ? [] : (given?.files ?? []).map((f) => f.name);
}

/**
 * The run's own card as it was given, where it was started from one that is still filed and reads: its body and its labels.
 * @param door The Card door.
 * @param run The run, whose `from.inbox` names its card.
 */
const givenCard = Effect.fnUntraced(function* (door: CardDoorShape, run: Run) {
  const name = run.from?.inbox;
  if (name === undefined) return undefined;
  const text = yield* Effect.orElseSucceed(door.cards.read(CardName.read(name)), () => null);
  if (text === null) return undefined;
  try {
    const card = parseInboxCard(`${name}.md`, text);
    return {
      body: card.body,
      labels: card.labels ?? {},
      ...(card.files !== undefined ? { files: card.files } : {}),
      namespace: card.factory ?? DEFAULT_NAMESPACE,
    } satisfies GivenCard;
  } catch {
    return undefined;
  }
});

/**
 * The run's labels as the store holds them now (`/registry/runmarks/<id>/labels`), else those on the run as the pass read it, else none.
 */
const storedLabels = Effect.fnUntraced(function* (run: Run) {
  const stored = yield* Effect.result((yield* RunDoor).runs.find(RunId.read(run.id), () => {}));
  return (stored._tag === 'Success' ? stored.success?.labels : undefined) ?? run.labels ?? {};
});

/** What the pass read of why a node acts: its condition's name, the route it took and the reason its producer signed off with. */
const whyOf = (run: Run, reads: SendReads, node: StepSpec, wordOf: ReturnType<typeof wordReader>) => {
  const condition = conditionOf(node, reads.steps);
  const answer = condition ? answeredRoute(condition, run, reads.signedOff, wordOf, reads.steps) : undefined;
  const producer = condition ? reads.signedOff(routeProducer(condition)) : undefined;
  const why = { condition: condition?.name ?? '', route: answer?.kind === 'route' ? answer.route : undefined, reason: producer?.summary };
  return { why, title: sentCardTitle(run, producer) };
};

/** The note `sendCards` leaves on the pass for the run the node `node` started. */
const startedNote = (node: StepSpec, child: string) => `${node.name}: started the run ${child} of ${node.workflow ?? ''}.`;

/** What a refusal of the child's start says on the node's row. */
const refusalText = (node: StepSpec, err: unknown) =>
  `${node.name}: the run of ${node.workflow ?? ''} could not be started — ${err instanceof Error ? err.message : String(err)}`;

/**
 * The run the node `name` of `run` started, for its part `part` where it has one, where one stands: found again by its claim's record
 * (`startedBy`), so a pass that started it and died before the record was written adopts it.
 */
const childOf = Effect.fnUntraced(function* (run: Run, name: string, part?: string) {
  const all = yield* (yield* RunDoor).runs.list();
  return all.find((r) => r.startedBy?.run === run.id && r.startedBy.node === name && r.startedBy.part === part);
});

/**
 * Start the run of the workflow node `node`: its place resolved as a card's start resolves it (`workflowPlace`), handed `run` as context,
 * briefed by `childBrief`, the run's stored labels its card labels, and the given card's files (same factory) its inputs under
 * `brief: card`. Fails with what `startRun` refuses; a run already claimed by the node is found again by the caller.
 */
const startChild = Effect.fnUntraced(function* (
  door: CardDoorShape,
  f: { run: Run; reads: SendReads },
  node: StepSpec,
  wordOf: ReturnType<typeof wordReader>,
) {
  const { run, reads } = f;
  const { why, title } = whyOf(run, reads, node, wordOf);
  const given = node.brief === 'card' ? yield* givenCard(door, run) : undefined;
  const labels = yield* storedLabels(run);
  const factory = yield* Effect.orElseSucceed(factoryOrNone(run.factory), () => undefined);
  const { repo, workflowDir } = yield* workflowPlace({
    filed: factory,
    name: node.workflow ?? '',
    callerRepo: isRepositoryRun(run) ? run.repo : '.',
  });
  const cardFiles =
    given?.files?.length && sameFactory(run, given)
      ? yield* cardFilesAt(yield* StoreRoot, { factory: given.namespace, files: given.files })
      : [];
  const handed = given?.labels ?? labels;
  const started = yield* startRun({
    brief: childBrief(run, node, why, title, given),
    repo,
    repoNamed: false,
    workflowDir,
    context: [run.id],
    startedBy: { run: run.id, node: node.name },
    ...(cardFiles.length ? { cardFiles } : {}),
    ...(run.factory ? { factory: run.factory } : {}),
    labels: { card: handed },
  });
  return { child: started.id, leftOff: filesLeftOff(run, node, given) };
});

type Sending = { run: Run; reads: SendReads; notes: string[] };

/**
 * The card's text after the edits of `relabel`, its other lines as they are: the `labels:` of its frontmatter rewritten, taken off where
 * none is left. Undefined where the text does not read as a card.
 * @param name The card's name.
 * @param text The card's text as it stands.
 * @param relabel The node's label edits.
 */
const labelledText = (name: string, text: string, relabel: readonly string[]) => {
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
 * Send a `card: backlog` node's own card back and write `sent` on the node; false where nothing could be written this pass. A run with no
 * card is written `refused`. The step is read from the card's claim on every pass (`sendBackStep`): while the run holds it the card's
 * labels are edited as `relabel:` lists (skipped where the text already reads so) and the claim released, in that order; once it is
 * released only `sent` is written, so a pass that died between never edits a label twice.
 */
const sendBack = Effect.fnUntraced(function* (f: Sending, door: CardDoorShape, node: StepSpec, at: StepRecord) {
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
    const edited = text === null ? undefined : labelledText(card, text, node.relabel ?? []);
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

/** Start a workflow node's run, or adopt the run it already claimed, and write `sent` on the node; a refusal is written as `refused`. */
const startNode = Effect.fnUntraced(function* (
  f: Sending,
  door: CardDoorShape,
  node: StepSpec,
  at: StepRecord,
  wordOf: ReturnType<typeof wordReader>,
) {
  const { run } = f;
  const name = node.name;
  const claimed = yield* childOf(run, name);
  if (claimed !== undefined) {
    run.steps[name] = { ...at, sent: { run: claimed.id, at: claimed.createdAt } };
    f.notes.push(startedNote(node, claimed.id));
    return true;
  }
  const now = new Date().toISOString();
  const started = yield* Effect.result(startChild(door, f, node, wordOf));
  if (started._tag === 'Success') {
    const { child, leftOff } = started.success;
    run.steps[name] = { ...at, sent: { run: child, at: now } };
    f.notes.push(startedNote(node, child));
    if (leftOff.length)
      f.notes.push(
        `${name}: the run ${child} carries none of ${leftOff.join(', ')}: the card it was given from is of another factory than the run's, ${run.factory ?? DEFAULT_NAMESPACE}, which keeps none of its Files.`,
      );
    return true;
  }
  const raced = yield* childOf(run, name);
  if (raced !== undefined) {
    run.steps[name] = { ...at, sent: { run: raced.id, at: raced.createdAt } };
    f.notes.push(startedNote(node, raced.id));
    return true;
  }
  const message = refusalText(node, started.failure);
  if (run.steps[name]?.refused?.message === message) return false;
  run.steps[name] = { ...at, refused: { message, at: now } };
  f.notes.push(`${message}. The next pass tries again.`);
  return true;
});

/**
 * The brief of the run a `forEach:` node starts for one part: its title, the part's brief, the parts it needs, then why the run was
 * started.
 * @param run The run the node is in.
 * @param node The workflow node: its name and its workflow.
 * @param why The name of the condition whose route started the run, the route it took where one is said, and the producer's reason.
 * @param part The part the run is for.
 */
function partBrief(run: Run, node: StepSpec, why: Why, part: Part) {
  const needs = part.after.length ? [`It needs the parts ${part.after.map((n) => `\`${n}\``).join(', ')}, which run before it.`, ''] : [];
  return [
    part.title.trim(),
    '',
    part.brief.trim(),
    '',
    ...needs,
    ...whyLines(run, node, { ...why, reason: undefined }, part.name),
    '',
  ].join('\n');
}

/** The note `sendCards` leaves on the pass for the run a `forEach:` node started for a part. */
const startedPartNote = (node: StepSpec, part: string, child: string) =>
  `${node.name}: started the run ${child} of ${node.workflow ?? ''} for its part ${part}.`;

/**
 * Start the run of one part of a `forEach:` node: its place resolved as a card's start resolves it (`workflowPlace`), handed `run` as
 * context, briefed by `partBrief`, the run's stored labels its card labels, and started after the runs of the parts it needs.
 */
const startPart = Effect.fnUntraced(function* (
  f: { run: Run; reads: SendReads },
  node: StepSpec,
  why: Why,
  part: Part,
  after: readonly string[],
) {
  const { run } = f;
  const labels = yield* storedLabels(run);
  const factory = yield* Effect.orElseSucceed(factoryOrNone(run.factory), () => undefined);
  const { repo, workflowDir } = yield* workflowPlace({
    filed: factory,
    name: node.workflow ?? '',
    callerRepo: isRepositoryRun(run) ? run.repo : '.',
  });
  const started = yield* startRun({
    brief: partBrief(run, node, why, part),
    repo,
    repoNamed: false,
    workflowDir,
    context: [run.id],
    ...(after.length ? { after } : {}),
    startedBy: { run: run.id, node: node.name, part: part.name },
    ...(run.factory ? { factory: run.factory } : {}),
    labels: { card: labels },
  });
  return started.id;
});

/** The parts a `forEach:` node starts now: its producer's list as the closeout holds it, or what is wrong with it. */
function partsOfNode(node: StepSpec, reads: SendReads) {
  const [producer = '', field = ''] = (node.forEach ?? '').split('.');
  const said = reads.signedOff(producer);
  if (!said || 'error' in said) return { error: `${producer} has no closeout to read the parts of ${field} from` };
  const why = partsProblem(said.output?.[field]);
  if (why !== null) return { error: `${producer}'s \`${field}\` cannot be started as parts: ${why}` };
  const parts = partsOf(said.output?.[field]);
  return Array.isArray(parts) ? parts : { error: parts.error };
}

/**
 * Start the runs of a `forEach:` node, one for each part of its list in the list's order, each after the runs of the parts it needs, or
 * adopt the run each part already claimed; write `sent: { runs }` once every part has its run. A list that is empty or does not read, and
 * a start the factory refuses, are written as `refused` and tried again on each pass; the runs already started stay claimed, so a pass
 * never starts a part twice.
 */
const startParts = Effect.fnUntraced(function* (f: Sending, node: StepSpec, at: StepRecord, wordOf: ReturnType<typeof wordReader>) {
  const { run, reads } = f;
  const name = node.name;
  const now = new Date().toISOString();
  const refuse = (message: string) => {
    if (run.steps[name]?.refused?.message === message) return false;
    run.steps[name] = { ...at, refused: { message, at: now } };
    f.notes.push(`${message}. The next pass tries again.`);
    return true;
  };
  const parts = partsOfNode(node, reads);
  if (!Array.isArray(parts)) return refuse(`${name}: ${parts.error}`);
  const { why } = whyOf(run, reads, node, wordOf);
  const runs: { part: string; run: string; at: string }[] = [];
  for (const part of parts) {
    const claimed = yield* childOf(run, name, part.name);
    if (claimed !== undefined) {
      runs.push({ part: part.name, run: claimed.id, at: claimed.createdAt });
      continue;
    }
    const after = part.after.flatMap((need) => runs.find((r) => r.part === need)?.run ?? []);
    const started = yield* Effect.result(startPart(f, node, why, part, after));
    if (started._tag === 'Success') {
      runs.push({ part: part.name, run: started.success, at: new Date().toISOString() });
      f.notes.push(startedPartNote(node, part.name, started.success));
      continue;
    }
    const raced = yield* childOf(run, name, part.name);
    if (raced !== undefined) {
      runs.push({ part: part.name, run: raced.id, at: raced.createdAt });
      continue;
    }
    const err = started.failure;
    return refuse(
      `${name}: the run of ${node.workflow ?? ''} for its part ${part.name} could not be started — ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  run.steps[name] = { ...at, sent: { runs } };
  return true;
});

/**
 * Send each workflow node in `send`: start its run (`startChild`) or, on a `card: backlog` node, send the run's own card back to the inbox
 * (`sendBack`), and write `sent` on its record — `sent: { run, at }`, `sent: { runs }` for a `forEach:` node, or `sent: { card, at }` —
 * answering with the nodes written.
 * A run already claimed by the node, or a card whose claim is already released — a pass that started or sent it and died before the
 * record was written — is adopted, so a pass never sends twice. A node already `sent` is left as it is. A start the factory
 * refuses is written on the node as `refused` and tried again on each pass, so a factory that is fixed is picked up.
 */
export const sendCards = Effect.fn('sendCards')(function* (f: Sending, send: readonly string[]) {
  const door = yield* CardDoor;
  const wordOf = wordReader(f.run, f.reads);
  const sent: string[] = [];
  for (const name of send) {
    const node = found(
      f.reads.steps.find((s) => s.name === name),
      `the workflow node ${name}`,
    );
    if ((node.workflow === undefined && node.card !== 'backlog') || f.run.steps[name]?.sent) continue;
    const at = { ...(f.run.steps[name] ?? { taskId: null }) };
    delete at.refused;
    const written =
      node.card === 'backlog'
        ? yield* sendBack(f, door, node, at)
        : node.forEach !== undefined
          ? yield* startParts(f, node, at, wordOf)
          : yield* startNode(f, door, node, at, wordOf);
    if (written) sent.push(name);
  }
  return sent;
});
