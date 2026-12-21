/**
 * Starting an inbox card (`startFromInbox`) and the queue's next card (`startQueued`, which the tick calls), each through `startRun`, then
 * taking the card out of the inbox; and the inbox listed with each card's state (`inboxJudged`), which reads each started card's run's
 * phase. A verb: Effect programs, which reach the runtime through `start/start.verb.ts` and the judged list.
 */
import { modelsText, type RunModels } from '../start/index.ts';
import { setting } from '../config/config.store.ts';
import { DEFAULT_NAMESPACE, type Run as RunObject } from 'objects';
import path from 'node:path';
import { Cause, Effect, Exit } from 'effect';
import { WorkflowError } from '../step/step.ts';
import { workflowsIn } from '../folder/folder.store.ts';
import type { WorkflowDir } from '../folder/folder.model.ts';
import {
  cardOrWhy,
  type ReadFile,
  cardWorkflowName,
  cardWorkflowRefusal,
  cardsListed,
  inboxListing,
  inboxNameRefusal,
  nextQueued,
  queueOrder,
  queueRepo,
  queuedText,
  noCardLine,
  noWorkflowRefusal,
  parseInboxCard,
  startedRefusal,
  unfactoredCardRefusal,
  type InboxCard,
  type CardListing,
  type InboxListing,
  type CardRun,
  type QueueStarted,
  type MissedStart,
  type Waiting,
  waitSaid,
} from './inbox.ts';
import { cardsRead, type CardReads } from './card-reads.ts';
import { Informer } from '../rest/informer.verb.ts';
import type { RunPhase } from '../phase/phase.ts';
import { resentCardName } from './resend.ts';
import type { CardLook } from './waits.ts';
import { gateRefusal } from '../ending/ending.ts';
import type { Run } from '../record/record.ts';
import { CardDoor, type CardEntry } from '../cards/cards.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { CardName } from './inbox.model.ts';
import type { CardClaim } from '../../contracts/card-claim.contract.ts';
import { cardWork, holdsItsCard, workRuns, type Worked } from './card-work.ts';
import { cardFilesAt, workflowPlace } from './place.store.ts';
import { filedNames, inboxCards, readableFactories, triggeringOf } from './inbox.store.ts';
import { startRun, startedSteps, type StartedRun } from '../start/start.verb.ts';
import { cardWorkRuns, judgedNow, type SummaryHow } from '../summary/summary.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { keyspaceHead } from '../list-watch/kind-watch.store.ts';
import { contextRefusal } from '../start/index.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { defaultStartRefusal, type Factory } from '../factory/factory.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { isDeepStrictEqual } from 'node:util';
import { keptParent, passParents, type Parents } from '../views/views.verb.ts';
import { over, type Engine } from '../runtime-client.ts';

/** How to start an inbox card (`startFromInbox`): the card, and what its start says over it or beside it. */
export type InboxStart = {
  /** The card's name, as `nemia get cards` lists it. */
  name: string;
  /** What the run is asked to do, in place of the card's body: the note rewritten into work. The card's body when left out. */
  brief?: string;
  /**
   * The workflow, over the card's `workflow:`: its name, the folder its factory offers — in the factory's tree, then in the repository the
   * factory works on for it — a path refused (`cardWorkflowRefusal`).
   */
  workflow?: string;
  /**
   * The repository a card of the default factory is started on: `nemia start`'s `.`, the board's own, or the daemon's for the queue. Read
   * for no card that names a factory, whose run works on the repository its wiring names for the workflow (`wiredRepo`).
   */
  callerRepo: string;
  /** The factory it is started in, over the card's `factory:` (`nemia start <card> --factory`). */
  factory?: string;
  /**
   * How the start names a factory, in its own words with `<name>` in them — `--factory <name>`, `?factory=<name>` — said in the refusal
   * of a card that names none. None for the queue's start, which has no such words.
   */
  fix?: string;
  /** The runs it waits on (`nemia start --after`): an inbox card has no `after:`, so it is said here, at start. */
  after?: readonly string[];
  /** The runs it is handed as context (`nemia start --from`), after the card's own `from:`; a run both name is handed once. */
  context?: readonly string[];
  isolate?: boolean;
  inputs?: readonly string[];
  /** The inbox cards to hand the run (`nemia start --card`), by name, beside this one. */
  cards?: readonly string[];
  /** The steps its run is gated at (`nemia start --gate`), beside the card's own `gate:`. */
  gates?: readonly string[];
  /** The model each step it names runs on in its run alone (`nemia start --model`), over the card's own `model:` for the same step. */
  models?: RunModels;
  /** The start's label edits (`nemia start --label`), over the card's own `labels:` and what its runs agree on. */
  labels?: readonly string[];
  /** The card trigger that queued the card, which the run records as where it came from (`from.trigger`): the queue's start alone. */
  trigger?: string;
  /**
   * Whether a run has succeeded or been released, read once for the start: given, the cards of the card's `after:` not released are
   * answered on `waitedOn`, and
   * the card started all the same; absent, none is read.
   */
  released?: RunReleased;
};

/**
 * What `startFromInbox` did: the run and the card it started, which stays in the inbox and lists as `started` while the run's record
 * stands. `queueLeft` says why a queued card still carries its `queued:` line, when taking it off failed: the record keeps it from the
 * queue all the same (`queueOrder`).
 *
 * `ignoredRepo` is an old card's own `repo:`, whenever it carries one: `repo:` is retired, and no start reads it (`ignoredRepoLine`). The
 * run is started all the same, on the repository its factory places it on, and the line says the path was not read: said, not refused,
 * since an old card on disk would be stranded by a refusal.
 *
 * `waitedOn` is the cards of its `after:` that had not released their waiters, on a start that is not the queue's (`released` given): a
 * person's start goes
 * ahead of the wait, and says so.
 */
