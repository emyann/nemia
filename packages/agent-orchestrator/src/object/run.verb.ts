/**
 * The run as one object (`RunObject.Run`, run.model.ts), and its sub-resources: a step's tries, one try, its closeout and what it was told.
 * The object is built off one read of the run (`runReading`), a sub-resource off its judgement and its own step's streams alone
 * (`stepReading`, `triesReading`), and the object's status's run-level fields from the function the runs list calls
 * (`judgedFields`), so the object and the list say a run alike. The board reads the object, and a step's tries and told layers at their
 * sub-resources, each its own read.
 */
import type { RoleSubject } from 'objects';
import { gateHoldersNow } from '../gate/answer.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { holdOf } from '../wait-point/wait-point.ts';
import type { InputsWatchedBy } from '../rest/index.ts';
import { valueVersion } from '../digest/digest.ts';
import fs from 'node:fs';
import { Effect, Option, Schema } from 'effect';
import { Actor, type CardAct, type PartStandingWord, type ProposalAct, type StepProducts, type Storage, type WorkLeft } from 'objects';
import type { StepCost } from '../costs/index.ts';
import { budgetsAwait } from '../gate-budgets/gate-budgets.ts';
import { costsRead } from '../stats/rows.store.ts';
import { NOT_JUDGED, type Judged } from '../gate-changes/gate-changes.ts';
import { proposalsJudged } from '../gate-changes/judged.verb.ts';
import { over, asked, EngineService, type TaskView } from '../runtime-client.ts';
import { PlaceService } from '../place/place.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { workStands } from '../store-files/paths.store.ts';
import { runProducts } from '../store-files/read.verb.ts';
import { worktreesThere } from '../store-files/run-files.store.ts';
import { budgetOf, isRepositoryRun, overBudget, placeOf, type Run, stepSpend } from '../run.ts';
import { consumedOf } from '../workflow/index.ts';
import { LOOP_REPLIES, outputFields, type StepSpec } from '../workflow.ts';
import { Conflict, NotFound } from '../refusal/refusal.ts';
import type { Retry } from '../retry/index.ts';
import { stepRaise } from '../retry/index.ts';
import { gatesOf, stepStatus } from '../status/status.ts';
import { budgetWord } from '../money/money.ts';
import { runInputGraph } from '../summary/graph.ts';
import { bare, tryOf } from '../summary/reads.verb.ts';
import { atHarness, needsOf, spentOf, stepSaid } from '../summary/judged.verb.ts';
import { judgedFields } from '../summary/run-summary.verb.ts';
import type { UnjudgedStep } from '../summary/judgement.verb.ts';
import { resultBranches } from '../branches/branches.store.ts';
import { runLabels } from '../telemetry/telemetry.ts';
import { metadataLabels } from '../labels/labels.ts';
import { ranItself, runStartedAt } from '../timeline/index.ts';
import { stepAsksServed } from '../step-asks/served.verb.ts';
import { closeoutReader, consumption } from '../views/views.verb.ts';
import { phaseOfView } from '../views/views-words.ts';
import { checkingOf } from '../check/index.ts';
import type { Drift } from '../revisions/revisions.ts';
import { driftNow } from '../revisions/pin.verb.ts';
import { driftOf, gateOf, type StepTry } from '../resource/tries.verb.ts';
import { filedOf, type StepFiled, toldOf } from '../resource/told.verb.ts';
import { type LastSaid, lastLineOf } from '../resource/checks.verb.ts';
import { readOf, totalOf, usedOf } from '../resource/index.ts';
import type { Run as RunObject, RunSpec, RunStatus, RunStepStatus, StepTold } from './run.model.ts';
import { runNamespace } from '../run-list/index.ts';
import { firstSentence, prunedWords, type JoinPart } from '../record/record.ts';
import { joinWords, partsJoined } from '../joined/index.ts';
import { owedBy, type DutyTold } from '../duty/index.ts';
import { dutyTelling } from '../duty/duty.verb.ts';
import { setupOf } from '../setup/index.ts';
import { leftGoing, teardownOf } from '../teardown/index.ts';
import { prunedKept } from '../forget/prune/prune.ts';
import { commandWordsIn } from '../resource/tries.verb.ts';
import { partStops, stepStop } from '../step-stop/step-stop.verb.ts';
import { currentOf, raiseReads, runReading, type RunReading, stepReading, triesIn, triesReading } from './read.verb.ts';
import { keptBefore, saidOf, type Said } from '../say/say.ts';

