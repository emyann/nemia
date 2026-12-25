/**
 * A duty of a run answered: `nemia condition <run> <duty>`, the command's form with no step, served by the api's Run `duty` (`PUT
 * /api/namespaces/:namespace/runs/:name/conditions/:condition`). The program that declares the duty now answers it, by the name it has
 * now, and a person answers for it, which is how one is skipped; who else writes one is refused (`dutyWriteRefusal`). A verb: the row is
 * the Run door's, which judges the answer where it writes it and moves the duty by its machine. Refused before anything is written, each
 * refusal naming the fix: a run not there (`NotFound`), a duty the run has not (`Invalid`), a writer who may not (`Forbidden`), a duty
 * nobody asked yet or another asking of it (`Conflict`), and an answer of the program that holds it with a state it does not declare for
 * it, or none (`Invalid`, `saidAllowed`, the check a step's condition goes through).
 */
import { type CauseCode, ConditionReason, WRITTEN_CONDITION_STATUSES } from 'objects';
import { Effect, Schema } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { dutyStands, heldNow, type RunDuty } from '../duty/index.ts';
import type { DutyWriteRefusal } from '../../contracts/run-duty.contract.ts';
import { dutyHoldersAt } from '../program/program.verb.ts';
import { RunId } from '../record/record.model.ts';
import { Conflict, Forbidden, Invalid, NotFound } from '../refusal/refusal.ts';
import { runNamespace } from '../run-list/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { CallerGiven } from '../caller/caller.model.ts';
import { programDeclared, saidAllowed } from './condition.verb.ts';

/** What an answer to a duty takes: the run, the duty's name, its status, the asking it answers, the writer's words, and who writes. */
export const DutyInput = Schema.Struct({
  runId: Schema.String,
  duty: Schema.String,
  status: Schema.Literals(WRITTEN_CONDITION_STATUSES),
  try: Schema.Finite,
  message: Schema.String,
  reason: Schema.optionalKey(ConditionReason),
  caller: CallerGiven,
});
export type DutyInput = typeof DutyInput.Type;

/** Whether `caller` is the program that holds `duty` now, of the factory whose run it is. */
const holdsIt = (caller: DutyInput['caller'], duty: RunDuty, factory: string) =>
  caller.kind === 'agent' && caller.holds === 'program' && caller.factory === factory && duty.held && duty.program === caller.agent;

/** The refusal `refused` of an answer, with what to do next. */
const refusalOf = (refused: DutyWriteRefusal, { runId, duty: name, status, try: tried }: DutyInput, duties: readonly RunDuty[]) => {
  const line = `nemia condition ${runId} ${name} --status ${status}`;
  const at = <R extends CauseCode>(reason: R) => ({ kind: 'Run', name: runId, causes: [{ reason, field: `duties[${name}]` }] }) as const;
  const duty = duties.find((d) => d.name === name);
  if (refused === 'Undeclared') {
    const others = duties.map((d) => d.name).join(', ');
    return new Invalid({
      details: at('Undeclared'),
      message: `${runId} has no duty named ${name}${others ? `: it has ${others}` : ''}. A step's condition is written with its step: nemia condition ${runId} <step> ${name} --status ${status}.`,
    });
  }
  if (refused === 'Unwritten')
    return new Forbidden({
      details: at('Unwritten'),
      message: `Only the program that declares the duty ${name} (${duty?.program ?? 'none does now'}), or a person, answers it. A person types ${line}.`,
    });
  if (refused === 'NotAsked')
    return new Conflict({
      details: at('NotAsked'),
      message: `Nobody has asked for ${name} of ${runId} yet: it is asked ${duty?.phase === 'teardown' ? 'when the ended run gives back what it holds' : 'when the run is due to file its first step'}. Read where it stands with nemia get runs/${runId}, and write it once it is asked: ${line}.`,
    });
  return new Conflict({
    details: at('OtherTry'),
    message: `${name} of ${runId} is on asking ${duty?.tries ?? 0}, and this speaks of ${tried}: what was done then may be gone. Do it again, then: ${line} --try ${duty?.tries ?? 0}.`,
  });
};

/** A duty of a run answered: what it stands at once the answer is written. */
export const dutyAnswered = Effect.fn('dutyAnswered')(function* (given: DutyInput) {
  const { runId, duty: name, status, try: tried, message, reason, caller } = given;
  const door = yield* RunDoor;
  const id = RunId.read(runId);
  if (!(yield* door.runs.exists(id)))
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: runId },
        message: `no such run: ${runId}. nemia condition takes a run by its id, as nemia get runs lists it: nemia condition <runId> <duty>.`,
      }),
    );
  const { factory } = yield* door.runs.read(id);
  const kept = yield* door.duties.of(id);
  const holders = kept.length === 0 ? null : (yield* dutyHoldersAt(yield* StoreRoot))(factory);
  const duties = kept.map((duty) => heldNow(duty, holders));
  const duty = duties.find((d) => d.name === name);
  const writer = { person: caller.kind === 'user', holds: duty !== undefined && holdsIt(caller, duty, runNamespace(factory)) };
  if (writer.holds)
    yield* saidAllowed(
      { runId, condition: name, line: `nemia condition ${runId} ${name} --status ${status} --try ${tried}` },
      yield* programDeclared(caller),
      reason === undefined ? {} : { reason },
    );
  const { refusal, duties: written } = yield* door.duties.answer(
    id,
    name,
    { writer, tried },
    {
      status,
      message,
      at: new Date().toISOString(),
      by: caller.kind === 'agent' ? caller.agent : null,
      ...(caller.kind === 'user' ? { actor: { kind: 'user' as const, user: caller.name } } : {}),
      ...(reason === undefined ? {} : { reason }),
    },
  );
  const after = written.map((d) => heldNow(d, holders));
  if (refusal !== null) return yield* Effect.fail(refusalOf(refusal, given, after));
  const [answer] = after.filter((d) => d.name === name).map((d) => ({ ...dutyStands(d), phase: d.phase, tries: d.tries }));
  if (answer === undefined) return yield* Effect.die(new Error(`${runId} lost its duty ${name} while it was answered`));
  return { name, phase: answer.phase, try: answer.tries, state: answer.state, reason: answer.reason };
});
