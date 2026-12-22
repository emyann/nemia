/**
 * `nemia admit`: a call's admission, served to the hook a local session runs before each of its shell calls — the call read on stdin, the
 * runs it tries read as `nemia retry` reads them, given an agent (`--auto`) its rules in force and, for each answer a rule may give, the
 * run's facts (`seenOf`), and the answer (`admissionOf`) printed as JSON, or nothing for none. A verb over `EngineService`, run by the
 * command line's runner with the table it decides by.
 */
import { Effect, Option, Result, Schema } from 'effect';
import type { AdmissionAnswer, AdmissionCall } from 'agent-runtime/vocabulary';
import { stepsOf } from '../steps/steps.verb.ts';
import { retryable, waitsOnPerson } from '../retry/index.ts';
import { closeoutAsked, closeoutReader, exitVerdicts, harnessBlocked, spendReader, taskPhasesRead } from '../views/views.verb.ts';
import type { Ran } from '../command/entry.verb.ts';
import { agentNameRefusal } from '../agents/agents.ts';
import { RULE_ANSWERS, factsOf, listInForce, type Facts } from '../auto/index.ts';
import { readConfirmed } from '../auto/auto.store.ts';
import { admissionOf, answerOf, typedIn, type PolicyReads, type Typed } from './admission.ts';
import { seenOf } from './seen.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { approveForm } from '../gate/form.verb.ts';
import type { ApproveForm } from '../gate/gate.ts';

/** The usage the refusals of `nemia admit` end on. */
const ADMIT_FORM = 'nemia admit [--auto <agent>]';

/** `nemia admit`: what a session's hook asks before each shell call, served by the command line alone. */
export const ADMIT: Ran = {
  name: 'admit',
  usage: '[--auto <agent>]',
  help: [
    "a call's admission: the call a session is about to make, on stdin, answered",
    'ask where it answers what waits on you;',
    "--auto: let through an answer the agent's",
    'rules you confirmed allow in the run as it stands (nemia policy <agent>)',
  ],
  spec: {
    positionals: [],
    flags: [{ flag: '--auto', kind: 'name', key: 'auto', takes: `--auto takes the agent whose rules you confirmed: ${ADMIT_FORM}.` }],
    unknown: (arg) => `nemia admit reads the call on stdin, and takes no ${arg}: ${ADMIT_FORM}.`,
  },
  check: (args) => (typeof args.auto === 'string' ? (agentNameRefusal(args.auto) ?? null) : null),
  writes: false,
  class: 'read',
  port: { off: 'a harness runs it on this machine before each call, to judge the call' },
  only: { side: 'cli', why: "a session's hook asks it before each call, on its own machine" },
};

/** Why `step` of `runId` waits on the person, as `nemia retry` would judge it, or undefined where it waits on no one. */
export const waitRead = Effect.fnUntraced(function* (runId: string, stepName: string) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(runId));
  const steps = yield* stepsOf(run);
  const step = steps.find((s) => s.name === stepName);
  if (step === undefined) return `is not there: ${runId} has no step ${stepName}`;
  const { views, phaseOf } = yield* taskPhasesRead(run);
  return waitsOnPerson(
    retryable(
      step,
      run,
      phaseOf,
      closeoutReader(views, run, steps),
      closeoutAsked(views),
      steps,
      harnessBlocked(views),
      spendReader(views),
      exitVerdicts(views, run, steps),
    ),
  );
});

/** What a call is, as the runtime's adapter hands it: a tool, its input, the folder it runs in. */
const CallSchema: Schema.Decoder<AdmissionCall> = Schema.Struct({
  tool: Schema.String,
  input: Schema.Record(Schema.String, Schema.Unknown),
  cwd: Schema.String,
});

/** The call `given` names, or undefined where it is no JSON of a tool, its input and its folder. */
const callOf = (given: string) => Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(CallSchema))(given));

/** The rules in force for `agent` in the store `home`: none where the person's list does not read, so nothing is let through by it. */
function rulesOf(home: string, agent: string) {
  try {
    return listInForce(readConfirmed(home, agent)?.rules);
  } catch {
    return [];
  }
}

/**
 * What admission reads of the rules for the line `line`: `agent`'s rules in force, and for each answer on the line a rule may give, its
 * run's
 * facts at the moment of the call, and for an approval the yes it gives (`approveForm`); a run that does not read has none of
 * them, and is asked.
 */
const policyRead = (line: string, table: Parameters<typeof admissionOf>[1], agent: string, home: string) =>
  policyReadOf(typedIn(line, table), table, agent, home);

/** What admission reads of the rules for the typed `commands`, read by `table`'s specs, as `policyRead` reads them off a shell line. */
const policyReadOf = Effect.fnUntraced(function* (
  commands: readonly Typed[],
  table: Parameters<typeof admissionOf>[1],
  agent: string,
  home: string,
) {
  const facts = new Map<string, Facts | undefined>();
  const forms = new Map<string, ApproveForm | undefined>();
  for (const typed of commands.filter((t) => (RULE_ANSWERS as readonly string[]).includes(t.name))) {
    const answer = answerOf(typed, table);
    if (answer === undefined) continue;
    const seen = yield* Effect.result(seenOf(answer.runId, answer.step));
    facts.set(`${answer.runId} ${answer.step}`, Result.isSuccess(seen) ? factsOf(seen.success) : undefined);
    if (typed.name !== 'approve') continue;
    const form = yield* Effect.result(approveForm(answer.runId, answer.step));
    forms.set(`${answer.runId} ${answer.step}`, Result.isSuccess(form) ? form.success : undefined);
  }
  return {
    list: rulesOf(home, agent),
    factsOf: (runId, step) => facts.get(`${runId} ${step}`),
    formOf: (runId, step) => forms.get(`${runId} ${step}`),
  } satisfies PolicyReads;
});

/**
 * Admission's answer for the call `given` (an `AdmissionCall` as JSON) against `table`: each step a retry on its line tries read first,
 * a run that does not read saying it is not there; given an agent (`policyAgent`), its rules in the store `home` and what they are judged
 * on
 * (`policyRead`). A call that is no call is asked of the person.
 */
export const admitted = Effect.fnUntraced(function* (
  home: string,
  given: string,
  table: Parameters<typeof admissionOf>[1],
  policyAgent?: string,
) {
  const call = callOf(given);
  if (call === undefined) return { decision: 'ask', message: 'nemia admit was handed no call it reads.' } satisfies AdmissionAnswer;
  const line = typeof call.input.command === 'string' ? call.input.command : '';
  const waits = new Map<string, string | undefined>();
  for (const { args } of typedIn(line, table).filter((t) => t.name === 'retry')) {
    const [runId, step] = args.filter((a) => !a.startsWith('-'));
    if (runId === undefined || step === undefined) continue;
    const read = yield* Effect.result(waitRead(runId, step));
    waits.set(`${runId} ${step}`, Result.isSuccess(read) ? read.success : `is not there: ${read.failure.message}`);
  }
  const auto = policyAgent === undefined ? undefined : yield* policyRead(line, table, policyAgent, home);
  return admissionOf(call, table, (runId, step) => waits.get(`${runId} ${step}`), auto);
});