/**
 * What `runObject` is handed beside its services: what a caller's reads keep between requests (`said`, where each blocked session's
 * conversation was last read), and `inRequest`, which runs the drift's program
 * (`driftNow`) and the judgement of the definition items behind a gate (`proposalsJudged`) over a request's own services, so it reads
 * the doors the api was given; without it the drift runs over the program's own.
 * `listed` judges the run as a list says it, which a board polls: no harness asked for a blocked session's last line, no drift read
 * through the doors and nothing of the files its steps left, so each step's `lastLine` is null, `kinds` empty and `products` absent
 * there, and the run read alone says them.
 */
export type RunReads = {
  readonly memo: { readonly said: LastSaid };
  readonly inRequest?: {
    (program: ReturnType<typeof driftNow>): Promise<readonly Drift[]>;
    (program: ReturnType<typeof proposalsJudged>): Promise<Judged>;
  };
  readonly listed?: boolean;
};

/** The object of a run, or why it is not judged, in the words the list says it with, and each step's word off its record. */
export type RunObjectAnswer = RunObject | { unjudged: string; steps: readonly UnjudgedStep[] };

/**
 * The short of a try (`TryShort`): its number, round and codes, how it signed off and its check's verdict.
 * @param t The try, as the step's tries read it.
 */
export const tryShort = (t: StepTry) => ({
  try: t.try,
  round: t.round,
  phase: t.phase,
  reason: t.reason,
  outcome: t.closeout?.outcome ?? null,
  summary: t.closeout?.summary ?? null,
  verdict: t.check?.verdict ?? null,
});

/** A step's frontmatter as the object's spec holds it, each null where the step does not set it. */
const specStepOf = (s: StepSpec) => ({
  name: s.name,
  after: [...s.after],
  consumes: consumedOf(s),
  produces: s.produces ?? null,
  loop: s.loop ?? null,
  rounds: s.rounds ?? null,
  harness: s.harness ?? null,
  model: s.model ?? null,
  effort: s.effort ?? null,
  context: s.context ?? null,
  place: s.place ?? null,
  resume: s.resume ?? null,
  fence: s.permissionMode ?? null,
  sandbox: s.sandbox ?? null,
  tools: s.tools ?? null,
  deadlineSeconds: s.deadlineSeconds ?? null,
  ...(s.agent?.name !== undefined ? { agent: s.agent.name } : {}),
  ...(s.waitsFor ? { waitsFor: [...s.waitsFor] } : {}),
  ...(s.output ? { fields: declaredFields(s) } : {}),
});

/**
 * The fields a step's declared output gives, in its schema's order, each with the shape its `x-shape` marked or null, as its closeout
 * serves them (`closeoutIn`): the loop's `replies` aside.
 */
const declaredFields = (s: StepSpec) =>
  outputFields(s)
    .filter((name) => name !== LOOP_REPLIES)
    .map((name) => ({ name, shape: s.output?.shapes?.[name] ?? null }));

/**
 * The frozen record as the object's `spec`: each step as the run froze it, its brief, where it works — its place, repository, base
 * commit, branch and worktrees, a folder run's work directory, its workflow folder and the agent a try from an agent's page tried — the
 * runs it waits on and is handed, and the card it was started from.
 */
const specOf = (run: Run, at: RunReading) =>
  ({
    steps: at.steps.map(specStepOf),
    brief: run.brief,
    place: placeOf(run),
    repo: run.repo ?? null,
    baseRef: run.baseRef ?? null,
    branch: run.branch ?? null,
    isolate: run.isolate ?? null,
    work: isRepositoryRun(run) ? null : run.workspace,
    workflowDir: run.workflowDir,
    try: tryOf(run, at.home),
    after: [...(run.after ?? [])],
    context: [...(run.context ?? [])],
    from: run.from ? { inbox: run.from.inbox } : null,
    startedBy: run.startedBy
      ? { run: run.startedBy.run, node: run.startedBy.node, ...(run.startedBy.part === undefined ? {} : { part: run.startedBy.part }) }
      : null,
  }) satisfies RunSpec;

/**
 * What a step's tries have cost, against its cap, and the raise of that cap the package takes — off the views already read, which hold
 * every try's task, with no observation of its own. `steps` are the workflow the run is judged by: a step it does not have has no
 * `budget:`. No raise on a run called off, pruned or held: a raise is asked with a try or a round, which the verb refuses while a hold
 * stands (`heldRefusal`).
 */
function costOf(run: Run, name: string, at: RunReading) {
  const { steps, views, judged } = at;
  const step = steps.find((s) => s.name === name);
  const spent = spentOf(stepSpend(run, name, judged.spendOf));
  const cap = step ? budgetOf(step, run) : undefined;
  const budget =
    step && cap !== undefined
      ? {
          usd: cap,
          said: budgetWord(cap),
          of: spent && `${spent.said} of ${budgetWord(cap)}`,
          over: Boolean(overBudget(step, run, judged.spendOf)),
        }
      : null;
  return { spent, budget, raise: step ? stepRaise(step, run, steps, raiseReads(run, views, steps), judged.spendOf) : null };
}

