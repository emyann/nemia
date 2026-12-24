/**
 * `nemia condition`, an entry of the command table: a condition a check of a step waits on, written for the try the step is on, by a
 * person or by a program of the template (`conditionStanding` reads it on every pass). A verb, served on both sides: the api's
 * Run `condition` (`PUT /api/namespaces/:namespace/runs/:name/steps/:step/conditions/:condition`) calls it with its typed input.
 * Refused before anything is written, each refusal naming the fix: a run or step not there (`NotFound`), a condition the step waits on
 * no check of (`Invalid`), a try the step is not on (`Conflict`), a session of the step itself (`Forbidden`, `OwnStep`) and a program
 * of the factory whose `writes:` does not name the condition (`Forbidden`, `unwritten`). A name that is one of the step's own asks
 * (`x-shape: asks`) is a person's word on a thing to do, kept with who gave it (`askWriteAllowed`).
 */
import { type Actor, CHECK_UNBLOCKS, CONDITION_WORDS, type CauseCode, ConditionReason, WRITTEN_CONDITION_STATUSES } from 'objects';
import { Effect, Schema } from 'effect';
import type { Served } from '../command/entry.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { listedAt } from '../factory/door/factories.store.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { Conflict, Forbidden, Invalid, NotFound } from '../refusal/refusal.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';
import { askFields, askWriteRefused, stepAsksOf, type StepAskSaid } from '../step-asks/step-asks.ts';
import { closeoutReader, taskPhasesRead } from '../views/views.verb.ts';
import { tryOf, type Run } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { conditionWriteRefusal } from './condition.ts';

/** Who writes: a user by its name, or an agent by a session's token (its run and step). */
export const ConditionCaller = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('user'), name: Schema.String, token: Schema.optionalKey(Schema.NullOr(Schema.String)) }),
  Schema.Struct({
    kind: Schema.Literal('agent'),
    agent: Schema.String,
    holds: Schema.optionalKey(Schema.Literals(['agent', 'step', 'program'])),
    factory: Schema.NullOr(Schema.String),
    run: Schema.optionalKey(Schema.NullOr(Schema.String)),
    step: Schema.optionalKey(Schema.NullOr(Schema.String)),
  }),
]);

/**
 * The conditions the program `agent` of the factory `factory` declares it writes (`writes:`): none where the factory does not declare it.
 * @param listing The store's factories, as the Factory door lists them.
 * @param factory The factory the program is of, null where its token names none.
 * @param agent The program's name, as its token names it.
 * @public
 */
export const declaredWrites = (listing: readonly FactoryListing[], factory: string | null, agent: string) => {
  const found = listing.find((l) => l.name === factory);
  if (found === undefined || 'error' in found || found.tree === undefined) return [];
  return [...(Object.entries(found.programs ?? {}).find(([name]) => name === agent)?.[1].writes ?? [])];
};

/**
 * The conditions the program `caller` is writes, as its factory declares it: none where it is no longer declared; null where the caller is
 * no program (a person, a step's session, a standing token), whose write no `writes:` bounds.
 * @param caller Who writes.
 */
const programWrites = Effect.fnUntraced(function* (caller: ConditionInput['caller']) {
  if (caller.kind !== 'agent' || caller.holds !== 'program') return null;
  return declaredWrites(yield* listedAt(yield* StoreRoot), caller.factory, caller.agent);
});

/** Refuses an `--unblock` written beside a status that is not False, naming the form that is taken. */
const unblockAllowed = ({
  runId,
  step,
  condition,
  status,
  unblock,
}: Pick<ConditionInput, 'runId' | 'step' | 'condition' | 'status' | 'unblock'>) =>
  unblock !== undefined && status !== 'False'
    ? Effect.fail(
        new Invalid({
          details: { kind: 'Run', name: runId, causes: [{ reason: 'FieldValueInvalid', field: 'payload.unblock' }] },
          message: `--unblock says who unblocks a False, and here the status is ${status}. Write --status False, or leave --unblock out: nemia condition ${runId} ${step} ${condition} --status False --unblock ${unblock}.`,
        }),
      )
    : Effect.void;

/** The ask of the name `condition` the step's current try signed off with, undefined where it asks none of that name. */
const askNamed = Effect.fnUntraced(function* (run: Run, spec: StepSpec, condition: string) {
  if (!askFields(spec).length || !run.steps[spec.name]?.taskId) return undefined;
  const { views } = yield* taskPhasesRead(run, { earlierTries: false });
  return stepAsksOf(spec, closeoutReader(views, run)(spec.name)).find((a) => a.name === condition);
});