type InboxStarted = { run: StartedRun; card: InboxCard; ignoredRepo?: string; queueLeft?: string; waitedOn?: string[] };

/**
 * Where a card is started: its workflow's name — `opts.workflow`, else the card's `workflow:` where it is a name — the repository, and the
 * workflow's folder, found in the factory's tree where it has one, then in the repository. In a factory (`filed`) the repository is the one
 * its wiring names for the workflow (`wiredRepo`), never the card's `repo:` nor `opts.callerRepo`; in the default factory, `callerRepo`.
 *
 * Refused by name, `Invalid`: a `workflow` given that is no workflow's name (`cardWorkflowRefusal`); none named — none at all, or an old
 * card's path — naming the workflows offered and the card by its name, which a start takes on this machine and on another's alike
 * (`noWorkflowRefusal`); a workflow the factory does not offer (`unattachedRefusal`) or names no repository for (`workflowRepoRefusal`'s
 * words, naming `nemia edit factories/<factory>`); and a card's workflow whose folder does not load, in the card's
 * words.
 */
const cardPlace = Effect.fn('cardPlace')(function* (
  opts: Pick<InboxStart, 'workflow' | 'callerRepo'>,
  card: InboxCard,
  filed: Factory | undefined,
) {
  const refusedWorkflow =
    opts.workflow === undefined ? undefined : cardWorkflowRefusal('--workflows', opts.workflow, 'Nothing was started.');
  if (refusedWorkflow !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Card', name: card.name, causes: [{ reason: 'FieldValueInvalid', field: 'spec.workflow' }] },
        message: refusedWorkflow,
      }),
    );
  const name = opts.workflow ?? cardWorkflowName(card.workflow);
  if (name === undefined) {
    const dir = path.join(opts.callerRepo, 'workflows');
    const offered =
      filed === undefined ? { by: dir, workflows: workflowsIn(dir) } : { by: `the factory ${filed.name}`, workflows: filed.workflows };
    return yield* Effect.fail(
      new WorkflowError([
        { reason: 'FieldValueNotFound', field: 'workflow', message: noWorkflowRefusal(card, card.name, offered, card.workflow) },
      ]),
    );
  }
  return yield* workflowPlace({ filed, name, callerRepo: opts.callerRepo, card: opts.workflow === undefined ? card : undefined });
});

/**
 * The factory a card in `file` is started in: `opts.factory`, else the card's own `factory:` (`named`). Refused, `Invalid`: neither, unless
 * `StoreConfig`'s `defaultFactoryStarts` (`unfactoredCardRefusal`), and the default factory (`defaultStartRefusal`), which no run is
 * started in.
 */
const cardFactory = Effect.fn('cardFactory')(function* (
  opts: Pick<InboxStart, 'factory' | 'fix'>,
  named: string | undefined,
  file: string,
  card: string,
) {
  const factory = opts.factory ?? named;
  if (factory === undefined && !(yield* setting('defaultFactoryStarts')))
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Card', name: card, causes: [{ reason: 'FieldValueRequired', field: 'metadata.namespace' }] },
        message: unfactoredCardRefusal(file, yield* filedNames(), opts.fix),
      }),
    );
  if (factory === DEFAULT_NAMESPACE) {
    const fix = opts.factory === undefined ? `\`factory: <name>\` in ${file}` : (opts.fix ?? '<name>');
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Card', name: card, causes: [{ reason: 'FieldValueNotSupported', field: 'metadata.namespace' }] },
        message: defaultStartRefusal(fix, yield* filedNames()),
      }),
    );
  }
  return factory;
});

/**
 * `nemia start <inbox>/<name>.md`, and the board's start of a card: a card out of the inbox started with `start()`, `from: { inbox: <name>
 * }` on its record. The card is kept, and lists as `started` while that record stands; a queued one has its `queued:` line taken off, so
 * that the tick never starts it again, even once the run is forgotten.
 *
 * The brief is `brief`, or else the card's body. The factory is `factory`, else the card's `factory:`. The workflow is `workflow`, else the
 * card's `workflow:`, by its name; the repository is the one the factory's wiring names for it, else its only one, and for a card of the
 * default factory `callerRepo` (`cardPlace`) — never the card's `repo:`, retired, which is said on `ignoredRepo` whenever the card carries
 * one. `start()` judges the factory.
 * The run is gated at the card's `gate:` and at `gates`, the card's first; a step both name is gated once. Its steps run on the card's
 * `model:` and on `models`, a step both name on `models`' (`withModels`), each refused as `start()` refuses a `--model`, in the words of
 * the card's line where it said the step's (`modelSaid`).
 *
 * The record is written first, so taking `queued:` off, should it fail, leaves a card the record keeps out of the queue; it says so in
 * `queueLeft`. A started card is not started again (`startedRefusal`). Refused by name before anything is written, exit 2: a name that is
 * not a card's (`inboxNameRefusal`), a card not there (`NotFound`) — naming the cards there are — a card that does not read, a card already
 * started (`Conflict`), no factory from either — `Invalid`, naming the line to write and `fix` (`unfactoredCardRefusal`), unless
 * `StoreConfig`'s `defaultFactoryStarts` — or the default factory named (`defaultStartRefusal`), what `cardPlace` refuses — no workflow by
 * its name, one the factory does not offer or wires no repository for, one that does not load — a `gate:` naming no step of it, in the
 * card's words, a `from:` naming a run the store does not have or one also waited
 * on (`contextRefusal`), and a `brief` with nothing in it. The run is handed as context the card's `from:` and `context`, in that order.
 * And refused as `start()` refuses it: an `--after`, an `--input` or a `--gate` it refuses, or a factory not there. The card's files
 * (`files:`) are copied into the run's `inputs/` under their names in the card, beside `inputs`: a File its factory no longer keeps,
 * or one whose name an `--input` takes too, is refused before anything is written (`inputRefusal`), naming `nemia inbox attach`.
 */
