/**
 * What `land.ts` and `ci-watch.ts` both do with a conflict at the landing that no refresh of derived files mends, and `ci-watch.ts` with a
 * red ci there that one re-run did not clear: send it back to the
 * work, once the run was not sent back too often, or leave it to a person. And what `ci-watch.ts` does with one on implement, a step
 * with a session of its own (`retriedBack`): its next try asked to merge the base while fewer than `SEND_BACKS` merges were asked of
 * it, the landing's send-backs among them, each such ask read back from what its check printed (`nemia check-output`). The decision is
 * `land-write.ts`'s `sendBackWrite`, proved by
 * `contracts/land-write.contract.ts`; the rest is here, the one copy of the two reads and the write both programs make: the land step's
 * tries from `nemia step <run> <step> --json` (each moved behind by a merge of the base has the cause `merge`), and the merge itself,
 * `nemia refresh <run> --base`, which files the implementer again with the conflicting files named, or for a red with `--message`, the
 * head judged, the failing jobs and their address, and nothing else. One count holds both, a person's own send-back left out of it. The
 * programs
 * write the condition this returns, `Unknown` with the reason `SentBack` for a merge asked, and ask nothing more for that try: the tick
 * moves the try behind, and the new try is judged afresh. A `False` left to a person says only why, and carries its fixes. Imports
 * `exec.ts`, `land-write.ts` and `remedies.ts`, beside it: the run freezes the carried folder whole.
 */
import { ENTERS_NONE, Refusal, run } from './exec.ts';
import { SEND_BACKS, sendBackWrite } from './land-write.ts';
import { type Barred, askAgain, recheck, sendBack } from './remedies.ts';

/** What the programs write of a condition they sent back: `Unknown` and this code, which they leave alone until the try is moved behind. */
export const SENT_BACK = 'SentBack';

/**
 * The repository's own checkout fast-forwarded onto `origin/<onto>` where it is clean on the base with no merge in progress, and behind
 * it: what was done, in words. Never merges in a person's checkout, and never refuses: the next run's landing brings it up. A merge asked
 * of the implementer reads this base, so the landing and `ci-watch.ts` bring it up first.
 * @param repo The repository's own checkout, or none where the run has none.
 * @param onto The base branch.
 */
export function forwarded(repo: string | null, onto: string) {
  if (!repo) return 'the repository has no checkout here to fast-forward';
  const hold = (...args: string[]) => run('git', args, repo);
  if (hold('fetch', 'origin').status !== 0) return `\`git fetch origin\` failed in ${repo}: the checkout is brought up by the next landing`;
  const on = hold('symbolic-ref', '--short', 'HEAD').out.trim();
  const dirty = hold('status', '--porcelain', '--untracked-files=no', ENTERS_NONE).out.trim();
  if (on !== onto || dirty || hold('rev-parse', '-q', '--verify', 'MERGE_HEAD').status === 0)
    return `the checkout ${repo} is not clean on \`${onto}\`, so it was not fast-forwarded: the next landing brings it up`;
  if (hold('merge', '--ff-only', `origin/${onto}`).status !== 0)
    return `\`${onto}\` in ${repo} was not fast-forwarded to origin/${onto}: it holds commits upstream does not`;
  return `\`${onto}\` in ${repo} is fast-forwarded to ${hold('rev-parse', 'HEAD').out.trim().slice(0, 12)}`;
}

/**
 * What the landing met that the work can mend: a conflict with the base, in the files named, or a red ci, in the words a refusal says it.
 * A merge git would make as text, with nothing to resolve, says what it is for (`said`): it is asked only with words.
 */
export type Met = { cause: 'conflict'; conflicts: readonly string[]; said?: string } | { cause: 'red'; said: string };

/** What a conflict or a red at the landing comes to: the work sent back to the implementer, or a person's refusal with the words it had. */
export type Sent<R extends string> =
  | { status: 'Unknown'; message: string; reason: typeof SENT_BACK }
  | (Barred & { message: string; reason: R });