/**
 * Refuses a word on an ask (`askWriteRefused`), each naming the fix: one no person writes (`Forbidden`), one on a wait, which the work it
 * names meets (`Invalid`), one on another try (`Conflict`), and one with `--unblock`, which a check alone takes.
 */
const askWriteAllowed = (
  { runId, step, condition, status, try: n, unblock, caller }: Omit<ConditionInput, 'message' | 'reason'>,
  ask: StepAskSaid,
  currentTry: number,
) => {
  const refused = askWriteRefused({ kind: ask.kind, person: caller.kind === 'user', try: n, currentTry });
  const field = `steps[${step}]`;
  const line = `nemia condition ${runId} ${step} ${condition} --status ${status}`;
  const at = <R extends CauseCode>(reason: R, about = field) => ({ kind: 'Run', name: runId, causes: [{ reason, field: about }] }) as const;
  if (refused === 'NotPerson')
    return Effect.fail(
      new Forbidden({
        details: at('PersonOnly'),
        message: `${condition} is a thing ${step} asks a person to do outside Nemia, and only a person says it is done: a person types ${line}.`,
      }),
    );
  if (refused === 'Waits' && ask.kind === 'wait')
    return Effect.fail(
      new Invalid({
        details: at('FieldValueNotSupported'),
        message: `${condition} is a wait on ${ask.on.kind === 'Run' ? 'run' : 'card'} ${ask.on.name}, met when that work succeeds and never by hand. To go on without it: nemia release <run>, of the run it waits on, or nemia hold ${runId} --off once ${step} is approved.`,
      }),
    );
  if (refused === 'OtherTry')
    return Effect.fail(
      new Conflict({
        details: at('OtherTry'),
        message: `${step} is on try ${currentTry}, and this speaks of try ${n}: a thing to do is ticked for the try the step is on. Write it again: ${line} --try ${currentTry}.`,
      }),
    );
  return unblock === undefined
    ? Effect.void
    : Effect.fail(
        new Invalid({
          details: at('FieldValueInvalid', 'payload.unblock'),
          message: `--unblock says who unblocks a check, and ${condition} is a thing to do. Leave it out: ${line}.`,
        }),
      );
};

/**
 * What `nemia condition` takes: the run, the step, the condition's name, its status, the try it speaks of and the writer's words, and the
 * caller the request is, which the api reads off the request's token: required, so no path takes the person by default.
 */
export const ConditionInput = Schema.Struct({
  runId: Schema.String,
  step: Schema.String,
  condition: Schema.String,
  status: Schema.Literals(WRITTEN_CONDITION_STATUSES),
  try: Schema.Finite,
  message: Schema.String,
  unblock: Schema.optionalKey(Schema.Literals(CHECK_UNBLOCKS)),
  reason: Schema.optionalKey(ConditionReason),
  caller: ConditionCaller,
});
export type ConditionInput = typeof ConditionInput.Type;

/** The reason a write names, as the field it is kept in, none where the writer gave none. @param reason What the writer gave. */
const reasonGiven = (reason: ConditionReason | undefined) => (reason === undefined ? {} : { reason });

/** Who writes a condition, as its refusals read them: an agent by its run and step and what its program writes, a person by none. */
const writerSaid = (caller: ConditionInput['caller'], writes: readonly string[] | null) =>
  caller.kind === 'agent' ? { run: caller.run ?? null, step: caller.step ?? null, writes } : { run: null, step: null, writes: null };

/** A person's word on an ask of the step, written once it is allowed (`askWriteAllowed`), with who gave it. */
const askWritten = Effect.fnUntraced(function* (given: ConditionInput, ask: Parameters<typeof askWriteAllowed>[1], currentTry: number) {
  const { runId, step, condition, status, try: n, message, reason, caller } = given;
  yield* askWriteAllowed(given, ask, currentTry);
  return yield* (yield* RunDoor).asks.condition(RunId.read(runId), {
    step,
    name: condition,
    try: n,
    status,
    message,
    at: new Date().toISOString(),
    by: null,
    ...(caller.kind === 'user' ? { actor: { kind: 'user' as const, user: caller.name } } : {}),
    ...reasonGiven(reason),
  });
});