export const startFromInbox = Effect.fn('startFromInbox')(function* (opts: InboxStart) {
  const refused = inboxNameRefusal(opts.name);
  if (refused) {
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Card', name: opts.name, causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] },
        message: refused,
      }),
    );
  }
  const door = yield* CardDoor;
  const runs = yield* RunDoor;
  const name = CardName.read(opts.name);
  const file = yield* door.cards.where(name);
  const text = yield* door.cards.read(name);
  if (text === null) {
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Card', name: opts.name },
        message: `${noCardLine(opts.name, yield* inboxCards())} Start one of those — nemia start <name> — or park the idea first: nemia inbox add "<idea>".`,
      }),
    );
  }
  const card = parseInboxCard(`${opts.name}.md`, text);
  const claims = yield* runs.runs.claims();
  const started = (yield* runs.runs.list()).filter((r) => r.from?.inbox === card.name && holdsItsCard(r, claims)).map((r) => r.id);
  if (started.length)
    return yield* Effect.fail(
      new Conflict({ details: { kind: 'Card', name: card.name, users: started }, message: startedRefusal(card, file, started) }),
    );

  const factory = yield* cardFactory(opts, card.factory, file, card.name);
  const filed = yield* factoryOrNone(factory);
  const { repo, workflowDir } = yield* cardPlace(opts, card, filed);
  if (opts.brief !== undefined && !opts.brief.trim()) {
    throw new WorkflowError([
      {
        reason: 'FieldValueRequired',
        message: `${card.file}: the brief given in place of the card's body is empty. Give what the run is asked to do, or leave it out, and the run is asked what the card says.`,
      },
    ]);
  }
  const gates = yield* cardGates(card, opts.gates ?? [], workflowDir, repo, filed);
  const ids = new Set(yield* runs.runs.ids());
  const context = cardContext(card, opts, (id) => ids.has(id));

  const cardFiles = yield* cardFilesAt(yield* StoreRoot, card);
  const waitedOn = yield* waitedOnNow(card, opts.released);

  const run = yield* startRun({
    brief: opts.brief?.trim() ?? card.body,
    repo,
    repoNamed: false,
    workflowDir,
    isolate: opts.isolate,
    after: opts.after,
    ...(context.length ? { context } : {}),
    inputs: opts.inputs,
    ...(cardFiles.length ? { cardFiles } : {}),
    cards: opts.cards,
    from: { inbox: card.name, ...(opts.trigger === undefined ? {} : { trigger: opts.trigger }) },
    ...(gates.length ? { gates } : {}),
    ...cardModels(card, opts.models),
    ...(factory !== undefined ? { factory } : {}),
    labels: { ...(card.labels !== undefined ? { card: card.labels } : {}), edits: opts.labels ?? [] },
  });
  const queueLeft = card.queued === undefined ? undefined : yield* takeQueueOff(name, file);
  return startedOf(run, card, queueLeft, waitedOn);
});

/** What `startFromInbox` answers of the run started from `card`: what is said beside it, each where there is something to say. */
const startedOf = (run: StartedRun, card: InboxCard, queueLeft: string | undefined, waitedOn: readonly string[]) => {
  const out: InboxStarted = {
    run,
    card,
    ...(card.repo !== undefined ? { ignoredRepo: card.repo } : {}),
    ...(queueLeft !== undefined ? { queueLeft } : {}),
    ...(waitedOn.length ? { waitedOn: [...waitedOn] } : {}),
  };
  return out;
};

/**
 * A started card's `queued:` line taken off, so the tick never starts it again — read again first, so a card gone since is not written
 * back and an edit made since is kept, its paths not judged, as `nemia inbox queue --off` takes it off. Why it is still there, when that
 * failed.
 */
const takeQueueOff = (name: CardName, file: string) =>
  Effect.gen(function* () {
    const door = yield* CardDoor;
    const now = yield* door.cards.read(name);
    if (now === null) return undefined;
    const card = parseInboxCard(`${name}.md`, now);
    if (card.queued !== undefined) yield* door.cards.rewrite(name, queuedText(card, null));
    return undefined;
  }).pipe(Effect.catchCause((cause) => Effect.succeed(`${file} keeps its queued: line — ${(Cause.squash(cause) as Error).message}`)));

/**
 * The steps a card's run is gated at: its `gate:` first, then `flags`, a step both name once — refused as the card's line when no step,
 * its workflow's steps read as the start reads them (`startedSteps`): in `filed`, with the agents it hires into them.
 */
