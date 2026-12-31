/**
 * What a landing does with a conflict no refresh of derived files mends, and with a red ci one re-run did not clear: sends it back to the
 * work, once the run was not sent back too often, or leaves it to a person (`sentBack`). And what the `ci` of implement, a step with a
 * session of its own, does with a conflict (`retriedBack`): its next try is asked to merge the base while fewer than `SEND_BACKS` merges
 * were asked of it, the landing's send-backs among them. The decision is `sendBackWrite`'s, proved by its contract; the rest is here: the
 * tries of a step as the api serves them (one moved behind by a merge of the base has the cause `merge`), what a try's check printed, and
 * the merge itself, which files the implementer again with the conflicting files named, or for a red with the head judged, the failing jobs
 * and their address. One count holds both, a person's own send-back left out of it. A `False` left to a person says only why, and
 * carries its fixes.
 */
import { NemiaError } from '@nemia/sdk';
import { ENTERS_NONE, Refusal, run } from './command.ts';
import { here } from './here.ts';
import { inTurn } from './in-turn.ts';
import { fetched } from './landing.ts';
import { SEND_BACKS, sendBackWrite } from './land-write.ts';
import { type Barred, askAgain, recheck, sendBack } from './remedies.ts';
import { SENT_BACK } from './served.ts';

/**
 * The repository's own checkout fast-forwarded onto `origin/<onto>` where it is clean on the base with no merge in progress, and behind
 * it: what was done, in words. Never merges in a person's checkout, and never refuses: the next run's landing brings it up. A merge asked
 * of the implementer reads this base, so whoever asks one brings it up first. One hook works in a checkout at a time.
 * @param repo The repository's own checkout, or none where the run has none.
 * @param onto The base branch.
 */
export async function forwarded(repo: string | null, onto: string) {
  if (!repo) return 'the repository has no checkout here to fast-forward';
  const hold = async (...args: string[]) => await run('git', args, repo);
  return await inTurn({ kind: 'checkout', of: repo }, async () => {
    const left = 'the checkout is brought up by the next landing';
    const read = await fetched(repo).catch((err: unknown) => {
      if (err instanceof Refusal) return err.message;
      throw err;
    });
    if (typeof read === 'string') return `${read} In ${repo}, ${left}`;
    if (read.status !== 0) return `\`git fetch origin\` failed in ${repo}: ${left}`;
    const on = (await hold('symbolic-ref', '--short', 'HEAD')).out.trim();
    const dirty = (await hold('status', '--porcelain', '--untracked-files=no', ENTERS_NONE)).out.trim();
    if (on !== onto || dirty || (await hold('rev-parse', '-q', '--verify', 'MERGE_HEAD')).status === 0)
      return `the checkout ${repo} is not clean on \`${onto}\`, so it was not fast-forwarded: the next landing brings it up`;
    if ((await hold('merge', '--ff-only', `origin/${onto}`)).status !== 0)
      return `\`${onto}\` in ${repo} was not fast-forwarded to origin/${onto}: it holds commits upstream does not`;
    return `\`${onto}\` in ${repo} is fast-forwarded to ${(await hold('rev-parse', 'HEAD')).out.trim().slice(0, 12)}`;
  });
}

/**
 * What the landing met that the work can mend: a conflict with the base, in the files named, or a red ci, in the words a refusal says it.
 * A merge git would make as text, with nothing to resolve, says what it is for (`said`): it is asked only with words.
 */
export type Met = { cause: 'conflict'; conflicts: readonly string[]; said?: string } | { cause: 'red'; said: string };

/** What a conflict or a red at the landing comes to: the work sent back to the implementer, or a person's refusal with the words it had. */
type Sent<R extends string> = { status: 'Unknown'; message: string; reason: typeof SENT_BACK } | (Barred & { message: string; reason: R });

/** A try of a step as the api serves it, as far as the programs read one. */
type Tried = {
  try?: unknown;
  cause?: unknown;
  current?: unknown;
  sentBack?: { by?: { kind?: unknown }; message?: unknown };
} | null;

/** What the api answers at `path`; refuses where it cannot be read, since the merges asked of the run are then unknown. */
async function readAt(path: string) {
  try {
    return await here().nemia.request('GET', path);
  } catch (err) {
    if (!(err instanceof NemiaError)) throw err;
    throw new Refusal(`${err.message}, so the merges asked of this run are unknown`);
  }
}