/**
 * What a step left, off the rows of its folders: in its files folder, as totals (`runProducts`), absent where the step has no such folder,
 * as one not filed yet has none, and on a list's item, which reads none of it; and in its work folder, where its current try's sign-off
 * left something there (`workLeft`).
 */
function filesOf(run: Run, step: string, { products, workLeft }: Pick<Left, 'products' | 'workLeft'>) {
  const kept = products.get(step);
  const left = workLeft.get(run.steps[step]?.taskId ?? '');
  return { ...(kept === undefined ? {} : { products: kept }), ...(left === undefined ? {} : { workLeft: left }) };
}

/** What the rows of a run's files and folders say of what is left of it. */
type Left = {
  /** What each step left in its files folder, by step; none for a list's item. */
  readonly products: ReadonlyMap<string, StepProducts>;
  /** What was left in a work folder, by the task that signed off last there; none for a status recorded, since each read lays its own. */
  readonly workLeft: ReadonlyMap<string, WorkLeft>;
  /** What the run holds on the disk; absent for a list's item. */
  readonly storage?: Storage;
};

/** What the engine filed a try with (`filedOf`), its fence in this layer's word. */
const filedIn = (filed: StepFiled | null) => filed && (({ permissionMode: fence, ...rest }) => ({ ...rest, fence }))(filed);

/** A try asked for, as the object says it. */
const askedOf = (r: Retry | undefined) =>
  r ? { try: r.try, mode: r.mode, model: r.model ?? null, message: r.message ?? null, stopFirst: r.stopFirst === true } : null;

/** What `nemia prune` took of a run: when, each worktree and what it held, and its artifacts; null for none. */
const prunedOf = (run: Run) =>
  run.pruned
    ? {
        at: run.pruned.at,
        worktrees: run.pruned.worktrees.map(({ path: p, bytes }) => ({ path: p, bytes })),
        artifacts: run.pruned.artifacts ? { at: run.pruned.artifacts.at, bytes: run.pruned.artifacts.bytes } : null,
        ...(run.pruned.work ? { work: { at: run.pruned.work.at, bytes: run.pruned.work.bytes } } : {}),
        said: `${prunedWords(run.pruned)}; ${prunedKept(run.pruned)}`,
      }
    : null;

/** What of a run is on disk: its worktrees or its work folder, a stat each and no git, and whether it keeps a file, as its rows say. */
const onDiskOf = (run: Run, home: string, files: boolean) => ({
  worktrees: isRepositoryRun(run) && worktreesThere(home, run.id),
  ...(isRepositoryRun(run) ? {} : { work: workStands(home, run.id) }),
  files,
});

/** What the sessions of every try of every step read, by price (`RunRead`), off the run's timeline; null where none of it was measured. */
const runRead = ({ clock, steps, names }: RunReading) =>
  readOf(
    totalOf(
      steps,
      names.flatMap((name) => (clock.steps[name] ?? []).flatMap((t) => (ranItself(t) ? [[name, t.used] as const] : []))),
    ),
  );

/**
 * What `runObject` read once for the run (`RunReading`), handed to each step's status, with what only the steps read: `costs`, what recent
 * runs of the workflow cost a step, is read only while a gate proposes budgets no one approved, and never for a list's item.
 */
type StepAt = RunReading & {
  readonly used: ReturnType<typeof consumption>;
  readonly said: LastSaid;
  readonly listed: boolean;
  readonly judgedItems: Judged;
  readonly costs: readonly StepCost[];
};

/**
 * The step `name`'s word, as `nemia decide` says it: `assess`'s on the judgement's read (`stepWords`), so the object and the decision say a
 * step alike; a step the run is not judged by (a `bare` one its record names) is worded off the views already read (`stepStatus`).
 */
const stepWord = ({ run, steps, views, judged }: StepAt, name: string) => {
  const judgedWord = judged.assessed.stepWords.get(name)?.status;
  if (judgedWord !== undefined) return judgedWord;
  const reads = raiseReads(run, views, steps);
  return stepStatus(bare(name), run, reads.phaseOf, reads.closeoutOf, reads.askedCloseout, steps, judged.spendOf, reads.verdictOf);
};

/** The steps `name` was filed without (`RunStepStatus.without`), where it was filed without any. */
const withoutServed = (run: Run, name: string) => {
  const record = run.steps[name];
  return record?.taskId && record.without?.length ? { without: [...record.without] } : {};
};

/** What stops the step for itself, as the step serves it (`stepStop`): nothing where nothing of its own does. */
const stopIn = (at: StepAt, name: string) => {
  const blocker = stepStop(at.judged, name);
  return blocker === undefined ? {} : { blocker };
};

