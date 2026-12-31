/**
 * What `turn` and `landed` both read of a run about to land on GitHub, and what both do to its branch: how its pull request stands
 * (`readGithub`), whether it lands alone or beside others, and the base merged into a head that lacks it (`broughtUp`).
 */
import { blendedWith, gatesBefore } from '../landing/accepted.ts';
import { Refusal, Unread, base } from '../landing/command.ts';
import { here } from '../landing/here.ts';
import type { Judging } from '../landing/hook.ts';
import { fetched, tips } from '../landing/landing.ts';
import { FailedOnConflict, Unmerged, refresh } from '../landing/refresh.ts';
import { MENDS, type Remedies, mended, sendBack } from '../landing/remedies.ts';
import { forwarded, sentBack } from '../landing/send-back.ts';
import { type ServedRun, landStepOf } from '../landing/served.ts';
import type { Given } from './given.ts';
import { type Pr, derivesOf, ghHere, origin, ownWhy, pastHeadOf, pullOf } from './pull.ts';

/** What was read of a run's pull request, with the run's gates that ask about files. */
export type Standing = Awaited<ReturnType<typeof readGithub>>;

/**
 * The False of a refusal no step can mend: `message`, unblocked by a person.
 * @param message Why.
 * @param reason The state written with it.
 * @param remedies The person's fixes.
 */
export const personal = <R extends string>(message: string, reason: R, remedies: Remedies) => ({
  status: 'False' as const,
  message,
  unblock: 'person' as const,
  reason,
  remedies,
});

/**
 * Reads how the run's pull request stands on GitHub, and its result branches here.
 * @param served The run.
 */
export async function readGithub(served: ServedRun) {
  const id = served.metadata.name;
  await origin();
  const onto = await base('the landing', ghHere);
  const named = await tips(id);
  const found = await pullOf(id, onto);
  const pr: Pr | undefined = 'pr' in found ? found.pr : undefined;
  const ownNot = pr && found.pull !== 'merged' ? await ownWhy(pr, onto, named) : undefined;
  const ours = pr !== undefined && found.pull !== 'merged' && ownNot === undefined;
  const ahead = pr !== undefined && !ours && (found.pull === 'open' || found.pull === 'conflicting') && (await pastHeadOf(pr, onto, named));
  return {
    ahead,
    id,
    onto,
    named,
    found,
    pr,
    ownNot,
    ours,
    repo: served.spec.repo,
    step: landStepOf(served),
    gates: gatesBefore(served, landStepOf(served)),
  };
}

/**
 * Whether the run's branch changes a path the factory derives, since it forked from the base.
 * @param r What was read of the run's pull request.
 * @param given What the factory names.
 */
export async function derivesNamed(r: Standing, given: Given) {
  const mine = r.pr && r.named.find((it) => it.branch === r.pr!.headRefName);
  return mine !== undefined && (await derivesOf(r.onto, mine.tip, given.derives));
}

/**
 * The accepted files the base changed too, as the remote has the base now, after a fetch; none where no gate of the run asks about files.
 * @param r What was read of the run's pull request.
 */
export async function blendedOn(r: Standing) {
  if (r.gates.length === 0 || !r.pr) return [];
  const read = await fetched();
  if (read.status !== 0) throw new Unread(`\`git fetch origin\` failed, so the base the files are read against is unknown: ${read.err}`);
  return await blendedWith(r.gates, `origin/${r.onto}`, r.pr.headRefOid);
}

/**
 * Whether the run lands alone, brought up to the base first: its branch changes a path the factory derives, or a file accepted at one of
 * its gates that the base changed too, whose merge the gate then reads.
 * @param r What was read of the run's pull request.
 * @param given What the factory names.
 */
export const landsAlone = async (r: Standing, given: Given) => (await derivesNamed(r, given)) || (await blendedOn(r)).length > 0;

/**
 * Whether the run lands side by side (`landingParallel`): its pull request open, not conflicting, and its branch changing no derived
 * path nor an accepted file the base changed too, so it is merged as GitHub tested it merged with the base, behind the base or not.
 * @param r What was read of the run's pull request.
 * @param given What the factory names.
 */
export async function besideOthers(r: Standing, given: Given) {
  return given.parallel && r.found.pull === 'open' && !(await landsAlone(r, given));
}

/**
 * The base merged into the run's head that lacks it, the factory's install and refresh run where it names them, and pushed (`refresh.ts`):
 * `status` with the words `said` gives of the head pushed, or False with the refusal's words, nothing pushed. Where a command could not
 * be run, an unread: the hook is asked again.
 * @param r What was read of the run's pull request.
 * @param pr The run's own open pull request.
 * @param given What the factory names.
 * @param held Told that a command of the factory's waits for the machine's room.
 * @param status What is written once the head is pushed: True for the turn, Unknown for `landed`, which waits for ci on it.
 * @param said The words written with `status`, of the head pushed.
 */
export async function broughtUp<S extends 'True' | 'Unknown'>(
  r: Standing,
  pr: Pr,
  given: Given,
  held: Judging['held'],
  status: S,
  said: (head: string) => string,
) {
  try {
    const head = await refresh({
      run: r.id,
      pr: pr.number,
      branch: pr.headRefName,
      tip: pr.headRefOid,
      onto: r.onto,
      command: given.refresh,
      derives: given.derives,
      install: given.install,
      installMemory: given.installMemory,
      held,
    });
    return { status, message: said(head), reason: 'Refreshed' as const };
  } catch (err) {
    if (!(err instanceof Refusal) || err instanceof Unread) throw err;
    if (err instanceof Unmerged) return await sentBackOnGithub(r, err.files, { message: err.message, reason: 'RefreshRefused' });
    const fixes = mended(r, err.mend ?? MENDS.git(here().cwd));
    return personal(err.message, 'RefreshRefused', err instanceof FailedOnConflict ? [sendBack(r, true)[0], ...fixes] : fixes);
  }
}

/**
 * A conflict with the base on GitHub sent back to the implementer: the repository's checkout is brought up to `origin/<base>` first, since
 * the merge's trial reads the local base branch, and a stale one would read it clean.
 * @param r What was read of the run's pull request.
 * @param conflicts The files that conflict, where the pass read them.
 * @param refused The words and code of the refusal a person would be given where the run is not sent back.
 */
export async function sentBackOnGithub<R extends string>(
  r: Standing,
  conflicts: readonly string[],
  refused: { message: string; reason: R },
) {
  await forwarded(r.repo, r.onto);
  return await sentBack(r.id, r.step, { cause: 'conflict', conflicts }, refused);
}