/** `nemia condition`: the condition as it is kept for the step's try, with when it was written and when its status last changed. */
export const CONDITION: Served<
  {
    step: string;
    name: string;
    try: number;
    status: 'True' | 'False' | 'Unknown';
    message: string;
    at: string;
    transitionedAt: string;
    by: string | null;
    actor?: Actor;
    unblock?: (typeof CHECK_UNBLOCKS)[number];
    reason?: ConditionReason;
  },
  ConditionInput
> = {
  ...CONDITION_WORDS,
  input: ConditionInput,
  handler: Effect.fnUntraced(function* (given: ConditionInput) {
    const { runId, step, condition, status, try: n, message, unblock, reason, caller } = given;
    const door = yield* RunDoor;
    if (!(yield* door.runs.exists(RunId.read(runId))))
      return yield* Effect.fail(
        new NotFound({
          details: { kind: 'Run', name: runId },
          message: `no such run: ${runId}. nemia condition takes a run by its id, as nemia get runs lists it: nemia condition <runId> <step> <name>.`,
        }),
      );
    const run = yield* door.runs.read(RunId.read(runId));
    const spec = (yield* stepsOf(run)).find((s) => s.name === step);
    if (!spec)
      return yield* Effect.fail(
        new NotFound({
          details: { kind: 'Run', name: runId, causes: [{ reason: 'FieldValueNotFound', field: `steps[${step}]` }] },
          message: `${runId} has no step ${step}. Name one of its steps: nemia condition ${runId} <step> ${condition}.`,
        }),
      );
    const currentTry = tryOf(run, step);
    const ask = yield* askNamed(run, spec, condition);
    if (ask !== undefined) return yield* askWritten(given, ask, currentTry);
    const waitsOn = stepChecks(spec).flatMap((c) => (c.condition === undefined ? [] : [c.condition]));
    const writes = yield* programWrites(caller);
    const refused = conditionWriteRefusal(writerSaid(caller, writes), { run: runId, step, condition, try: n }, { waitsOn, currentTry });
    yield* unblockAllowed({ runId, step, condition, status, unblock });
    if (refused === 'OwnStep')
      return yield* Effect.fail(
        new Forbidden({
          details: { kind: 'Run', name: runId, causes: [{ reason: 'OwnStep', field: `steps[${step}]` }] },
          message: `${step}'s own session, and its checks, cannot write ${step}'s conditions: a step never vouches for its own work. The template's program or a person writes ${condition}: nemia condition ${runId} ${step} ${condition} --status True|False|Unknown.`,
        }),
      );
    if (refused === 'Unwritten')
      return yield* Effect.fail(
        new Forbidden({
          details: { kind: 'Run', name: runId, causes: [{ reason: 'Unwritten', field: `steps[${step}]` }] },
          message: `The program ${caller.kind === 'agent' ? caller.agent : ''} writes ${writes?.length ? writes.join(', ') : 'no condition'} (its \`writes:\`), not ${condition}. Add ${condition} to its \`writes:\` in programs/<name>/program.yaml and apply the template (nemia factory upgrade), or a person writes it: nemia condition ${runId} ${step} ${condition} --status True|False|Unknown.`,
        }),
      );
    if (refused === 'Undeclared')
      return yield* Effect.fail(
        new Invalid({
          details: { kind: 'Run', name: runId, causes: [{ reason: 'Undeclared', field: `steps[${step}]` }] },
          message: `${step} waits on no condition named ${condition}${waitsOn.length ? `: it waits on ${waitsOn.join(', ')}` : ' (none of its checks has a condition:)'}. Write one of those, or name ${condition} in a check of ${step}: checks: [{ name: wait, condition: ${condition} }].`,
        }),
      );
    if (refused === 'OtherTry')
      return yield* Effect.fail(
        new Conflict({
          details: { kind: 'Run', name: runId, causes: [{ reason: 'OtherTry', field: `steps[${step}]` }] },
          message: `${step} is on try ${currentTry}, and this speaks of try ${n}: a status is written for the try the step is on. Write it again for try ${currentTry}: nemia condition ${runId} ${step} ${condition} --status ${status} --try ${currentTry}.`,
        }),
      );
    return yield* door.asks.condition(RunId.read(runId), {
      step,
      name: condition,
      try: n,
      status,
      message,
      at: new Date().toISOString(),
      by: caller.kind === 'agent' ? caller.agent : null,
      ...(unblock === undefined ? {} : { unblock }),
      ...reasonGiven(reason),
    });
  }),
};