/**
 * What a step at work is about, as the step serves it (`now`): the condition its check waits on, in one sentence (`Judged`'s `awaited`),
 * or, while its session runs, what its work was sent back for. Nothing for any other step.
 */
const nowIn = ({ run, judged }: StepAt, step: StepSpec | undefined) => {
  if (!step) return {};
  const awaited = judged.awaited.get(step.name);
  if (awaited !== undefined) return { now: awaited.words };
  const reason = judged.codes.get(step.name)?.reason;
  const why = reason === 'Running' ? run.steps[step.name]?.tries?.at(-1)?.sentBack?.message : undefined;
  return why === undefined ? {} : { now: `sent back: ${firstSentence(why)}` };
};

/** What a step whose reason is `Checking` is on, over all its checks (`checkingOf`), as the step serves it; nothing for any other step. */
const checkingIn = ({ run, judged, views }: StepAt, step: StepSpec | undefined) =>
  step && judged.codes.get(step.name)?.reason === 'Checking'
    ? {
        checking: checkingOf(
          run,
          step,
          (taskId) => phaseOfView(views.get(taskId)),
          (taskId) => views.get(taskId)?.state.attempts.at(-1)?.endedAt === null,
        ),
      }
    : {};

/** How many questions the step's closeout asks of a person it waits on (`Judged`'s `beside`), where it asks any. */
const asksOf = (judged: RunReading['judged'], name: string) => {
  const asks = judged.beside.get(name)?.asks;
  return asks ? { asks } : {};
};

/** What a step says of its run's routing, as the step serves it (`route`); nothing for a step that says none. */
const routeOf = (judged: RunReading['judged'], name: string) => {
  const route = judged.routes.get(name);
  return route === undefined ? {} : { route };
};

/** Where a part stands for its join, in the served word. */
const partStandingOf = ({ standing }: JoinPart) => {
  const over: PartStandingWord = standing.kind === 'released' && standing.by === 'hand' ? 'released' : 'succeeded';
  const open: PartStandingWord = standing.kind === 'yours' ? standing.why : 'waiting';
  return standing.kind === 'released' ? over : open;
};

/** A join as the Run serves it (`RunStepStatus.join`), off what its record last saw; nothing for a step that has none. */
const joinOf = (run: Run, name: string) => {
  const join = run.steps[name]?.join;
  if (join === undefined) return {};
  const { done, released, of, stopped, asking } = partsJoined(join.parts);
  const stops = new Map(partStops(run, name).map((stop) => [stop.run, { blocker: stop.blocker }]));
  const parts = join.parts.map((p) => ({
    part: p.part,
    run: p.run,
    standing: partStandingOf(p),
    state: p.state,
    needs: p.needs ?? null,
    needsYou: stopped.includes(p.run) || asking.includes(p.run),
    on: p.on ?? null,
    ...stops.get(p.run),
  }));
  return { join: { split: join.split, done, released, of, words: joinWords(join.parts), parts, passedAt: join.passedAt ?? null } };
};

/**
 * What a step sent, as the Run serves it (`RunStepStatus.sent`): the run its workflow node started, the runs it started for each part, or
 * the card a card node sent back, or what a card node did to each card of its list.
 */
const sentOf = (
  sent:
    | { run: string; at: string }
    | { runs: readonly { part: string; run: string; at: string }[] }
    | { card: string; at: string }
    | {
        cards: readonly { card: string; act: CardAct; message?: string }[];
        proposals?: readonly { item: string; proposal: string | null; act: ProposalAct; message?: string }[];
        at: string;
      }
    | undefined,
) => {
  if (sent === undefined) return {};
  if ('runs' in sent) return { sent: { runs: sent.runs.map((r) => ({ part: r.part, run: r.run, at: r.at })) } };
  if ('cards' in sent)
    return {
      sent: {
        cards: sent.cards.map((c) => ({ card: c.card, act: c.act, ...(c.message === undefined ? {} : { message: c.message }) })),
        ...(sent.proposals === undefined
          ? {}
          : { proposals: sent.proposals.map((p) => ({ item: p.item, proposal: p.proposal, act: p.act, message: p.message ?? null })) }),
        at: sent.at,
      },
    };
  return { sent: 'run' in sent ? { run: sent.run, at: sent.at } : { card: sent.card, at: sent.at } };
};

/** What the step asks of the person as it is served: read whole for one run, and as the pass read it, at a gate alone, for a list. */
const stepAsksIn = Effect.fnUntraced(function* (
  name: string,
  step: StepSpec | undefined,
  { e, run, steps, views, judged, listed }: StepAt,
) {
  const stepAsks =
    listed || !step
      ? (judged.asking.get(name)?.asks ?? [])
      : yield* stepAsksServed(run, step, steps, closeoutReader(views, run)(name), undefined, true).pipe(over(e));
  return stepAsks.length ? { stepAsks } : {};
});