/** A try of a step as `nemia step <run> <step> --json` says it, as far as the programs read one. */
type Tried = {
  try?: unknown;
  cause?: unknown;
  current?: unknown;
  sentBack?: { by?: { kind?: unknown }; message?: unknown };
} | null;

/**
 * The tries of `step`, earliest first, as `nemia step <run> <step> --json` says them; refuses where they cannot be read.
 * @param id The run.
 * @param step The step whose tries are read.
 */
function triesOf(id: string, step: string) {
  const ran = run('nemia', ['step', id, step, '--json']);
  if (ran.status !== 0)
    throw new Refusal(`\`nemia step ${id} ${step} --json\` failed, so the merges asked of this run are unknown: ${ran.err}`);
  let said: unknown;
  try {
    said = JSON.parse(ran.out);
  } catch {
    throw new Refusal(`\`nemia step ${id} ${step} --json\` printed no JSON, so the merges asked of this run are unknown`);
  }
  const tries = Array.isArray(said) ? said : ((said as { tries?: unknown } | null)?.tries ?? []);
  if (!Array.isArray(tries))
    throw new Refusal(`\`nemia step ${id} ${step} --json\` names no tries, so the merges asked of this run are unknown`);
  return tries as Tried[];
}

/**
 * The tries of `step` the landing sent the run back over, conflicts and reds together: those moved behind by a merge of the base, but one a
 * person asked by hand. A try recorded before the asker was kept names none, and is the landing's.
 * @param id The run.
 * @param step The land step.
 */
const sentSoFar = (id: string, step: string) => sentOf(triesOf(id, step));

/** The tries of `tries` the landing moved behind (`sentSoFar`). */
const sentOf = (tries: readonly Tried[]) => tries.filter((t) => t?.cause === 'merge' && t.sentBack?.by?.kind !== 'user');

/** What each send-back was for, in a few words: the first line it was asked with, or a conflict, which is asked with none. */
const triedSaid = (sent: readonly Tried[]) =>
  sent
    .map((t) =>
      typeof t?.sentBack?.message === 'string' ? t.sentBack.message.split('\n')[0].replace(/\.$/, '') : 'a conflict with the base',
    )
    .join('; ');

/** The words a `False` sent back to a step's own session for a merge of its base holds, which `askedSoFar` finds in its check's output. */
const ASKED = 'the implementer is asked to merge the base';

/**
 * Whether the check `check` of the try `n` of `step` printed `ASKED`: the condition it waits on was written to ask a merge of the
 * base, its message being what the check prints (`nemia check-output`).
 * @param id The run.
 * @param step The step whose try is read.
 * @param n The try.
 * @param check The check that waits on the condition.
 */
function askedOn(id: string, step: string, n: number, check: string) {
  const args = ['check-output', id, step, '--try', String(n), '--check', check, '--match', ASKED];
  const ran = run('nemia', args);
  if (ran.status !== 0) throw new Refusal(`\`nemia ${args.join(' ')}\` failed, so the merges asked of this run are unknown: ${ran.err}`);
  return ran.out.trim() !== '';
}

/**
 * How many merges of the base were asked of the run's implementer, as a step with a session of its own counts them: its tries moved behind
 * by the landing (each a send-back, `nemia refresh <run> --base`, a person's own not counted), and its earlier tries whose check `check`
 * was written
 * `False` asking it to merge the base itself (`ASKED`).
 * @param id The run.
 * @param step The step with a session, whose tries are counted.
 * @param check The check of the step that waits on the condition written.
 */
function askedSoFar(id: string, step: string, check: string) {
  const tries = triesOf(id, step);
  const merges = sentOf(tries).length;
  const earlier = tries.filter((t) => t?.current !== true && t?.cause !== 'merge' && typeof t?.try === 'number');
  return merges + earlier.filter((t) => askedOn(id, step, t?.try as number, check)).length;
}

