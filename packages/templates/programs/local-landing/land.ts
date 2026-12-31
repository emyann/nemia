/**
 * The program `land`: lands the factory's runs in the repository's own checkout, where there is no remote, one at a time, and answers
 * the condition `landed` that the land steps wait on. The checkout, clean on the base, takes every result branch of the run in one
 * `git merge --no-ff --no-commit`; the factory's local check judges the merged tree behind the wall, and the merge is committed, or taken
 * back and `landed` refused. Its subject is the first line of the run's brief, its body one line per commit of the result.
 *
 * One hook works in a checkout from its read to its commit, the run started first of those that wait ahead of the others, and reads the
 * run again once it is its turn. A gate that asks a yes for files is waited on, and an accepted file the base changed too is sent back to
 * the work, to merge the base, before anything is staged. A result already on the base, by its patches, reads as landed, and a merge a
 * stopped landing left staged is taken back: so a program started again lands nothing twice.
 */
import fs from 'node:fs';
import { type ConditionCall, program } from '@nemia/sdk';
import { type Gate, acceptedHere, awaitingFiles, blendedWith, filesSaid, gatesBefore } from '../landing/accepted.ts';
import { ENTERS_NONE, Unread, agentStarted, git, run, seconds, walled } from '../landing/command.ts';
import { here, toItsEnd } from '../landing/here.ts';
import { type Handed, type Judging, answered, logged, orNotRun } from '../landing/hook.ts';
import { inTurn } from '../landing/in-turn.ts';
import { type Checkout, localWrite } from '../landing/land-write.ts';
import { type Branch, leftOut, mergeOf, short, tips } from '../landing/landing.ts';
import { type Barred, MENDS, type Remedies, mended, sendBack } from '../landing/remedies.ts';
import { sentBack } from '../landing/send-back.ts';
import { type ServedRun, ageOf, landStepOf, landingOf, servedOf } from '../landing/served.ts';

/** The states `landed` is written with, as its reason: one word for where it stands. */
const LANDED = [
  'Merged',
  'Busy',
  'SentBack',
  'AwaitingFiles',
  'Conflicting',
  'Unstarted',
  'Failed',
  'Uncommitted',
  'AwaitingRoom',
  'NotRun',
] as const;

/** What is written of `landed`: its status, its state, its words, the commit it is about, and with a False who mends it and how. */
export type Written = { message: string; reason: (typeof LANDED)[number]; subject?: string } & ({ status: 'True' | 'Unknown' } | Barred);

/** What the factory names: its local check, and the memory that asks. */
type Given = { readonly localCheck: string; readonly localCheckMemory: string };

/** How many seconds the local check may run on a merged tree; `WF_LAND_CHECK_SECONDS` sets it. */
const CHECK_SECONDS = 1800;

/**
 * The False of a refusal no step can mend: `message`, unblocked by a person.
 * @param message Why.
 * @param reason The state written with it.
 * @param remedies The person's fixes.
 */
const personal = <R extends string>(message: string, reason: R, remedies: Remedies) => ({
  status: 'False' as const,
  message,
  unblock: 'person' as const,
  reason,
  remedies,
});

/** `commits` of the run's result branches the base lacks, one line each, as the merge's body: its subjects as git holds them. */
const subjectsOf = async (named: readonly Branch[], onto: string) => {
  const each = named.map((it) =>
    git(`the commits of ${it.branch}`, 'log', '--no-merges', '--reverse', '--format=- %s', `${onto}..${it.branch}`),
  );
  return (await Promise.all(each)).filter(Boolean).join('\n');
};

/** The repository's checkout read as the local landing needs it: ready, holding a merge of this run's, or a person's. */
async function checkoutOf(repo: string, onto: string, named: readonly Branch[]) {
  const inIt = async (...args: string[]) => await run('git', args, repo);
  const heads = (await inIt('rev-parse', '-q', '--verify', 'MERGE_HEAD')).status === 0 ? await readHeads(repo) : [];
  if (heads.length) {
    const ours = heads.every((head) => named.some((it) => it.tip === head));
    return { checkout: (ours ? 'ours' : 'busy') as Checkout, why: ours ? '' : 'a merge of something else is in progress in it' };
  }
  const on = (await inIt('symbolic-ref', '--short', 'HEAD')).out.trim();
  if (on !== onto) return { checkout: 'busy' as Checkout, why: `it is on \`${on || 'no branch'}\`, not on the base branch \`${onto}\`` };
  const dirty = (await inIt('status', '--porcelain', '--untracked-files=no', ENTERS_NONE)).out.trim();
  if (dirty) return { checkout: 'busy' as Checkout, why: `it has uncommitted changes:\n${dirty}` };
  return { checkout: 'ready' as Checkout, why: '' };
}