/** Who said words, as `objects`' `Actor` reads what was kept with them. */
const actorKept = Schema.decodeUnknownOption(Actor);

/** Words as `saidOf` shows them, with who said them (`actor`) where the record holds one that reads. */
const saidBySomeone = <S extends { text: string; actor?: unknown }>({ actor, ...said }: S) => {
  const who = Option.getOrUndefined(actorKept(actor));
  return { ...saidOf(said), ...(who === undefined ? {} : { actor: who }) };
};

/**
 * What was said to the step's current try, in the order said: the words kept before anything of it was filed (`keptBefore`), then those
 * its task's journal holds (`journalled`), kept for its session or said to it. Each as `saidBySomeone` shows it.
 */
const saidTo = (run: Run, name: string, journalled: readonly Said[] = []) => [
  ...keptBefore(run, name).map((kept) => saidBySomeone({ ...kept, attempt: 1, after: null, ahead: true as const })),
  ...journalled.map(saidBySomeone),
];

/**
 * One step's status (`RunStepStatus`), off what `runObject` read once for the run (`StepAt`), its current try's short read off its tries.
 * One more observation for a blocked session's last line (`lastLineOf`).
 */
const stepStatusOf = Effect.fnUntraced(function* (name: string, at: StepAt) {
  const home = yield* StoreRoot;
  const { e, run, steps, views, judged, used, said: memoSaid, listed } = at;
  const taskId = run.steps[name]?.taskId ?? null;
  const judgedStep = steps.find((s) => s.name === name);
  const judgedContext = judgedStep?.context;
  const current = currentOf(home, at, name);
  const tries = triesIn(home, at, name, current);
  const latest = tries.find((t) => t.current);
  const lastLine = listed
    ? null
    : atHarness(current)
      ? yield* Effect.promise(() => lastLineOf(e, views, taskId, memoSaid))
      : commandWordsIn(judgedStep ?? bare(name), taskId, views, at.printed);
  const status: RunStepStatus = {
    name,
    ...stepSaid(judged, name),
    status: stepWord(at, name),
    ...sentOf(run.steps[name]?.sent),
    ...routeOf(judged, name),
    ...withoutServed(run, name),
    ...joinOf(run, name),
    current: latest ? tryShort(latest) : null,
    filed: filedIn(filedOf(run.steps[name], views, yield* StoreRoot)),
    taskId,
    workspace: run.steps[name]?.workspace ?? null,
    branch: run.steps[name]?.branch ?? null,
    note: judged.notes.get(name) ?? null,
    roundDue: judged.roundDue.has(name),
    ...needsOf(run, name, views, judged),
    lastLine,
    gate: gateOf(
      run,
      steps.find((s) => s.name === name) ?? bare(name),
      current.reason,
      steps,
      raiseReads(run, views, steps).closeoutOf,
      judged.spendOf,
      at.judgedItems,
      at.costs,
    ),
    ...stopIn(at, name),
    ...nowIn(at, judgedStep),
    ...checkingIn(at, judgedStep),
    said: saidTo(run, name, taskId ? views.get(taskId)?.state.said : undefined),
    asked: askedOf(judged.asked.get(name)),
    check: current.check,
    ...(current.checks === undefined ? {} : { checks: current.checks }),
    attempts: current.attempts,
    used: taskId ? usedOf(used[name], judgedContext) : null,
    ...costOf(run, name, at),
    ...asksOf(judged, name),
    ...(yield* stepAsksIn(name, judgedStep, at)),
  };
  return status;
});

/** Where the run's work ended up (`resultBranches`), where a result step has a branch. */
const resultOf = (run: Run, steps: readonly StepSpec[]) => {
  const result = resultBranches(run, steps);
  return result.length ? { result } : {};
};

/**
 * The object's run-level status beyond the list's judged fields, the graph and the steps: the rest the board shows but the
 * lines a person types, which are the command table's (`runLines`, lines.verb.ts), not the run's.
 */
const restOf = (run: Run, at: RunReading, kinds: readonly Drift[]) => {
  const { steps, judged, views } = at;
  return {
    startedAt: runStartedAt(run, views),
    cancelledAt: run.cancelledAt ?? null,
    ...(run.cancelledBy ? { cancelledBy: run.cancelledBy } : {}),
    pruned: prunedOf(run),
    onDisk: { worktrees: false, files: false },
    setup: [],
    teardown: null,
    owes: [],
    holdUntil: judged.holding ? [...(holdOf(run)?.until ?? [])] : [],
    read: runRead(at),
    waitingOnYou: judged.waitingOnYou,
    waitingOnYouWords: judged.waitingOnYouWords,
    ...(judged.asking.size ? { asking: [...judged.asking].map(([step, { waits, toDo, toFile }]) => ({ step, waits, toDo, toFile })) } : {}),
    gates: gatesOf(steps, run).map((step) => ({ step })),
    warning: null,
    kinds: [...kinds],
    ...resultOf(run, steps),
  } satisfies Partial<RunStatus>;
};