/**
 * A conflict with the base or a red ci the landing met on `step`'s try, sent back to the implementer or left to a person.
 * @param id The run.
 * @param step The land step, whose tries are counted.
 * @param met What the landing met: a conflict, with the files the program read, none where GitHub only says it conflicts; or a red, with
 * the
 *   words the implementer is handed.
 * @param refused The refusal as the program would write it for a person: why, and its code.
 *
 * A merge already asked for the run, as where the pass that asked it died before writing its condition, is refused by the verb as `Raced`:
 * it reads as sent, so a restart never calls a person for a send-back that is under way.
 */
export function sentBack<R extends string>(id: string, step: string, met: Met, refused: { message: string; reason: R }) {
  const sent = sentSoFar(id, step);
  const person = (message: string, remedies: Barred['remedies']) =>
    ({ status: 'False' as const, message, unblock: 'person' as const, reason: refused.reason, remedies }) satisfies Sent<R>;
  const words = met.said === undefined ? [] : ['--message', met.said];
  if (sendBackWrite({ cause: met.cause, sent: sent.length }) === 'refuse')
    return person(
      `${refused.message}\nThe landing sent this run back ${sent.length} times already, the most: ${triedSaid(sent)}.`,
      sendBack({ id, step }, words.length > 0),
    );
  const ran = run('nemia', ['refresh', id, '--base', ...words]);
  if (ran.status !== 0 && !/^\s*Raced\b/m.test(ran.err))
    return person(`${refused.message}\nSending the work back was refused: ${ran.err}`, [recheck({ id, step })]);
  return {
    status: 'Unknown' as const,
    reason: SENT_BACK,
    message: `${metSaid(met)}: sent back to the implementer (${sent.length + 1} of ${SEND_BACKS}), and review reads what changed, before the landing tries again`,
  } satisfies Sent<R>;
}

/** What the landing met, in one sentence. */
const metSaid = (met: Met) =>
  met.cause === 'red' || met.said !== undefined
    ? (met.said ?? '').split('\n')[0].replace(/\.$/, '')
    : `the work conflicts with the base${met.conflicts.length ? ` in ${met.conflicts.join(', ')}` : ''}`;

/** What a conflict on a step with a session of its own comes to: its next try asked to merge the base, or a person's refusal. */
export type Retried<R extends string> = { message: string; reason: R } & ({ status: 'False'; unblock: 'retry' } | Barred);

/**
 * A conflict with the base met on the try of `step`, a step with a session of its own (implement), sent back to that session or left to
 * a person: `False` for a retry, its words naming the merge asked, while the step was asked fewer merges than `SEND_BACKS`, the
 * landing's send-backs among them (`askedSoFar`; the landing's own count, `sentBack`, takes none of these asks); else `False` for a
 * person, saying how many were asked.
 * @param id The run.
 * @param step The step, whose tries are counted.
 * @param check The check of the step that waits on the condition written.
 * @param refused The refusal as the program would write it: why, and its code.
 * @param how The merge the session is asked to make, in the words its next try reads.
 */
export function retriedBack<R extends string>(
  id: string,
  step: string,
  check: string,
  refused: { message: string; reason: R },
  how: string,
) {
  const sent = askedSoFar(id, step, check);
  if (sendBackWrite({ cause: 'conflict', sent }) === 'refuse')
    return {
      status: 'False' as const,
      unblock: 'person' as const,
      reason: refused.reason,
      message: `${refused.message}\n${sent} merges of the base were asked of the implementer for this run already, the most.`,
      remedies: askAgain({ id, step }),
    } satisfies Retried<R>;
  return {
    status: 'False' as const,
    unblock: 'retry' as const,
    reason: refused.reason,
    message: `${refused.message}\n${how}\n${ASKED} on its next try (merge ${sent + 1} of ${SEND_BACKS}).`,
  } satisfies Retried<R>;
}
