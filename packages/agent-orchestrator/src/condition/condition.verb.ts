/**
 * `nemia condition`, an entry of the command table: a condition a check of a step waits on, written for the try the step is on, by a
 * person or by a program of the template (`conditionStanding` reads it on every pass). A verb, served on both sides: the api's
 * Run `condition` (`PUT /api/namespaces/:namespace/runs/:name/steps/:step/conditions/:condition`) calls it with its typed input.
 * Refused before anything is written, each refusal naming the fix: a run or step not there (`NotFound`), a condition the step waits on
 * no check of (`Invalid`), a try the step is not on (`Conflict`), a session of the step itself (`Forbidden`, `OwnStep`) and a program
 * of the factory whose `writes:` does not name the condition (`Forbidden`, `unwritten`).
 */
import { CHECK_UNBLOCKS, CONDITION_WORDS, ConditionReason, WRITTEN_CONDITION_STATUSES } from 'objects';
import { Effect, Schema } from 'effect';
import type { Served } from '../command/entry.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { listedAt } from '../factory/door/factories.store.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { Conflict, Forbidden, Invalid, NotFound } from '../refusal/refusal.ts';
import { stepChecks } from '../step/step.ts';
import { tryOf } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { conditionWriteRefusal } from './condition.ts';

/** Who writes: a user by its name, or an agent by a session's token (its run and step). */
const ConditionCaller = Schema.Union([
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
    unblock?: (typeof CHECK_UNBLOCKS)[number];
    reason?: ConditionReason;
  },
  ConditionInput
> = {
  ...CONDITION_WORDS,
  input: ConditionInput,
  handler: Effect.fnUntraced(function* ({ runId, step, condition, status, try: n, message, unblock, reason, caller }: ConditionInput) {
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
    const waitsOn = stepChecks(spec).flatMap((c) => (c.condition === undefined ? [] : [c.condition]));
    const currentTry = tryOf(run, step);
    const writes = yield* programWrites(caller);
    const refused = conditionWriteRefusal(
      caller.kind === 'agent' ? { run: caller.run ?? null, step: caller.step ?? null, writes } : { run: null, step: null, writes: null },
      { run: runId, step, condition, try: n },
      { waitsOn, currentTry },
    );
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