/**
 * The run as one object, `nemia/v1`'s `Run`: its name, when it was made and its whole map of labels (`metadataLabels`: its `workflow`,
 * its `factory` but the default, and a person's labels); the record it was started
 * with (`spec`); and what the package judges of it now (`status`) — the runs list's judged fields (`judgedFields`), the graph with its
 * `consumes` edges and its lists' counts (`runInputGraph`), its time as a whole and each step, and the rest the board
 * shows (`restOf`). Off one read of the run (`runReading`) — never a sub-resource's verb per step, each of which reads the run again —
 * or, when its steps do not read or a task it reads does not, why it is not judged, in the words the list says it with (`{ unjudged }`).
 * Unless `listed`, one more observation for each blocked session's last line (`lastLineOf`), and the kinds it is behind the files on
 * (`driftNow`) through the doors, over `inRequest`'s services where given. A program over the engine, the place and the store's root.
 */
export const runObject = Effect.fn('runObject')(function* (run: Run, { memo, inRequest, listed = false }: RunReads) {
  const at = yield* runReading(run);
  if ('unjudged' in at) return { unjudged: at.unjudged, steps: at.steps } satisfies RunObjectAnswer;
  return yield* runObjectOf(run, at, { said: memo.said, listed, ...(inRequest ? { inRequest } : {}) });
});

/**
 * The run's object (`runObject`) built off its reading in hand (`RunReading`), its parts no stamp watches read now (`diskPartsOf`): the
 * object before them (`runObjectCore`) with them laid over (`withDiskParts`).
 */
const runObjectOf = Effect.fnUntraced(function* (
  run: Run,
  at: RunReading,
  reads: { readonly said: LastSaid } & Pick<RunReads, 'inRequest' | 'listed'>,
) {
  const [row] = yield* (yield* RunDoor).runs.ended([run.id]);
  const ended = row !== undefined;
  const told = (yield* dutyTelling([run]))({ id: run.id, ended, factory: run.factory });
  const left = !isRepositoryRun(run) ? 'work' : run.isolate ? 'worktree' : null;
  const teardown = teardownOf({ ended, left, found: row?.found ?? null, duties: run.duties }, told);
  const core = yield* runObjectCore(run, at, reads);
  const roles = reads.listed ? [] : core.status.steps.flatMap(({ gate }) => (gate?.role === undefined ? [] : [gate.role.name]));
  const holders = yield* gateHoldersNow(run, [...new Set(roles)]);
  const products = reads.listed ? new Map<string, StepProducts>() : yield* runProducts(run.id);
  const keeps = yield* (yield* RunDoor).products.keeps(RunId.read(run.id));
  const folders = (yield* RunDoor).products;
  const workLeft = yield* folders.workLeft(run.id);
  const storage = reads.listed ? {} : { storage: yield* folders.storage(run.id) };
  const kept = { teardown, owes: owedBy(run.duties, ended), holders, told, keeps, products, workLeft, ...storage };
  return withDiskParts(core, diskPartsOf(run, at.home, at.folder, kept));
});

/** A digest of `value`, as every other kind's `resourceVersion` is taken (`valueVersion`). */
const runVersion = valueVersion;

/**
 * A run's metadata as its object carries it before a revision is given: its name, its namespace, when it was made and its whole map of
 * labels (`metadataLabels`).
 * @param run The run's record.
 */
export const runMetadataOf = (run: Run) => {
  const { factory, workflow } = runLabels(run);
  return {
    name: run.id,
    namespace: runNamespace(run.factory),
    creationTimestamp: run.createdAt,
    labels: metadataLabels({ workflow, factory, ...(run.labels !== undefined ? { labels: run.labels } : {}) }),
  };
};

/**
 * How many items a list a step signed off with holds, off the closeouts its views hold: undefined where the field is no list, or the
 * step's current try has not signed off.
 */
const listCountOf = (closeoutOf: ReturnType<typeof raiseReads>['closeoutOf']) => (maker: string, field: string) => {
  const list = closeoutOf(maker)?.output?.[field];
  return Array.isArray(list) ? list.length : undefined;
};

/**
 * The run's object before its disk parts (`withDiskParts`), built off its reading in hand (`RunReading`): what the RunList builds a run of
 * its page with, having judged and read the page in one batch, and keeps beside its judgement. Its `resourceVersion` is the digest of
 * what it holds (`runVersion`), which `withDiskParts` digests again with the parts it lays.
 */