const cardGates = Effect.fn('cardGates')(function* (
  card: InboxCard,
  flags: readonly string[],
  workflowDir: WorkflowDir,
  repo: string | undefined,
  filed: Factory | undefined,
) {
  if (card.gate !== undefined) {
    const steps = yield* startedSteps(workflowDir, repo, filed);
    const refusedGate = gateRefusal([card.gate], steps, (step) => `${card.file}: \`gate: ${step}\``);
    if (refusedGate)
      return yield* Effect.fail(
        new WorkflowError([{ reason: 'FieldValueInvalid', message: `${refusedGate} Correct the line, or delete it.` }]),
      );
  }
  return [...(card.gate !== undefined && !flags.includes(card.gate) ? [card.gate] : []), ...flags];
});

/**
 * The models a card's run is started with: its `model:`, and `flags` (`--model`) over it for the same step, each said where it was
 * (`modelSaid`); none where neither names one.
 */
const cardModels = (card: InboxCard, flags: RunModels | undefined) => {
  const models = { ...card.model, ...flags };
  return (Object.keys(models).length ? { models, modelSaid: (step) => modelSaid(card, flags, step) } : {}) satisfies {
    models?: RunModels;
    modelSaid?: (step: string) => string;
  };
};

/** Where a card's run was told a step's model: the card's `model:` line, unless the start's `--model` names that step too. */
const modelSaid = (card: InboxCard, flags: RunModels | undefined, step: string) =>
  flags?.[step] !== undefined || card.model === undefined
    ? `--model ${step}=${flags?.[step] ?? ''}`
    : `${card.file}: \`model: ${modelsText(card.model)}\``;

/**
 * The runs a card's run is handed as context: its `from:`, then `opts.context`, a run both name once — refused as `contextRefusal` says.
 */
function cardContext(card: InboxCard, opts: InboxStart, exists: (id: string) => boolean) {
  const refusedFrom = contextRefusal(card.from ?? [], opts.after ?? [], exists, undefined, `${card.file}: from:`, 'spec.from');
  if (refusedFrom) throw refusedFrom;
  return [...new Set([...(card.from ?? []), ...(opts.context ?? [])])];
}

/**
 * The tries in `names` of cards `listing` does not list as tried — no longer queued as they were — removed; one that cannot be is left for
 * a later pass.
 */
const dropStaleTries = (names: Iterable<string>, listing: readonly CardListing[]) =>
  Effect.gen(function* () {
    const door = yield* CardDoor;
    for (const name of names) {
      if (listing.some((l) => l.name === name && l.tried)) continue;
      yield* Effect.ignoreCause(door.tries.drop(CardName.read(name)), {
        log: 'Unhandled',
        message: `the stale try of the card ${name} could not be removed: a later pass removes it`,
      });
    }
  });

/**
 * The repository a queued card's line names (`on`), when it was tried on the daemon's (`fromDaemon`), which only a card of the default
 * factory is: none where that card is refused wherever a daemon runs, unless `WF_DEFAULT_FACTORY_STARTS=1` starts it there.
 */
const daemonsRepo = (card: Pick<InboxListing, 'factory'>, on: string, fromDaemon: boolean, defaultStarts: boolean) =>
  fromDaemon && (card.factory !== null || defaultStarts) ? { on } : {};

/**
 * What a card a trigger queued starts with: the trigger's target where the card names no workflow, and the first trigger that queued it,
 * which its run records; nothing for a card queued by hand.
 */
const triggeredStart = (card: Pick<InboxListing, 'workflow' | 'queued'>) => {
  const by = card.queued?.by?.[0];
  if (by === undefined) return {};
  const target = card.workflow === null ? card.queued?.workflow : undefined;
  return { trigger: by, ...(target === undefined ? {} : { workflow: target }) };
};

/**
 * Whether a run has released its waiters — it succeeded, or a person released them (`keptParent` over a pass's `Parents`, so each run is
 * read once): what the cards' waits read through. A read that fails releases nothing: the card waits, and the next pass reads it again.
 */
export type RunReleased = (run: string) => Effect.Effect<boolean>;

/**
 * Whether each run has released its waiters, read through `parents` with the engine `e`, each run once for as long as `parents` stands
 * (`keptParent`): a run whose read fails has released none.
 * @param e The engine, which a run's tasks are read through.
 * @param parents The pass's runs read so far.
 */
export const releasedThrough = (e: Engine, parents: Parents) =>
  ((id: string) =>
    keptParent(id, parents.read).pipe(
      Effect.map((p) => p.standing.kind === 'released'),
      over(e),
      Effect.orElseSucceed(() => false),
    )) satisfies RunReleased;

/**
 * The inbox folder's entries, each with its parse as the informer keeps it (`cardsRead`): a card is parsed once per change of its text,
 * across passes and requests; with no informer, entries as read, parsed afresh by whoever lists them.
 * @param memo The informer's card parses, none where the caller keeps none.
 * @param verify Whether a kept parse is parsed afresh too (`WF_VERIFY_REST`).
 */
const entriesRead = Effect.fnUntraced(function* (memo: CardReads | undefined, verify: boolean) {
  return cardsRead(memo, verify, yield* (yield* CardDoor).cards.entries());
});

/**
 * The entries as a start by hand or a request with no pass reads them: through the informer where there is one. A pass reads them once
 * with `passCards`.
 */
const entriesNow = Effect.fnUntraced(function* () {
  return yield* entriesRead((yield* Informer)?.cards, yield* setting('verifyRest'));
});

/** The inbox's entries as a pass reads them: each card with its filing and, where a memo keeps it, its parse. */
export type PassCards = readonly (CardEntry & ReadFile)[];

/**
 * The inbox folder's entries a tick pass reads once and hands to both `inboxNow` and `startQueued`, each with its parse as `memo` keeps it
 * (`cardsRead`): the informer's where the process has one, else the working set's, so a pass over unchanged cards parses none.
 * @param memo The card parses kept across passes.
 * @param verify Whether a kept parse is parsed afresh too (`WF_VERIFY_REST`).
 */