/**
 * The tries of `step`, earliest first; refuses where they cannot be read.
 * @param id The run.
 * @param step The step whose tries are read.
 */
async function triesOf(id: string, step: string) {
  const said = await readAt(`/api/runs/${encodeURIComponent(id)}/steps/${encodeURIComponent(step)}?include=tries`);
  const tries = (said as { tries?: unknown } | null | undefined)?.tries;
  if (!Array.isArray(tries)) throw new Refusal(`the step ${step} of ${id} names no tries, so the merges asked of this run are unknown`);
  return tries as Tried[];
}

/**
 * The tries of `step` the landing sent the run back over, conflicts and reds together: those moved behind by a merge of the base, but one a
 * person asked by hand. A try recorded before the asker was kept names none, and is the landing's.
 * @param id The run.
 * @param step The land step.
 */
const sentSoFar = async (id: string, step: string) => sentOf(await triesOf(id, step));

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
 * base, its message being what the check prints.
 * @param id The run.
 * @param step The step whose try is read.
 * @param n The try.
 * @param check The check that waits on the condition.
 */
async function askedOn(id: string, step: string, n: number, check: string) {
  const asked = new URLSearchParams({ check, match: ASKED }).toString();
  const at = `/api/runs/${encodeURIComponent(id)}/steps/${encodeURIComponent(step)}/tries/${n}/check/output`;
  const { lines } = (await readAt(`${at}?${asked}`)) as { lines?: readonly unknown[] };
  return (lines ?? []).length > 0;
}

/**
 * How many merges of the base were asked of the run's implementer, as a step with a session of its own counts them: its tries moved behind
 * by the landing (each a send-back, a person's own not counted), and its earlier tries whose check `check`
 * was written
 * `False` asking it to merge the base itself (`ASKED`).
 * @param id The run.
 * @param step The step with a session, whose tries are counted.
 * @param check The check of the step that waits on the condition written.
 */
async function askedSoFar(id: string, step: string, check: string) {
  const tries = await triesOf(id, step);
  const merges = sentOf(tries).length;
  const earlier = tries.filter((t) => t?.current !== true && t?.cause !== 'merge' && typeof t?.try === 'number');
  const asked = await Promise.all(earlier.map(async (t) => await askedOn(id, step, t?.try as number, check)));
  return merges + asked.filter(Boolean).length;
}

/** The merge of the base asked of the run's implementer, with `words` if any: undefined once asked, else why it was refused. */
async function mergeAsked(id: string, words: string | undefined) {
  const { nemia, factory } = here();
  try {
    const path = `/api/namespaces/${encodeURIComponent(factory)}/runs/${encodeURIComponent(id)}/refresh`;
    await nemia.request('POST', path, { base: true, ...(words === undefined ? {} : { message: words }) });
    return undefined;
  } catch (err) {
    if (!(err instanceof NemiaError)) throw err;
    return err.reason === 'Raced' ? undefined : err.message;
  }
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
 * A merge already asked for the run, as where the program that asked it stopped before writing its condition, is refused as `Raced`:
 * it reads as sent, so a restart never calls a person for a send-back that is under way.
 */
export async function sentBack<R extends string>(id: string, step: string, met: Met, refused: { message: string; reason: R }) {
  const sent = await sentSoFar(id, step);
  const person = (message: string, remedies: Barred['remedies']) =>
    ({ status: 'False' as const, message, unblock: 'person' as const, reason: refused.reason, remedies }) satisfies Sent<R>;
  if (sendBackWrite({ cause: met.cause, sent: sent.length }) === 'refuse')
    return person(
      `${refused.message}\nThe landing sent this run back ${sent.length} times already, the most: ${triedSaid(sent)}.`,
      sendBack({ id, step }, met.said !== undefined),
    );
  const refusal = await mergeAsked(id, met.said);
  if (refusal !== undefined) return person(`${refused.message}\nSending the work back was refused: ${refusal}`, [recheck({ id, step })]);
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
type Retried<R extends string> = { message: string; reason: R } & ({ status: 'False'; unblock: 'retry' } | Barred);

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
export async function retriedBack<R extends string>(
  id: string,
  step: string,
  check: string,
  refused: { message: string; reason: R },
  how: string,
) {
  const sent = await askedSoFar(id, step, check);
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