export const runObjectCore = Effect.fnUntraced(function* (
  run: Run,
  at: RunReading,
  { said, inRequest, listed = false }: { readonly said: LastSaid } & Pick<RunReads, 'inRequest' | 'listed'>,
) {
  const kinds = listed ? [] : inRequest ? yield* Effect.promise(() => inRequest(driftNow(run))) : yield* driftNow(run);
  const judgedItems =
    listed || !inRequest
      ? NOT_JUDGED
      : yield* Effect.promise(() => inRequest(proposalsJudged(run, at.steps, raiseReads(run, at.views, at.steps).closeoutOf)));
  const measures = !listed && budgetsAwait(run, at.steps, raiseReads(run, at.views, at.steps).closeoutOf);
  const costs = !measures ? [] : (yield* costsRead(run)).steps;
  const stepAt: StepAt = { ...at, used: consumption(at.views, run), said, listed, judgedItems, costs };
  const steps = yield* Effect.forEach(at.names, (name) => stepStatusOf(name, stepAt), { concurrency: 'unbounded' });
  const metadata = runMetadataOf(run);
  const spec = specOf(run, at);
  const status: RunStatus = {
    ...judgedFields(run, at.judged, at.views, at.steps),
    graph: runInputGraph(at.steps, at.names, listCountOf(raiseReads(run, at.views, at.steps).closeoutOf)),
    steps,
    ...restOf(run, at, kinds),
  };
  const object: RunObject = {
    apiVersion: 'nemia/v1',
    kind: 'Run',
    metadata: { ...metadata, resourceVersion: runVersion({ metadata, spec, status }) },
    spec,
    status,
  };
  return object;
});

/**
 * The parts of a run's object that rest on the disk and on no input the informer checks, read on every request: what `nemia prune` would
 * find (`onDisk`, which a prune, the teardown or a hand removes with no stamp moved), where its teardown stands (`teardown`, off its
 * row), the duties of its factory's programs it owes (`owes`, off their rows), where its setup stands (`setup`, which looks for a
 * worktree only of a run still in play, a run that is over being read off its record), what each step left in its files folder and in its
 * work folder (`files`), what the run holds on the disk (`storage`, undefined on a list's item), and what the workflow folder as it loads
 * now says against the run (`warning`); and who holds each role its gates name, by the bindings as they stand (`holders`),
 * none on a list's item.
 */
export type RunDiskParts = {
  readonly onDisk: RunStatus['onDisk'];
  readonly setup: (over: boolean) => RunStatus['setup'];
  readonly teardown: RunStatus['teardown'];
  readonly owes: RunStatus['owes'];
  readonly warning: RunStatus['warning'];
  readonly files: (step: string) => Pick<RunStepStatus, 'products' | 'workLeft'>;
  readonly storage: Storage | undefined;
  readonly holders: ReadonlyMap<string, readonly RoleSubject[]>;
};

/** Whether two types are one. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/**
 * The parts read on every request are exactly the inputs `RUN_INPUTS` says a request watches: one added there fails the typecheck here.
 * @public
 */
export const diskPartsHeld: Same<keyof RunDiskParts, InputsWatchedBy<'request'>> = true;

/**
 * The disk parts of `run` (`RunDiskParts`), off the store's root `home` and its workflow `folder` as it loads now (`workflowsOf`).
 * @param run The run's record.
 * @param home The store's root.
 * @param folder The run's workflow folder as it loads now: its steps, or the warning of why it does not load.
 * @param kept What its rows say: where its teardown stands (`teardownOf`), null for a status recorded, which each read lays its own over;
 * what it owes (`owedBy`); who holds each role its gates name (`gateHoldersNow`); what its programs' duties are told against; whether it
 * keeps a file (`keeps`); and what is left of it (`Left`).
 */
export const diskPartsOf = (
  run: Run,
  home: string,
  folder: RunReading['folder'],
  kept: Pick<RunDiskParts, 'teardown' | 'owes' | 'holders'> & {
    readonly told: DutyTold;
    readonly keeps: boolean;
  } & Left,
) =>
  ({
    onDisk: onDiskOf(run, home, kept.keeps),
    setup: (over) => setupOf(run, over ? () => true : fs.existsSync, kept.told),
    teardown: kept.teardown,
    owes: kept.owes,
    holders: kept.holders,
    warning: folder.steps ? driftOf(run, folder.steps) : folder.warning,
    files: (step) => filesOf(run, step, kept),
    storage: kept.storage,
  }) satisfies RunDiskParts;