export const passCards = (memo: CardReads, verify: boolean) => entriesRead(memo, verify);

/**
 * `runs`, the runs a pass holds, and the run each card of `files` was started from that it does not hold — a card's run that finished
 * and left the working set — found by the card's claim (`runs.fromCards`) and kept in `kept`, so each is read once. Only a card another
 * card waits on (`after:`) is looked for, since the waiting card needs to know whether its run is released: a store of many finished
 * cards reads none of them for a start. A card nothing was started from is asked again on every call, by its claim alone.
 * @param files The inbox folder's entries.
 * @param runs The runs the pass holds.
 * @param kept The runs found by their card, by the card's name, kept across calls; none where the caller keeps none.
 */
const withCardRuns = Effect.fnUntraced(function* (files: readonly ReadFile[], runs: readonly Run[], kept: Map<string, Run> = new Map()) {
  const covered = new Set(runs.flatMap((run) => (run.from === undefined ? [] : [run.from.inbox])));
  const wanted = namedAfter(files, (name) => covered.has(name) || kept.has(name)).filter((name) => !covered.has(name) && !kept.has(name));
  if (wanted.length > 0) for (const run of yield* (yield* RunDoor).runs.fromCards(wanted)) if (run.from) kept.set(run.from.inbox, run);
  const held = new Set(runs.map((run) => run.id));
  return [...runs, ...[...kept.values()].filter((run) => !held.has(run.id))] satisfies Run[];
});

/** A run's release that reads none: every run is read as not released, so a card that waits on a known card is never started for it. */
const NONE_RELEASED: RunReleased = () => Effect.succeed(false);

/**
 * The names of the cards the inbox's cards not yet started wait on (`after:`), each once; none where no such card names one.
 * @param files The inbox folder's entries, each with its text.
 * @param started Whether a run was started from a card, by its name.
 */
const namedAfter = (files: readonly ReadFile[], started: (name: string) => boolean) => {
  const named = files.flatMap(({ file, text, read: given }) => {
    if (!file.endsWith('.md') || started(file.slice(0, -'.md'.length))) return [];
    const read = given ?? cardOrWhy(file, text);
    return 'card' in read ? (read.card.after ?? []) : [];
  });
  return [...new Set(named)];
};

/** What the waits read of a run: its id, its card, the run that started it, when it was made and its steps. */
type WaitedRuns = Pick<Run, 'id' | 'from' | 'steps'> & Worked;

/**
 * Whether a run passed its work on to another card (`StepRecord.sent` of a card node that filed a copy): its own success then releases no
 * waiter; the card it filed is judged instead. A run whose node started runs is not: those runs are its work (`cardWork`), judged beside
 * it. A card node that sent the run's own card back passed nothing on: the card is judged by the runs that hold it.
 */
const sentCard = (run: Pick<Run, 'steps' | 'from'>) =>
  Object.values(run.steps).some((s) => s.sent !== undefined && 'card' in s.sent && s.sent.card !== run.from?.inbox);

/** The names of the cards the inbox folder holds, from its entries. */
const inboxNamesOf = (files: readonly ReadFile[]) =>
  new Set(files.filter((f) => f.file.endsWith('.md')).map((f) => f.file.slice(0, -'.md'.length)));

/**
 * The cards a run passed its work on to: the card each workflow node of its steps filed (`StepRecord.sent`) and the card it was sent on as
 * (`resentCardName`), where the inbox has it.
 * @param inInbox The names of the cards the inbox holds.
 * @param run The run.
 */
const onwardCards = (inInbox: ReadonlySet<string>, run: Pick<Run, 'id' | 'steps' | 'from'>) => [
  ...Object.values(run.steps).flatMap((s) =>
    s.sent === undefined || !('card' in s.sent) || s.sent.card === run.from?.inbox ? [] : [s.sent.card],
  ),
  ...(inInbox.has(resentCardName(run.id)) ? [resentCardName(run.id)] : []),
];

/**
 * The runs the waits read (`waitingOf`), read by id and no others: those of the work of each card named in an `after:` of a card not yet
 * started, and of each card those runs passed their work on to, found among `rows`, the runs the status memory knows with their card links.
 * @param files The inbox folder's entries.
 * @param rows Every run the status memory holds, with the card it was started from and the run that started it.
 */
const waitedRunsRead = Effect.fnUntraced(function* (files: readonly ReadFile[], rows: readonly Worked[]) {
  const door = (yield* RunDoor).runs;
  const claims = yield* door.claims();
  const work = workRuns(rows, claims);
  const started = new Set(rows.flatMap((row) => (row.from === undefined || !holdsItsCard(row, claims) ? [] : [row.from.inbox])));
  const inInbox = inboxNamesOf(files);
  const read = new Map<string, Run>();
  const seen = new Set<string>();
  const queue = namedAfter(files, (name) => started.has(name));
  for (let i = 0; i < queue.length; i++) {
    const name = queue[i];
    if (name === undefined || seen.has(name)) continue;
    seen.add(name);
    const own = cardWork(name, work);
    for (const id of own.filter((card) => !read.has(card))) {
      const run = yield* door.find(RunId.read(id));
      if (run !== undefined) read.set(id, run);
    }
    queue.push(...own.flatMap((id) => onwardCards(inInbox, read.get(id) ?? { id, steps: {} })));
  }
  return { runs: [...read.values()], started, claims } satisfies {
    runs: readonly Run[];
    started: ReadonlySet<string>;
    claims: ReadonlyMap<string, CardClaim>;
  };
});