/** The commits a merge in progress in `repo` merges: the lines of its `MERGE_HEAD`. */
async function readHeads(repo: string) {
  const file = (await run('git', ['rev-parse', '--git-path', 'MERGE_HEAD'], repo)).out.trim();
  const path = file.startsWith('/') ? file : `${repo}/${file}`;
  return fs.existsSync(path) ? fs.readFileSync(path, 'utf8').split('\n').filter(Boolean) : [];
}

/** The merge in progress in `repo` taken back, and what the check wrote of the tree. */
const taken = (repo: string) =>
  toItsEnd(async () => {
    await run('git', ['merge', '--abort'], repo);
    await run('git', ['reset', '-q', '--hard'], repo);
  });

/**
 * The local check run on the tree staged in `repo` for the run `id`, behind the wall, since the tree is the branch's: its exit and the
 * end of what it printed. Where it could not be run the merge is taken back, and the hook is asked again.
 */
async function judged(id: string, repo: string, command: string, given: Given, held: Judging['held']) {
  try {
    const ran = await walled(id, repo, command, seconds('WF_LAND_CHECK_SECONDS', CHECK_SECONDS), {
      memory: given.localCheckMemory,
      setting: 'landingCheckMemoryRequest',
      held: (words) => held(`the local check (\`${command}\`) ${words}`),
    });
    const said = `${ran.out}${ran.err}`.trim().split('\n').slice(-30).join('\n');
    return { ok: ran.status === 0, status: ran.status, said };
  } catch (err) {
    await taken(repo);
    throw err;
  }
}

/** Every result branch staged in one merge in `repo`, judged by the local check and committed; or taken back and False. */
async function mergedHere(served: ServedRun, repo: string, onto: string, named: readonly Branch[], given: Given, held: Judging['held']) {
  const id = served.metadata.name;
  const at = { id, step: landStepOf(served) };
  const subject = served.spec.brief.split('\n')[0].trim() || `Land ${id}`;
  const body = await subjectsOf(named, onto);
  const staged = await run('git', ['merge', '-q', '--no-ff', '--no-commit', ...named.map((it) => it.tip)], repo);
  if ((await run('git', ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], repo)).status !== 0)
    return personal(
      `Not merged into ${onto}: \`git merge\` of ${named.map((it) => it.branch).join(', ')} did not start in ${repo}: ${staged.err}`,
      'Unstarted',
      mended(at, MENDS.git(repo)),
    );
  const conflicts = (await run('git', ['diff', '--name-only', '--diff-filter=U', ENTERS_NONE], repo)).out.trim();
  if (conflicts || staged.status !== 0) {
    await taken(repo);
    if (conflicts)
      return await sentBack(
        id,
        at.step,
        { cause: 'conflict', conflicts: conflicts.split('\n') },
        {
          message: `Not merged into ${onto}: the work conflicts with it in ${conflicts.split('\n').join(', ')}. The merge is taken back.`,
          reason: 'Conflicting',
        },
      );
    return personal(
      `Not merged into ${onto}: \`git merge\` failed in ${repo}: ${staged.err}\nThe merge is taken back.`,
      'Conflicting',
      mended(at, MENDS.git(repo)),
    );
  }
  if (given.localCheck) {
    const checked = await judged(id, repo, given.localCheck, given, held);
    if (!checked.ok) {
      await taken(repo);
      return personal(
        `Not merged into ${onto}: the local check (\`${given.localCheck}\`) ${checked.status === null ? 'did not finish' : `exited ${checked.status}`} on the merged tree. The merge is taken back. It said:\n${checked.said}`,
        'Failed',
        sendBack(at, true),
      );
    }
    await run('git', ['checkout', '-q', '--', '.'], repo);
  }
  await agentStarted(repo);
  const made = await run('git', ['commit', '-q', '--no-verify', '-m', subject, ...(body ? ['-m', body] : [])], repo);
  if (made.status !== 0) {
    await taken(repo);
    return personal(
      `Not merged into ${onto}: \`git commit\` failed in ${repo}: ${made.err}\nThe merge is taken back.`,
      'Uncommitted',
      mended(at, MENDS.git(repo)),
    );
  }
  const landed = short((await run('git', ['rev-parse', 'HEAD'], repo)).out.trim());
  logged(id, `the result is merged into ${onto} in ${repo} as ${landed}`);
  return { status: 'True' as const, reason: 'Merged' as const, subject: landed, message: `Merged into ${onto}` };
}

/** The wait of a landing in the checkout on a gate that has yet to accept what it would merge. */
async function awaitingHere(id: string, gates: readonly Gate[], named: readonly Branch[]) {
  const { owed: _, ...files } = await awaitingFiles(id, gates, named);
  return { status: 'Unknown' as const, ...files };
}