/**
 * The object before its disk parts (`runObjectCore`) with them laid over (`RunDiskParts`): a new object, the one handed in left as it
 * was, since a kept one is shared. Its `resourceVersion` is the core's digested with the parts laid (`runVersion`), so it moves when
 * either does; laid twice, the version is digested twice, so it is laid on the core alone.
 * @param object The run's object before its disk parts, left as it is.
 * @param parts The disk parts laid over it.
 */
export const withDiskParts = (object: RunObject, parts: RunDiskParts) => {
  const laid = object.status.steps.map((step) => ({ step, files: leftGoing(parts.files(step.name), parts.teardown) }));
  const setup = parts.setup(object.status.state === 'finished');
  const resourceVersion = runVersion({
    core: object.metadata.resourceVersion,
    onDisk: parts.onDisk,
    setup,
    teardown: parts.teardown,
    owes: parts.owes,
    warning: parts.warning,
    files: laid.map(({ files }) => files),
    ...(parts.storage && { storage: parts.storage }),
    ...(parts.holders.size > 0 && { holders: [...parts.holders] }),
  });
  const gateWith = (gate: RunStepStatus['gate']) => {
    const held = gate?.role && parts.holders.get(gate.role.name);
    return gate?.role && held ? { ...gate, role: { ...gate.role, holders: held } } : gate;
  };
  return {
    ...object,
    metadata: { ...object.metadata, resourceVersion },
    status: {
      ...object.status,
      onDisk: parts.onDisk,
      setup,
      teardown: parts.teardown,
      owes: parts.owes,
      warning: parts.warning,
      ...(parts.storage && { storage: parts.storage }),
      steps: laid.map(({ step, files }) => ({ ...step, gate: gateWith(step.gate), ...files })),
    },
  };
};

/** The run `runId`'s one read for its step `step` (`stepReading`): refused where the run is not judged, or has no such step. */
const stepRead = Effect.fnUntraced(function* (runId: string, step: string) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(runId));
  const at = yield* stepReading(run);
  if ('unjudged' in at)
    return yield* Effect.fail(
      new Conflict({
        details: { kind: 'Run', name: runId },
        message: `Run ${runId} is not judged: ${at.unjudged}. Mend what that names, then ask again.`,
      }),
    );
  if (!at.names.includes(step))
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: runId, causes: [{ reason: 'FieldValueNotFound', field: `steps[${step}]` }] },
        message: `Run ${runId} has no step '${step}': it has ${at.names.join(', ')}. Type \`nemia step ${runId} <step>\` with one of them.`,
      }),
    );
  return at;
});

/** The step's try `asked` (its latest when none is asked), or the refusal naming the tries it has. */
const tryIn = (runId: string, step: string, tries: readonly StepTry[], asked: string | undefined) => {
  const n = asked === undefined ? tries.at(-1)?.try : Number(asked);
  const found = tries.find((t) => t.try === n);
  if (found) return Effect.succeed(found);
  const has = tries.length ? `it has tries ${tries.map((t) => t.try).join(', ')}` : 'it has no try yet';
  return Effect.fail(
    new NotFound({
      details: {
        kind: 'Run',
        name: runId,
        causes: [{ reason: 'FieldValueNotFound', field: `steps[${step}].tries[${asked ?? ''}]` }],
      },
      message: `Step ${step} of run ${runId} has no try ${asked ?? ''}: ${has}. Type \`nemia step ${runId} ${step} --try <n>\` with one of them.`,
    }),
  );
};

/** A step's tries, earliest first, the current one last (`StepTries`). */
export const stepTries = Effect.fn('stepTries')(function* (runId: string, step: string) {
  const home = yield* StoreRoot;
  const at = yield* triesReading(yield* stepRead(runId, step), step);
  return { tries: triesIn(home, at, step) };
});

/** One try of a step (`StepTry`): `asked`, or its latest. */
export const stepTry = Effect.fn('stepTry')(function* (runId: string, step: string, asked?: string) {
  const home = yield* StoreRoot;
  const at = yield* triesReading(yield* stepRead(runId, step), step);
  return yield* tryIn(runId, step, triesIn(home, at, step), asked);
});

/** What a step was told (`StepTold`): its body, its brief, by layer, and its task by part (`toldOf`). */
export const stepTold = Effect.fn('stepTold')(function* (runId: string, step: string) {
  const at = yield* stepRead(runId, step);
  const place = yield* PlaceService;
  const e = yield* EngineService;
  const taskId = at.run.steps[step]?.taskId;
  const views = new Map<string, TaskView>();
  if (taskId) {
    const view = yield* Effect.result(asked('view', e.view(taskId)));
    if (view._tag === 'Success') views.set(taskId, view.success);
  }
  const told: StepTold = {
    body: at.source?.find((s) => s.name === step)?.body ?? null,
    ...toldOf(at.run, step, at.source, views, place),
  };
  return told;
});