/**
 * What the listing reads of the cards a card waits on (`Waiting`), or undefined where no card not yet started names one in its `after:`,
 * which then costs nothing. From each card named, through the cards each run of it passed its work on to — the card each workflow node of
 * its steps filed (`StepRecord.sent`) and the card it was sent on as (`resentCardName`) where the inbox has it — each card's runs are read
 * for whether they were released, each once (`released`). A name is known where the inbox has a card of it or a run was started from it.
 * @param files The inbox folder's entries, each with its text.
 * @param runs The runs the waits read, with the cards they were started from and their steps: those of the cards reached, read by id
 * (`waitedRunsRead`), or the store's whole list where a caller has it.
 * @param released Whether a run has succeeded or been released, read once for the pass.
 * @param phaseOf A run's phase as read now, by id; undefined where it was not read.
 * @param started The cards a run that holds them was started from, as the status memory says, which count as started though `runs`
 * holds none of their runs.
 * @param claims The card claims the Run door holds, by card (`workRuns`): a card its run sent back reads as not started.
 */
export const waitingOf = Effect.fnUntraced(function* (
  files: readonly ReadFile[],
  runs: readonly WaitedRuns[],
  released: RunReleased,
  phaseOf: (run: string) => RunPhase | undefined = () => undefined,
  started: ReadonlySet<string> = new Set(),
  claims: ReadonlyMap<string, CardClaim>,
) {
  const byCard = new Map<string, WaitedRuns[]>();
  const work = workRuns(runs, claims);
  const byId = new Map(runs.map((run) => [run.id, run]));
  for (const card of new Set(runs.flatMap((run) => (run.from === undefined ? [] : [run.from.inbox])))) {
    byCard.set(
      card,
      cardWork(card, work).flatMap((id) => byId.get(id) ?? []),
    );
  }
  const roots = namedAfter(files, (name) => (byCard.get(name)?.length ?? 0) > 0 || started.has(name));
  if (!roots.length) return undefined;
  const inInbox = inboxNamesOf(files);
  const onwardOf = (run: Pick<Run, 'id' | 'steps'>) => onwardCards(inInbox, run);
  const looks = new Map<string, CardLook>();
  const queue = [...roots];
  for (let i = 0; i < queue.length; i++) {
    const name = queue[i];
    if (name === undefined || looks.has(name)) continue;
    const own = byCard.get(name) ?? [];
    const onward = [...new Set(own.flatMap(onwardOf))];
    const ran: { id: string; released: boolean }[] = [];
    for (const run of own) ran.push({ id: run.id, released: !sentCard(run) && (yield* released(run.id)) });
    looks.set(name, { known: inInbox.has(name) || own.length > 0, runs: ran, onward });
    queue.push(...onward);
  }
  const waiting: Waiting = {
    look: (name) => looks.get(name) ?? { known: inInbox.has(name) || byCard.has(name), runs: [], onward: [] },
    phaseOf,
  };
  return waiting;
});

/**
 * The cards of `card`'s `after:` that have not released their waiters, by name, as the inbox lists them now: what a start by hand
 * answers on `waitedOn`.
 * @param card The card started.
 * @param released Whether a run has succeeded or been released; none read, and no card answered, where not given.
 */
const waitedOnNow = Effect.fnUntraced(function* (card: InboxCard, released: RunReleased | undefined) {
  if (released === undefined || !card.after?.length) return [];
  const files = yield* entriesNow();
  const door = (yield* RunDoor).runs;
  const runs = yield* door.list();
  const claims = yield* door.claims();
  const listed = cardsListed(
    files,
    runs,
    new Map(),
    new Map(),
    undefined,
    yield* waitingOf(files, runs, released, undefined, undefined, claims),
    claims,
  );
  return (listed.find((l) => l.name === card.name)?.waits ?? []).map((w) => w.card);
});

/**
 * A card whose wait on the cards of its `after:` only a person can release, as the inbox lists it now: its factory (`default` for a
 * card that names none), its name, and what a person reads of each such wait (`waitSaid`) — what the feed says a stalled wait begun and
 * ended by.
 */
type StalledWait = { factory: string; card: string; waits: string[] };

/**
 * What the inbox owes the feed now: each card of a factory that the card triggers of its factory would send to two workflows (`clash`),
 * its factory, its name and the triggers that clash; and each card whose wait only a person can release (`StalledWait`). It reads no run
 * record of its own: a card's runs are the pass's `runs`, so a pass costs what is in flight; no clash where no factory has a card
 * trigger, and no wait where no card names one.
 * @param files The inbox folder's entries the pass read once (`passCards`).
 * @param held The runs the pass holds, which with the runs of the cards that left it say which cards were started and what each passed
 * its work on to.
 * @param released Whether a run has succeeded or been released, read once for the pass; none read, every run as not released, where not
 * given.
 * @param phaseOf A run's phase as the pass judged it, by id; undefined where it was not.
 * @param kept The runs of cards that finished and left the working set, by card, kept across passes.
 */
