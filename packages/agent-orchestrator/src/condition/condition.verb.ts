/**
 * `nemia condition`, an entry of the command table: a condition a check of a step waits on, written for the try the step is on, by a
 * person or by a program of the template (`conditionStanding` reads it on every pass). A verb, served on both sides: the api's
 * Run `condition` (`PUT /api/namespaces/:namespace/runs/:name/steps/:step/conditions/:condition`) calls it with its typed input.
 * Refused before anything is written, each refusal naming the fix: a run or step not there (`NotFound`), a condition the step waits on
 * no check of (`Invalid`), a try the step is not on (`Conflict`), a session of the step itself (`Forbidden`, `OwnStep`) and a program
 * of the factory whose `writes:` does not name the condition (`Forbidden`, `unwritten`). Then what the write says is judged
 * (`saidAllowed`): a program that declares its states for the condition gives one of them, and a subject and a link have their forms
 * (`Invalid`); and the ways out it gives go with a False alone, each a command it could run (`remediesAllowed`). A name that is one of the
 * step's own asks
 * (`x-shape: asks`) is a person's word on a thing to do, kept with who gave it (`askWriteAllowed`).
 */
import {
  type Act,
  ACT_WORDS,
  type Actor,
  type ActRefused,
  actJudged,
  actLine,
  CHECK_UNBLOCKS,
  CONDITION_WORDS,
  type CauseCode,
  ConditionReason,
  isConditionLink,
  isConditionSubject,
  Remedies,
  type Remedy,
  WRITTEN_CONDITION_STATUSES,
} from 'objects';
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
import { CallerGiven } from '../caller/caller.model.ts';
import { conditionSaidRefusal, conditionWriteRefusal } from './condition.ts';

/**
 * What the program `agent` of the factory `factory` declares of the conditions it writes: which (`writes:`), and the states it gives them
 * (`states:`). None of either where the factory does not declare it.
 * @param listing The store's factories, as the Factory door lists them.
 * @param factory The factory the program is of, null where its token names none.
 * @param agent The program's name, as its token names it.
 * @public
 */
export const declaredProgram = (listing: readonly FactoryListing[], factory: string | null, agent: string) => {
  const found = listing.find((l) => l.name === factory);
  const programs = found === undefined || 'error' in found || found.tree === undefined ? {} : (found.programs ?? {});
  const program = Object.entries(programs).find(([name]) => name === agent)?.[1];
  return { writes: [...(program?.writes ?? [])], states: program?.states ?? {} };
};

/**
 * What the program `caller` is declares (`declaredProgram`), as its factory declares it now; null where the caller is no program (a
 * person, a step's session, a standing token), whose write no declaration bounds.
 * @param caller Who writes.
 */
export const programDeclared = Effect.fnUntraced(function* (caller: ConditionInput['caller']) {
  if (caller.kind !== 'agent' || caller.holds !== 'program') return null;
  return declaredProgram(yield* listedAt(yield* StoreRoot), caller.factory, caller.agent);
});

/** What a write says of its condition beside its status and its words. */
type Said = Pick<ConditionInput, 'reason' | 'subject' | 'link'>;

/** A field of a write against its form. */
const fieldSaid = (text: string | undefined, fits: (text: string) => boolean) =>
  text === undefined ? 'absent' : fits(text) ? 'fits' : 'unfit';

/**
 * Refuses what a write says of its condition where it may not be kept (`conditionSaidRefusal`), each naming the fix. Asked by both writes
 * of a condition, a step's and a duty's answer, once the caller is known to be one that may write it. The first names the run, the
 * condition and the line that writes it, which the fix completes; the last is the state, the subject and the link the write gives.
 * @param declared What the caller's program declares, null where the caller is none.
 */