/**
 * The work sent back to merge its base, nothing staged, for accepted files the base changed too: git would merge each into a content the
 * gate never read.
 * @param served The served run.
 * @param onto The base branch.
 * @param blended The files.
 */
async function blendedBack(served: ServedRun, onto: string, blended: readonly string[]) {
  const id = served.metadata.name;
  const what = `\`${onto}\` changed ${blended.length === 1 ? 'an accepted file' : 'accepted files'} too: ${filesSaid(blended)}`;
  return await sentBack(
    id,
    landStepOf(served),
    {
      cause: 'conflict',
      conflicts: blended,
      said: `${what}.\nMerge \`${onto}\`, keep both meanings in each file named, and change nothing else: a person accepts what the merge makes of it.`,
    },
    {
      message: `${what}. Merged as they stand, they would land with a content nobody accepted, so nothing is merged.`,
      reason: 'Conflicting',
    },
  );
}

/** What the program does for `landed` with no remote, and the condition it writes. */
async function landedHere({ served, held }: Judging, given: Given, repo: string, onto: string) {
  const id = served.metadata.name;
  const named = await tips(id);
  if (named.length === 0)
    throw new Unread(
      `${repo} has no branch under \`wf/${id}/\`: fetch the run's result branches into it, \`git fetch origin "+refs/heads/wf/${id}/*:refs/heads/wf/${id}/"\``,
    );
  const on = (await leftOut(named, onto)).length === 0;
  const { checkout, why } = await checkoutOf(repo, onto, named);
  const gates = gatesBefore(served, landStepOf(served));
  const accepted = await acceptedHere(gates, named);
  const blended = on ? [] : [...new Set((await Promise.all(named.map((it) => blendedWith(gates, onto, it.tip)))).flat())];
  const act = localWrite({ onBase: on, checkout, accepted, blended: blended.length > 0 });
  if (act === 'abort') {
    await taken(repo);
    logged(id, `took back a merge a stopped landing left staged in ${repo}`);
    return undefined;
  }
  if (act === 'pass') {
    const merge = await mergeOf(named, onto);
    logged(id, `every commit of \`wf/${id}/\` is on ${onto} in ${repo}, by its patch${merge ? `, merged as ${short(merge)}` : ''}`);
    return {
      status: 'True' as const,
      reason: 'Merged' as const,
      ...(merge ? { subject: short(merge) } : {}),
      message: `Merged into ${onto}`,
    };
  }
  if (act === 'wait' && checkout === 'ready') return await awaitingHere(id, gates, named);
  if (act === 'sendBack') return await blendedBack(served, onto, blended);
  if (act === 'wait')
    return {
      status: 'Unknown' as const,
      reason: 'Busy' as const,
      message: `Waiting to merge into ${onto}: the checkout ${repo} is in use. Commit or stash what is there and run \`git switch ${onto}\`, and the landing goes on. What holds it: ${why}`,
    };
  return await mergedHere(served, repo, onto, named, given, held);
}

/** Whether the run still stands on the try the hook was asked about, once its turn at the checkout came. */
const stillAsked = async ({ served, tried }: Judging) => {
  const now = servedOf(await here().nemia.run(served.metadata.name));
  return landingOf(now)?.current?.try === tried;
};

/** Answers `landed`, in the run's turn at the checkout. */
const landedOf = (call: Handed, given: Given) =>
  answered(
    'landed',
    call,
    ({ spec }) => spec.repo ?? undefined,
    async (judging) => {
      const { metadata, spec } = judging.served;
      const { repo, branch } = spec;
      if (!repo || !branch) throw new Unread(`${metadata.name} names no repository or base branch to land in`);
      const work = async () => ((await stillAsked(judging)) ? await landedHere(judging, given, repo, branch) : undefined);
      return (await inTurn({ kind: 'checkout', of: repo }, () => orNotRun(work), ageOf(judging.served))) satisfies Written | undefined;
    },
  );

const SETTINGS = { localCheck: 'string', landingCheckMemoryRequest: 'string' } as const;

const land = program({
  name: 'land',
  description: "Lands the factory's runs one at a time in the repository's own checkout, once each change is judged there.",
  shared: true,
  settings: SETTINGS,
});

/** The hook that answers each condition, by the condition's name. */
export const hooks = {
  landed: (call: ConditionCall<typeof SETTINGS>) =>
    landedOf(call, { localCheck: call.settings.localCheck.trim(), localCheckMemory: call.settings.landingCheckMemoryRequest.trim() }),
};

land.condition('landed', { states: LANDED }, hooks.landed);

export default land;