export const inboxNow = Effect.fn('inboxNow')(function* (
  files: PassCards,
  held: readonly Run[],
  released: RunReleased = NONE_RELEASED,
  phaseOf?: (run: string) => RunPhase | undefined,
  kept?: Map<string, Run>,
) {
  const door = yield* CardDoor;
  const runs: readonly WaitedRuns[] = yield* withCardRuns(files, held, kept);
  const factories = yield* readableFactories();
  const triggering = yield* triggeringOf(files, factories.values());
  const claims = yield* (yield* RunDoor).runs.claims();
  const waiting = yield* waitingOf(files, runs, released, phaseOf, undefined, claims);
  if (triggering === undefined && waiting === undefined) return { clashes: [], stalled: [] };
  const listed = cardsListed(files, runs, yield* door.tries.list(), factories, triggering, waiting, claims);
  const clashes = listed.flatMap((l) =>
    l.clash !== undefined && l.factory !== null ? [{ factory: l.factory, card: l.name, by: [...l.clash] }] : [],
  ) satisfies Array<{ factory: string; card: string; by: string[] }>;
  const stalled = listed.flatMap((l) => {
    const held = (l.waits ?? []).filter((w) => w.stalled);
    return held.length ? [{ factory: l.factory ?? DEFAULT_NAMESPACE, card: l.name, waits: held.map((w) => waitSaid(l.name, w)) }] : [];
  }) satisfies StalledWait[];
  return { clashes, stalled };
});

/**
 * The queue's next card started (`nextQueued`), one try: through `startFromInbox`, with the card's `workflow:` and `factory:`, on the
 * repository its factory's wiring names for its workflow, or for a card of the default factory `repo`, the daemon's — the one `queueRepo`
 * names, its refusal remembered on it (`''` where the factory names none, so a wiring that names one later is a new try), so its base is
 * its base branch as it is now, and its brief is frozen now. Undefined with no card to start. An old card's retired `repo:` is carried on
 * `ignoredRepo`, as `nemia start` says it: a tick's line (`queueLine`) is the only place a daemon's start is read. The result names the
 * repository (`on`) only for a card of the default factory, whose start turns on where the daemon runs — never for one refused wherever
 * the daemon runs (`unfactoredCardRefusal`, with no start's words), which lasts until the card names a factory.
 *
 * A start that does not happen is written down (`MissedStart`), and the card left as it is. A refusal — exit 2, the package's own, by name:
 * the workflow gone, the repository gone — lasts: no pass after it tries the card while it reads the same and would be tried on the same
 * repository, and the next card has its turn. Any other failure — git failing on the repository, say — is no verdict on the card: the next
 * pass tries it again, where it keeps its place, and a failure the same as the last pass's is said as `again`, and not written again. A
 * failure is said on one line, its lines joined by ` / `; a try that cannot be written is said all the same, and the next pass tries the
 * card again. The inbox (`files`, read once by the pass), the tries and, with a card queued, the factories are read once. A try written
 * for a card that is no longer queued as it was is removed on the way, or on a later pass when it cannot be.
 *
 * A card that waits on a card of its `after:` not released is not started (`queueOrder`), each run read through `released` — none released,
 * so none such started, where it is not given — and once the last lands, the next pass starts it from the base as it is then.
 */
export const startQueued = Effect.fn('startQueued')(function* (
  files: PassCards,
  repo: string,
  given?: readonly Run[],
  released: RunReleased = NONE_RELEASED,
  kept?: Map<string, Run>,
) {
  const door = yield* CardDoor;
  const runs = given === undefined ? yield* (yield* RunDoor).runs.list() : yield* withCardRuns(files, given, kept);
  const tries = yield* door.tries.list();
  const factories = yield* readableFactories();
  const triggering = yield* triggeringOf(files, factories.values());
  const claims = yield* (yield* RunDoor).runs.claims();
  const listing = cardsListed(
    files,
    runs,
    tries,
    factories,
    triggering,
    yield* waitingOf(files, runs, released, undefined, undefined, claims),
    claims,
  );
  yield* dropStaleTries(tries.keys(), listing);
  if (!queueOrder(listing).length) return undefined;
  const next = nextQueued(listing, repo, factories);
  if (!next) return undefined;
  const { repo: on, fromDaemon } = queueRepo(next, repo, factories);
  const where = daemonsRepo(next, on, fromDaemon, yield* setting('defaultFactoryStarts'));
  const tried = yield* Effect.exit(startFromInbox({ name: next.name, callerRepo: repo, ...triggeredStart(next) }));
  if (Exit.isSuccess(tried)) {
    const started = tried.value;
    const ignored = started.ignoredRepo !== undefined ? { ignoredRepo: started.ignoredRepo } : {};
    const left = started.queueLeft !== undefined ? { queueLeft: started.queueLeft } : {};
    return { card: next.name, run: started.run.id, ...ignored, ...left } satisfies QueueStarted;
  }
  const err = Cause.squash(tried.cause);
  const refused = (err as { exitCode?: number }).exitCode === 2;
  const why = (err instanceof Error ? err.message : String(err))
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' / ');
  const last = next.tried;
  if (!refused && last && !last.refused && last.why === why && last.repo === on)
    return { card: next.name, failed: why, again: true, ...where } satisfies QueueStarted;
  const card = files.find((f) => f.file === next.file);
  if (card) {
    const record: MissedStart = { at: new Date().toISOString(), text: card.text, repo: on, why, refused };
    yield* Effect.ignoreCause(door.tries.put(CardName.read(next.name), record), {
      log: 'Unhandled',
      message: `the try of the card ${next.name} could not be written: the next pass tries the card again`,
    });
  }
  return refused
    ? ({ card: next.name, refused: why, ...where } satisfies QueueStarted)
    : ({ card: next.name, failed: why, again: false, ...where } satisfies QueueStarted);
});

