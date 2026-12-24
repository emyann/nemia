/**
 * The duties a run holds of its factory's programs, as rows beside the run's (`run_duties`): made with the run (`dutiesMadeIn`), read with
 * it (`DUTIES_OF`), and moved by the Run door's `duties` alone (`dutyMethods`), each write one transaction that asks the duty's machine
 * (`dutyMove`) and puts the run's row for the part `duty`, which moves its stamp and is no activity. A write that changes nothing puts no
 * row.
 */
import { Clock, Effect, Schema } from 'effect';
import type { DutyPhase } from 'objects';
import { dutyMove, dutyWriteRefusal, heldNow, isOwed, type DutyAnswer, type DutyHolders } from '../duty/index.ts';
import { RunDuty } from '../duty/duty.model.ts';
import type { KeyTxn } from '../keyspace/keyspace.store.ts';
import type { Marking, Shape } from './marks.store.ts';
import { runPutIfThere, standsAt, type RowReads } from './rows.store.ts';

/** A duty's row as the JSON a `RunDuty` decodes from, the last answer's JSON within it. */
const DUTY_JSON = `json_object('name', d.name, 'phase', d.phase, 'required', json(CASE d.required WHEN 1 THEN 'true' ELSE 'false' END),
  'program', d.program, 'held', json(CASE d.held WHEN 1 THEN 'true' ELSE 'false' END), 'mark', d.mark, 'tries', d.tries,
  'askedAt', d.asked_ms, 'answer', json(d.answer))`;

/** A run's duties as one text beside its row (`runs`), in the order they were frozen: null where it holds none. */
export const DUTIES_OF = `(SELECT NULLIF(json_group_array(json(one)), '[]') FROM
  (SELECT ${DUTY_JSON} AS one FROM run_duties AS d WHERE d.run = runs.name ORDER BY d.rowid)) AS duties`;

const dutiesRead = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Array(RunDuty)));

/**
 * The duties `DUTIES_OF` answered: none where it is null.
 * @param text What the column holds.
 */
export const dutiesFrom = (text: string | null | undefined) => {
  const duties: readonly RunDuty[] = text === null || text === undefined ? [] : dutiesRead(text);
  return duties;
};

/** The run's duties, read in `tx`. */
const dutiesOf = (tx: RowReads, id: string) =>
  Effect.map(
    tx.rows.all<{ readonly duties: string | null }>(`SELECT ${DUTIES_OF} FROM runs WHERE namespace = '' AND name = ?`, [id]),
    ([row]) => dutiesFrom(row?.duties),
  );

/**
 * A new run's duties written in the transaction that makes the run.
 * @param tx The transaction.
 * @param id The run's id.
 * @param duties The duties it froze.
 */
export const dutiesMadeIn = (tx: KeyTxn, id: string, duties: readonly RunDuty[]) =>
  Effect.forEach(
    duties,
    (d) =>
      tx.rows.run(
        'INSERT INTO run_duties (run, name, phase, required, program, held, mark, tries, asked_ms, answer) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          id,
          d.name,
          d.phase,
          d.required ? 1 : 0,
          d.program,
          d.held ? 1 : 0,
          d.mark,
          d.tries,
          d.askedAt,
          d.answer === null ? null : JSON.stringify(d.answer),
        ],
      ),
    { discard: true },
  );

/** Each duty of the run made what `next` answers of it, in `tx`, the run's row put where one changed: the duties as they stand. */
const movedIn = (tx: KeyTxn, id: string, next: (duty: RunDuty) => RunDuty) =>
  Effect.gen(function* () {
    const before = yield* dutiesOf(tx, id);
    const after = before.map(next);
    const changed = after.filter((duty, i) => duty !== before[i]);
    for (const d of changed)
      yield* tx.rows.run(
        'UPDATE run_duties SET program = ?, held = ?, mark = ?, tries = ?, asked_ms = ?, answer = ? WHERE run = ? AND name = ?',
        [d.program, d.held ? 1 : 0, d.mark, d.tries, d.askedAt, d.answer === null ? null : JSON.stringify(d.answer), id, d.name],
      );
    if (changed.length > 0) yield* runPutIfThere(tx, id, 'duty');
    return after;
  });

/** `duty` to be asked anew, where it was asked: its last answer forgotten, how often it was asked kept. */
const reopened = (duty: RunDuty) => {
  const move = dutyMove(duty.mark, 'reopen');
  return move.kind === 'edge' ? ({ ...duty, mark: move.to, askedAt: null, answer: null } satisfies RunDuty) : duty;
};

/** `duty` asked at `now`, where it was not. */
const askedOnce = (duty: RunDuty, now: number) => {
  const move = dutyMove(duty.mark, 'ask');
  return move.kind === 'edge' ? ({ ...duty, mark: move.to, tries: duty.tries + 1, askedAt: now } satisfies RunDuty) : duty;
};

/** `duty` as `answer` leaves it: moved, its words kept anew where it stays asked or failed, and itself where nothing is new. */
const answered = (duty: RunDuty, answer: DutyAnswer) => {
  const move = dutyMove(duty.mark, answer.status);
  if (move.kind === 'edge') return { ...duty, mark: move.to, answer } satisfies RunDuty;
  const { status, message, reason } = duty.answer ?? {};
  const same = status === answer.status && message === answer.message && reason === answer.reason;
  return isOwed(duty) && !same ? ({ ...duty, answer } satisfies RunDuty) : duty;
};

/**
 * The setup duties of a run whose worktrees were taken back, to be asked again before it goes on, in `tx`.
 * @param tx The transaction the pruned mark is put in.
 * @param id The run's id.
 */
export const setupReopenedIn = (tx: KeyTxn, id: string) => movedIn(tx, id, (duty) => (duty.phase === 'setup' ? reopened(duty) : duty));

/** The Run door's duties, over where to write inside one transaction and where to read. */
export function dutyMethods({ inside, held }: Marking) {
  const duties: Shape['duties'] = {
    of: (id) => Effect.flatMap(held, (ks) => (ks === undefined ? Effect.succeed([] as readonly RunDuty[]) : dutiesOf(ks, id))),
    ask: (id, phase: DutyPhase, holders: DutyHolders, stamp?: string) =>
      inside((tx) =>
        Effect.gen(function* () {
          if (stamp !== undefined && !(yield* standsAt(tx, id, stamp))) return null;
          const now = yield* Clock.currentTimeMillis;
          return yield* movedIn(tx, id, (duty) => (duty.phase === phase ? askedOnce(heldNow(duty, holders), now) : duty));
        }),
      ),
    answer: (id, name, { writer, tried }, answer) =>
      inside((tx) =>
        Effect.gen(function* () {
          const before = yield* dutiesOf(tx, id);
          const refusal = dutyWriteRefusal(writer, before.find((duty) => duty.name === name) ?? null, tried);
          if (refusal !== null) return { refusal, duties: before };
          return { refusal, duties: yield* movedIn(tx, id, (duty) => (duty.name === name ? answered(duty, answer) : duty)) };
        }),
      ),
    reopen: (id) => inside((tx) => movedIn(tx, id, reopened)),
  };
  return duties;
}