export const saidAllowed = (
  { runId, condition, line }: { readonly runId: string; readonly condition: string; readonly line: string },
  declared: { readonly states: Readonly<Record<string, readonly ConditionReason[]>> } | null,
  { reason, subject, link }: Said,
) => {
  const states = Object.entries(declared?.states ?? {}).find(([name]) => name === condition)?.[1] ?? null;
  const refused = conditionSaidRefusal({
    states,
    reason: reason ?? null,
    subject: fieldSaid(subject, isConditionSubject),
    link: fieldSaid(link, isConditionLink),
  });
  const invalid = (cause: CauseCode, field: keyof Said, message: string) =>
    Effect.fail(new Invalid({ details: { kind: 'Run', name: runId, causes: [{ reason: cause, field: `payload.${field}` }] }, message }));
  const oneOf = `The program declares ${condition} is one of ${states?.join(', ') ?? ''} (its \`states:\`)`;
  const fix = `Write it with one of them: ${line} --reason ${states?.[0] ?? ''}. Or add the state in programs/<name>/program.yaml and apply the template (nemia factory upgrade).`;
  if (refused === 'ReasonRequired') return invalid('FieldValueRequired', 'reason', `${oneOf}, and this write gives no state. ${fix}`);
  if (refused === 'ReasonNotSupported')
    return invalid('FieldValueNotSupported', 'reason', `${oneOf}, and this write gives ${reason ?? 'none'}. ${fix}`);
  if (refused === 'SubjectInvalid')
    return invalid(
      'FieldValueInvalid',
      'subject',
      `A subject is one line of 1 to 64 characters with no space at either end. Shorten it, and keep the rest for --message: ${line} --subject "#12".`,
    );
  if (refused === 'LinkInvalid')
    return invalid(
      'FieldValueInvalid',
      'link',
      `A link is a web address, http or https, of at most 2048 characters. Give one, or leave --link out: ${line} --subject "${subject ?? '#12'}" --link https://….`,
    );
  if (refused === 'SubjectRequired')
    return invalid(
      'FieldValueRequired',
      'subject',
      `A link opens the subject it is given with, and this write gives no subject. Name it: ${line} --subject "<words>" --link ${link ?? ''}.`,
    );
  return Effect.void;
};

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
 * names meets (`Invalid`), one on another try (`Conflict`), and one with `--unblock` or `--remedies`, which a check alone takes.
 */