/**
 * Each run of a card's work (`cardWorkRuns`) with its phase, read from the `runs` table's columns alone: no run is listed or read
 * whole. A run whose row says no phase (a record of a run left unjudged, written before records kept one) is judged now, by id.
 * Answers the rows too, which the waits walk.
 * @param e The engine, which a phase judged now is read through.
 * @param how The store's root, which a phase judged now is read at.
 */
const cardRunsObserved = Effect.fnUntraced(function* (e: Engine, how: SummaryHow) {
  const keyspace = yield* keyspaceAt(keyspaceFile(yield* StoreRoot)).pipe(Effect.orDie);
  const held = yield* keyspace.rows.all<{
    readonly name: string;
    readonly card: string | null;
    readonly created_at: string | null;
    readonly phase: string | null;
    readonly parent: string | null;
    readonly node: string | null;
    readonly part: string | null;
  }>(`SELECT r.name, r.card, r.created_at, r.phase, c.parent, c.node, c.part FROM runs AS r
    LEFT JOIN run_children AS c ON c.child = r.name WHERE r.status IS NOT NULL`);
  const rows = held
    .map((row) => ({
      id: row.name,
      ...(row.card === null ? {} : { from: { inbox: row.card } }),
      ...(row.parent === null || row.node === null
        ? {}
        : { startedBy: { run: row.parent, node: row.node, ...(row.part === null || row.part === '' ? {} : { part: row.part }) } }),
      createdAt: row.created_at ?? '',
      phase: row.phase as RunObject['status']['phase'] | null,
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const door = (yield* RunDoor).runs;
  const runs: CardRun[] = [];
  for (const row of cardWorkRuns(rows)) {
    const { phase, ...rest } = row;
    if (phase !== null) {
      runs.push({ ...rest, phase });
      continue;
    }
    const run = yield* door.find(RunId.read(row.id));
    const [judged] = run === undefined ? [] : yield* judgedNow(e, how.home, [run]);
    if (judged !== undefined) runs.push({ ...rest, phase: judged.phase });
  }
  return { runs, rows } satisfies { runs: readonly CardRun[]; rows: readonly Worked[] };
});

/**
 * `nemia get cards`'s listing, each entry with its state (`inboxListing`): its cards and the tick's tries read through the Card door, the
 * factories that read, and each run a card was started from with its phase as the run controller recorded it (`cardRunsObserved`) — so a
 * started card reads its run's phase, never stored on the card. Reading a phase takes the engine, which `inbox.store.ts` does not import.
 */
const inboxJudgedAfresh = Effect.fnUntraced(function* (e: Engine, how: SummaryHow) {
  const door = yield* CardDoor;
  const entries = yield* entriesRead(how.memo.cards, how.verify);
  const tries = yield* door.tries.list();
  const { runs, rows } = yield* cardRunsObserved(e, how);
  const factories = yield* readableFactories();
  const claims = yield* (yield* RunDoor).runs.claims();
  const started = new Set(runs.flatMap((r) => (r.from?.inbox === undefined || !holdsItsCard(r, claims) ? [] : [r.from.inbox])));
  const waiting = namedAfter(entries, (name) => started.has(name)).length
    ? yield* Effect.gen(function* () {
        const read = yield* waitedRunsRead(entries, rows);
        return yield* waitingOf(entries, read.runs, requestReleased(e), undefined, read.started, read.claims);
      })
    : undefined;
  return inboxListing(entries, runs, tries, factories, yield* triggeringOf(entries, factories.values()), waiting, claims);
});

/**
 * What the inbox is judged on, read before it is judged: the keyspace head, which every write to a card, a try, a claim, a factory or a
 * run's record moves, and the informer's pass, which a run's phase is judged within.
 * @param memo The informer.
 */
const inboxKey = Effect.fnUntraced(function* (memo: SummaryHow['memo']) {
  return `${yield* (yield* CardDoor).cards.head()}|${memo.pass ?? ''}|${yield* keyspaceHead()}`;
});

/**
 * The inbox as `nemia get cards` and the Cards list read it now, each entry with its state and phase: judged afresh (`inboxJudgedAfresh`)
 * where the informer holds none of it, or it was judged on another keyspace head or pass, or no pass has started (a run still moving is
 * kept only within the pass that judged it, so before one every read is now); else the listing the informer kept, which is
 * a cache of that pure judgement and nothing more. Where `how.verify` (`WF_VERIFY_REST=1`) it is judged afresh each time too and a
 * difference from what the informer held dies. A caller that keeps no informer (a fresh one is empty) judges every read afresh.
 */
export const inboxJudged = Effect.fn('inboxJudged')(function* (e: Engine, how: SummaryHow) {
  if (how.memo.pass === undefined) return yield* inboxJudgedAfresh(e, how);
  const key = yield* inboxKey(how.memo);
  const kept = how.memo.inbox;
  if (kept !== undefined && kept.key === key && !how.verify) {
    how.memo.hits += 1;
    return kept.listing;
  }
  const listing = yield* inboxJudgedAfresh(e, how);
  if (kept !== undefined && kept.key === key && !isDeepStrictEqual(kept.listing, listing))
    return yield* Effect.die(
      new Error(
        'The informer answered the inbox differently from a fresh judgement (WF_VERIFY_REST): something it was judged on is not watched.',
      ),
    );
  how.memo.inbox = { key, listing };
  return listing;
});

/**
 * Whether each run has released its waiters for one request, each run once (`releasedThrough`).
 * @param e The engine.
 */
export const requestReleased = (e: Engine) => releasedThrough(e, passParents());