const askWriteAllowed = (
  { runId, step, condition, status, try: n, unblock, remedies, caller }: Omit<ConditionInput, 'message' | keyof Said>,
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
  const [key] = [...(unblock === undefined ? [] : ['unblock']), ...(remedies === undefined ? [] : ['remedies'])];
  return key === undefined
    ? Effect.void
    : Effect.fail(
        new Invalid({
          details: at('FieldValueInvalid', `payload.${key}`),
          message: `--${key} says how a check is unblocked, and ${condition} is a thing to do. Leave it out: ${line}.`,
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
  subject: Schema.optionalKey(Schema.String),
  link: Schema.optionalKey(Schema.String),
  remedies: Schema.optionalKey(Remedies),
  caller: CallerGiven,
});
export type ConditionInput = typeof ConditionInput.Type;

/** The cause code of each refusal of an act. */
const CAUSES = {
  CommandUnknown: 'FieldValueNotSupported',
  ArgumentUnknown: 'FieldValueNotSupported',
  ArgumentRequired: 'FieldValueRequired',
  ArgumentInvalid: 'FieldValueInvalid',
  ArgumentsDisagree: 'FieldValueInvalid',
  CheckRefused: 'FieldValueInvalid',
} as const satisfies Record<ActRefused['reason'], CauseCode>;

/** What is wrong with an act and what mends it, by why it is refused. */
const SAID: Readonly<Record<ActRefused['reason'], (act: Act, argument: string | null) => string>> = {
  CommandUnknown: ({ command }) =>
    `${command} is no command a remedy may run. Name one of runs, cards, factories or definitions, or say it in words: {"name": …, "hint": "…"}.`,
  ArgumentUnknown: ({ command }, argument) => `nemia ${command} takes no argument ${argument}. Leave it out (nemia ${command} --help).`,
  ArgumentRequired: ({ command }, argument) =>
    `nemia ${command} needs ${argument}. Give it a value, a choice, or an open word the person fills: {"open": "${argument}"}.`,
  ArgumentInvalid: ({ command }, argument) =>
    `What ${argument} is given is not of the kind nemia ${command} takes there. Give each value as its help says (nemia ${command} --help).`,
  ArgumentsDisagree: (act) =>
    `Its arguments say different things, and its line would be read otherwise: ${actLine(ACT_WORDS, act)}. Keep one of them.`,
  CheckRefused: (act) =>
    `nemia ${act.command} refuses these arguments as they are: ${actLine(ACT_WORDS, act)}. Type it to read why, and mend them.`,
};

/** Where in the write an act is wrong: its command, its arguments, or one of them. */
const fieldOf = ({ reason, argument }: ActRefused) =>
  reason === 'CommandUnknown' ? 'command' : argument === null ? 'args' : `args.${argument}`;

/** The first act of `remedies` that may not be kept, with why and its place in the write, undefined where each may. */
const firstRefused = (remedies: readonly Remedy[]) =>
  remedies
    .flatMap((remedy, at) =>
      ('acts' in remedy ? remedy.acts : []).map((act, nth) => ({
        act,
        refused: actJudged(ACT_WORDS, act),
        place: `payload.remedies[${at}].acts[${nth}]`,
        name: remedy.name,
      })),
    )
    .flatMap((one) => (one.refused === null ? [] : [{ ...one, refused: one.refused }]))[0];

/**
 * Refuses remedies beside a status that is not False, and an act its command does not take, naming the remedy and its place in the write.
 * @param written The run, the line that writes the condition, its status, and the remedies the write gives, undefined for none.
 */
const remediesAllowed = ({
  runId,
  line,
  status,
  remedies,
}: {
  readonly runId: string;
  readonly line: string;
  readonly status: string;
  readonly remedies: Remedy[] | undefined;
}) => {
  const invalid = (reason: CauseCode, field: string, message: string) =>
    Effect.fail(new Invalid({ details: { kind: 'Run', name: runId, causes: [{ reason, field }] }, message }));
  if (remedies === undefined) return Effect.void;
  if (status !== 'False')
    return invalid(
      'FieldValueInvalid',
      'payload.remedies',
      `Remedies are the ways out of a False, and here the status is ${status}. Write --status False, or leave them out: ${line}.`,
    );
  const found = firstRefused(remedies);
  if (found === undefined) return Effect.void;
  const { act, refused, place, name } = found;
  return invalid(
    CAUSES[refused.reason],
    `${place}.${fieldOf(refused)}`,
    `The remedy "${name}": ${SAID[refused.reason](act, refused.argument)}`,
  );
};

/** What a write says of its condition as the fields it is kept in, each absent where the writer gave none. */
const saidKept = ({ reason, subject, link }: Said) => ({
  ...(reason === undefined ? {} : { reason }),
  ...(subject === undefined ? {} : { subject }),
  ...(link === undefined ? {} : { link }),
});

/** What a False's writer gave of its way out as the fields it is kept in, each absent where the writer gave none. */
const wayOutKept = ({ unblock, remedies }: Pick<ConditionInput, 'unblock' | 'remedies'>) => ({
  ...(unblock === undefined ? {} : { unblock }),
  ...(remedies === undefined ? {} : { remedies }),
});

/** Who writes a condition, as its refusals read them: an agent by its run and step and what its program writes, a person by none. */
const writerSaid = (caller: ConditionInput['caller'], writes: readonly string[] | null) =>
  caller.kind === 'agent' ? { run: caller.run ?? null, step: caller.step ?? null, writes } : { run: null, step: null, writes: null };

/** A person's word on an ask of the step, written once it is allowed (`askWriteAllowed`), with who gave it. */
const askWritten = Effect.fnUntraced(function* (given: ConditionInput, ask: Parameters<typeof askWriteAllowed>[1], currentTry: number) {
  const { runId, step, condition, status, try: n, message, caller } = given;
  yield* askWriteAllowed(given, ask, currentTry);
  yield* saidAllowed({ runId, condition, line: `nemia condition ${runId} ${step} ${condition} --status ${status}` }, null, given);
  return yield* (yield* RunDoor).asks.condition(RunId.read(runId), {
    step,
    name: condition,
    try: n,
    status,
    message,
    at: new Date().toISOString(),
    by: null,
    ...(caller.kind === 'user' ? { actor: { kind: 'user' as const, user: caller.name } } : {}),
    ...saidKept(given),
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
    subject?: string;
    link?: string;
    remedies?: Remedy[];
  },
  ConditionInput
> = {
  ...CONDITION_WORDS,
  input: ConditionInput,
  handler: Effect.fnUntraced(function* (given: ConditionInput) {
    const { runId, step, condition, status, try: n, message, unblock, remedies, caller } = given;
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
    const declared = yield* programDeclared(caller);
    const writes = declared?.writes ?? null;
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
    const line = `nemia condition ${runId} ${step} ${condition} --status ${status}`;
    yield* saidAllowed({ runId, condition, line }, declared, given);
    yield* remediesAllowed({ runId, line, status, remedies });
    return yield* door.asks.condition(RunId.read(runId), {
      step,
      name: condition,
      try: n,
      status,
      message,
      at: new Date().toISOString(),
      by: caller.kind === 'agent' ? caller.agent : null,
      ...wayOutKept(given),
      ...saidKept(given),
    });
  }),
};
