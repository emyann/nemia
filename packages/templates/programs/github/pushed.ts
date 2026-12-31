/**
 * The condition `pushed` of a step's try, which the program `github` answers: the step's branch on `origin` at its commit, and the one pull
 * request CI judges, opened or brought up to date from the step's closeout (`title`, `description`) and labelled from its run's labels.
 * It acts on the host, with the machine's sign-in to GitHub, so no session and no check needs one. What is done is `pushedWrite`'s
 * (`ci-write.ts`): this module reads the world, does the act it answers, reads again and asks again, until the answer ends the pass.
 *
 * - **Pushed**: the workspace's `HEAD`, to the step's own branch `wf/<run>/<leaf>` and no other, never the remote's default branch, never
 *   forced, no git hook run (`pushTo`, `landing.ts`). A ref the remote rejects is the session's to answer, by a merge.
 * - **Opened or updated**: opened by `gh pr create` with its labels, since a check its opening starts may read them. GitHub's own create
 *   takes none, over REST or GraphQL, so `gh` gives them in the request right after, within the one command, and GitHub sends `labeled`
 *   after `opened`: a check started by the first can still read none, and its run on the second is the one that counts (`latest`,
 *   `ci-log.ts`). Updated over REST (`repos/{owner}/{repo}/pulls`), never `gh pr edit`, whose query asks for the project cards GitHub
 *   refuses since it deprecated Projects (classic). One is opened only where none is open, never a draft; the open one is written to only
 *   where its title, its description or its labels are not what they should be.
 * - **Labelled**: by the factory's rules (`pullRequestLabels`), apart by whitespace, each `<key>=<value>:<label>`, which gives `<label>` to
 *   a run whose label `<key>` is `<value>`. A label the rules give is added, any other a rule could give is removed, so a run relabelled is
 *   followed, and a label no rule gives, a person's, is left as it is. No rule labels nothing.
 * - **Proved**: `True` only once GitHub shows the pull request's head at the commit pushed, read again for a bounded few seconds
 *   (`HEAD_SECONDS`), since GitHub moves it a moment after the push; past them the next ask reads it.
 *
 * `False` for a person: `gh` missing or signed out, no `origin`, a rule that is malformed, gives a label the repository lacks, or none that
 * matches the run, a draft, another base, or several open pull requests. `False` for a retry: a workspace off the step's branch, a
 * closeout with no title or description, a rejected push, or a pull request GitHub refuses as told (`TOLD_REFUSED`). A failure that says
 * nothing of the work is `Unknown` with its words, and read again when it is next asked. Nothing is carried from one ask to the next.
 *
 * Each is written with where it stands, a state of `states.ts`: `Pushed`; `Pushing`, a push that failed and is made again; `Waiting`,
 * for GitHub to list, take or show the pull request; `Unread`, a read that failed; `Refused`, for a retry; `Blocked`, for a person.
 *
 * A `False` for a person says only why, and carries its fixes (`remedies.ts`): for a run no rule matches, one that sets a label the rules
 * take and checks again.
 */
import { type Opened, type PushedRead, pushedWrite } from './ci-write.ts';
import { setTimeout as sleep } from 'node:timers/promises';
import { type Ran, Refusal, Unread, base, run, saidWhole, seconds, unauthed } from '../landing/command.ts';
import { here } from '../landing/here.ts';
import { type Handed, answered } from '../landing/hook.ts';
import { pushTo, short } from '../landing/landing.ts';
import { gh, hinted, parsed } from './gh.ts';
import { type LabelRule, ruleOf, settable } from './label-rules.ts';
import { type Mend, type Remedies, MENDS, mended, relabel } from '../landing/remedies.ts';
import { branchOf } from '../landing/served.ts';
import { folderOfStep } from './ci.ts';
import type { Given } from './given.ts';
import type { Written } from './states.ts';

/** How long, in seconds, a hook reads the pull request's head again for after a push; `WF_PR_HEAD_SECONDS` sets it. */
const HEAD_SECONDS = 10;

/** How long it sleeps between two reads of the head, in seconds; `WF_PR_HEAD_POLL_SECONDS` sets it. */
const HEAD_POLL_SECONDS = 2;

/** An open pull request as this module reads one. */
type Pr = {
  number: number;
  url: string;
  isDraft: boolean;
  baseRefName: string;
  headRefOid: string;
  title?: string;
  body?: string;
  labels?: { name: string }[];
};

/** The step whose condition is judged: its run with the run's labels, its name, its try, its branch and its workspace. */
type Judged = {
  id: string;
  labels: Readonly<Record<string, string>>;
  step: string;
  tried: number;
  branch: string;
  cwd: string;
};

/** What the step's closeout says of its pull request. */
type Told = { title: string; description: string };

/** Why only a person can answer, and what they can do. */
type Refused = { why: string; remedies: Remedies };

/** The labels the rules give the run, and every label a rule could give. */
type Plan = { want: ReadonlySet<string>; givable: ReadonlySet<string> };

/**
 * What a hook knows of the step: what `pushedWrite` is handed, the words for each side that may have to answer, and what the acts need.
 */
type World = {
  read: PushedRead;
  /** Why only a person can answer and their fixes, where `read` says so. */
  person: Refused | undefined;
  /** Why the step's session can answer, where `read` says so. */
  session: string;
  /** Why nothing is decided yet. */
  waiting: string;
  onto: string;
  head: string;
  told: Told;
  plan: Plan;
  pr: Pr | undefined;
};

/** `w` with what an act or a read after it changed: of `pushedWrite`'s facts `read`, and of the rest `more`. */
const moved = (w: World, read: Partial<PushedRead>, more: Partial<World> = {}) =>
  ({ ...w, ...more, read: { ...w.read, ...read } }) satisfies World;

/** What nothing was read of yet, for a step that is due: nobody has anything to answer, and nothing is done. */
const UNREAD: PushedRead = {
  reachable: true,
  labelled: true,
  own: true,
  told: true,
  opened: 'none',
  push: 'due',
  asked: 'none',
  matches: false,
  shown: false,
};

/** The refusal `why`, mended outside Nemia, then checked again. */
const refusal = (j: Judged, why: string, mend: Mend) => ({ why, remedies: mended(j, mend) }) satisfies Refused;

/** Why the machine or the repository gives no way to GitHub, and its fixes; undefined where `gh` is signed in and there is an `origin`. */
async function unreachable(j: Judged) {
  const signedOut = await unauthed('opening the pull request', j.cwd);
  if (signedOut !== undefined) return refusal(j, signedOut.why, signedOut.mend);
  if ((await run('git', ['remote', 'get-url', 'origin'], j.cwd)).status === 0) return undefined;
  return refusal(j, 'this repository has no `origin` remote, and the pull request is opened on it', MENDS.noOrigin(j.cwd));
}

/**
 * Why a run whose labels match none of `rules` is refused: each key the rules read, the run's value of it and the values the rules take;
 * and the one fix, a label they take set over the run's own, or, where they read only the labels Nemia sets, the rules mended. A pull
 * request no rule labels fails a check that reads its labels, found out at the merge.
 */
function unmatched(rules: readonly LabelRule[], j: Judged) {
  const has = (key: string) => (Object.hasOwn(j.labels, key) ? `${key}=${j.labels[key]}` : `no ${key}`);
  const takes = (key: string) => `${key}=${rules.flatMap((rule) => (rule.key === key ? [rule.value] : [])).join('|')}`;
  const keys = [...new Set(rules.map((rule) => rule.key))].map((key) => `\n  the run has ${has(key)}; the rules take ${takes(key)}`);
  const labels = rules.filter(settable).map((rule) => `${rule.key}=${rule.value}`);
  return {
    why: `this run's labels match none of the factory's label rules, so its pull request would carry no label:${keys.join('')}`,
    remedies: labels.length ? relabel(j, labels) : mended(j, MENDS.labelRule()),
  } satisfies Refused;
}

/**
 * The labels the factory's rules `given` give the run, worked out before anything is pushed, or why they cannot be followed: a rule that
 * is none, a run no rule matches, a label the repository lacks. The repository's labels are read only where there is a rule.
 */
async function planned(j: Judged, given: string) {
  const read = given.split(/\s+/).filter(Boolean).map(ruleOf);
  const rules = read.flatMap((one) => (one.rule ? [one.rule] : []));
  const none: Plan = { want: new Set(), givable: new Set() };
  const wrong = read.find((one) => one.why !== undefined)?.why;
  if (wrong !== undefined) return { plan: none, refused: refusal(j, wrong, MENDS.labelRule()) };
  if (!rules.length) return { plan: none };
  const matching = rules.filter((rule) => Object.hasOwn(j.labels, rule.key) && j.labels[rule.key] === rule.value);
  if (!matching.length) return { plan: none, refused: unmatched(rules, j) };
  const plan: Plan = { want: new Set(matching.map((rule) => rule.label)), givable: new Set(rules.map((rule) => rule.label)) };
  const names = await gh(j.cwd, 'api', '--paginate', 'repos/{owner}/{repo}/labels?per_page=100', '--jq', '.[].name');
  const has = new Set(names.split(/\s*\n\s*/).filter(Boolean));
  const lacking = [...plan.givable].filter((label) => !has.has(label));
  if (!lacking.length) return { plan };
  return {
    plan,
    refused: refusal(
      j,
      `the repository has no label ${lacking.map((label) => `\`${label}\``).join(', ')}, which the factory's \`pullRequestLabels\` give`,
      MENDS.missingLabels(lacking, (await hinted<{ html_url?: string }>(j.cwd, 'api', 'repos/{owner}/{repo}'))?.html_url),
    ),
  };
}

/** The open pull requests whose head is the step's branch. */
const pullsOf = async (j: Judged) =>
  parsed<Pr[]>(
    `the pull requests of ${j.branch}`,
    await gh(
      j.cwd,
      'pr',
      'list',
      '--head',
      j.branch,
      '--state',
      'open',
      '--json',
      'number,url,isDraft,baseRefName,headRefOid,title,body,labels',
    ),
  );

/** Which of `Opened` the pull requests `open` are, against the base `onto`, and a person's refusal where they are not one to judge. */
function openedOf(j: Judged, open: readonly Pr[], onto: string) {
  const [pr] = open;
  if (!pr) return { opened: 'none' as Opened, refused: undefined, pr };
  if (open.length > 1)
    return {
      opened: 'several' as Opened,
      refused: refusal(
        j,
        `${open.length} open pull requests have \`${j.branch}\` as their head (${open.map((one) => `#${one.number}`).join(', ')}), and a run has one`,
        MENDS.several(pr, j.branch),
      ),
      pr,
    };
  if (pr.isDraft)
    return {
      opened: 'draft' as Opened,
      refused: refusal(j, `#${pr.number} is a draft, which the CI context branch protection requires does not judge`, MENDS.draft(pr)),
      pr,
    };
  if (pr.baseRefName !== onto)
    return {
      opened: 'otherBase' as Opened,
      refused: refusal(
        j,
        `#${pr.number} is based on \`${pr.baseRefName}\`, not on the remote's default branch \`${onto}\`, so landing it would not land on the base`,
        MENDS.otherBase(pr, onto),
      ),
      pr,
    };
  return { opened: 'open' as Opened, refused: undefined, pr };
}

/** A text as GitHub may give it back: its line endings one kind, its ends trimmed. */
const evened = (text: string) => text.replace(/\r\n?/g, '\n').trim();

/** The labels `pr` lacks of the plan, and those it carries that a rule could give and none gives this run. */
function labelMoves(pr: Pr, plan: Plan) {
  const has = new Set((pr.labels ?? []).map((label) => label.name));
  return {
    adding: [...plan.want].filter((label) => !has.has(label)),
    removing: [...has].filter((label) => plan.givable.has(label) && !plan.want.has(label)),
  };
}

/** Whether `pr` has the title and the description `told`. */
const saysAs = (pr: Pr, told: Told) => evened(pr.title ?? '') === told.title && evened(pr.body ?? '') === told.description;

/** Whether `pr` is as told, and labelled as planned. */
const matching = (pr: Pr, told: Told, plan: Plan) => {
  const { adding, removing } = labelMoves(pr, plan);
  return saysAs(pr, told) && !adding.length && !removing.length;
};

/** The `title` and the `description` of the closeout the step's try signed off with, each empty where it gives none. */
async function toldBy(j: Judged) {
  const read = await here().nemia.step(j.id, j.step);
  const closeout = read.try === j.tried ? read.closeout : null;
  if (!closeout) throw new Unread(`try ${j.tried} of ${j.step} has no closeout to read the pull request's title and description from`);
  const field = (name: string) => {
    const said = closeout.output?.[name];
    return typeof said === 'string' ? evened(said) : '';
  };
  return { title: field('title'), description: field('description') } satisfies Told;
}

/** Why the step's session has to answer before a push: a workspace off the step's branch, or a closeout that says too little. */
function sessionSaid(j: Judged, own: boolean, told: Told) {
  if (!own)
    return (
      `the workspace is not on \`${j.branch}\`, the run's own branch, which is the only one pushed: \`git switch ${j.branch}\`, with the ` +
      'work committed on it'
    );
  const lacks = (['title', 'description'] as const).filter((name) => !told[name]);
  return lacks.length ? `the closeout gives no ${lacks.join(' and no ')} for the pull request: sign off again with both` : '';
}

/** What a hook reads before it does anything. A person's refusal of the machine is read alone, since nothing else can be read then. */
async function surveyed(j: Judged, rules: string) {
  const world: World = {
    read: UNREAD,
    person: undefined,
    session: '',
    waiting: '',
    onto: '',
    head: '',
    told: { title: '', description: '' },
    plan: { want: new Set(), givable: new Set() },
    pr: undefined,
  };
  const cut = await unreachable(j);
  if (cut !== undefined) return moved(world, { reachable: false }, { person: cut });
  const { plan, refused } = await planned(j, rules);
  const onto = await base('the pull request', async (...args) => await gh(j.cwd, ...args));
  const { opened, refused: notOne, pr } = openedOf(j, await pullsOf(j), onto);
  const told = await toldBy(j);
  const on = await run('git', ['symbolic-ref', '--short', 'HEAD'], j.cwd);
  const own = on.status === 0 && on.out.trim() === j.branch && j.branch.startsWith(`wf/${j.id}/`) && j.branch !== onto;
  const at = await run('git', ['rev-parse', 'HEAD'], j.cwd);
  if (at.status !== 0) throw new Unread(`cannot tell the commit of ${j.cwd}: ${at.err}`);
  const head = at.out.trim();
  return moved(
    world,
    {
      labelled: refused === undefined,
      own,
      told: told.title !== '' && told.description !== '',
      opened,
      matches: pr !== undefined && matching(pr, told, plan),
      shown: pr?.headRefOid === head,
    },
    { person: refused ?? notOne, session: sessionSaid(j, own, told), onto, head, told, plan, pr },
  );
}

/** `w` with the pull requests of the branch read again; `matches` where the caller already knows it, what is read otherwise. */
async function reread(j: Judged, w: World, matches?: boolean) {
  const { opened, refused, pr } = openedOf(j, await pullsOf(j), w.onto);
  const same = matches ?? (pr !== undefined && matching(pr, w.told, w.plan));
  return moved(w, { opened, matches: same, shown: pr?.headRefOid === w.head }, { person: refused, pr });
}

/** The step's commit pushed, and what the remote said of the ref: a `[rejected]` is its answer, any other failure is none. */
async function pushing(j: Judged, w: World) {
  const ran = await pushTo(j.cwd, w.head, j.branch);
  if (ran.status === 0) return moved(w, { push: 'made' });
  const said = `\`git push origin ${short(w.head)}:refs/heads/${j.branch}\``;
  if (/\[(?:remote )?rejected\]/.test(ran.err))
    return moved(
      w,
      { push: 'rejected' },
      {
        session:
          `${said} was rejected, and a push is never forced: ${ran.err}\n` +
          '  Merge what is on the remote into the branch and sign off again: `git fetch origin <branch> && git merge FETCH_HEAD`, or ' +
          '`git merge main-worktree/HEAD` where the base moved.',
      },
    );
  return moved(w, { push: 'failed' }, { waiting: `${said} failed, and is made again: ${ran.err}` });
}

/** How `gh` says GitHub does not take what a write gives: REST's 422, or GraphQL's error on the create itself. */
const TOLD_REFUSED = /HTTP 422|^pull request create failed: GraphQL: .*\(createPullRequest\)/m;

/** What GitHub answers a create the same way and is not of what it gives: a right the sign-in lacks, a throttle, a fault of its own. */
const NOT_OF_THE_TOLD = /not accessible|permission|too quickly|something went wrong/i;

/**
 * `w` once GitHub failed the write `what`: refused where it says what the closeout gives is not one it takes, else a failure.
 * One that exists already is a failure: the next read finds it.
 */
function unwritten(w: World, what: string, ran: Ran) {
  const said = `${what} failed: ${ran.err}`;
  if (!TOLD_REFUSED.test(ran.err) || NOT_OF_THE_TOLD.test(ran.err) || /already exists/i.test(ran.err + ran.out))
    return moved(w, { asked: 'failed' }, { waiting: `${said}. It is asked again` });
  return moved(
    w,
    { asked: 'refused' },
    {
      session: `${said}\n${ran.out.trim()}\n  Change what it names, the closeout's title or description or the branch, and sign off again.`,
    },
  );
}

/** `gh api -X <method> repos/{owner}/{repo}/<path>` with `fields` given as they are, each a raw field. */
const written = async (j: Judged, method: string, path: string, fields: readonly (readonly [string, string])[]) =>
  await run(
    'gh',
    ['api', '-X', method, `repos/{owner}/{repo}/${path}`, ...fields.flatMap(([name, value]) => ['-f', `${name}=${value}`])],
    j.cwd,
  );

/** `label` as one value of `gh`'s `--label`, which reads a line of CSV. */
const labelValue = (label: string) => (/[",]/.test(label) ? `"${label.replaceAll('"', '""')}"` : label);

/**
 * The pull request opened as told and labelled as planned, in one command, then read again: labels `gh` gave are not asked twice. One
 * GitHub does not list yet is waited for, never opened a second time; one opened whose labels failed is labelled when it is asked again.
 */
async function opening(j: Judged, w: World) {
  const labels = [...w.plan.want].flatMap((label) => ['--label', labelValue(label)]);
  const told = ['--title', w.told.title, '--body', w.told.description];
  const ran = await run('gh', ['pr', 'create', '--head', j.branch, '--base', w.onto, ...told, ...labels], j.cwd);
  if (ran.status !== 0) return unwritten(w, 'opening the pull request', ran);
  const now = await reread(j, w, true);
  return now.read.opened === 'none'
    ? moved(now, { asked: 'failed' }, { waiting: `the pull request of \`${j.branch}\` is opened, and GitHub does not list it yet` })
    : now;
}

/** The labels of `pr` moved to the plan's, through REST: the call GitHub failed, or undefined where each was made. */
async function relabelled(j: Judged, pr: Pr, plan: Plan) {
  const { adding, removing } = labelMoves(pr, plan);
  const labels = `issues/${pr.number}/labels`;
  const add = adding.map((label) => ['labels[]', label] as const);
  const added = add.length ? await written(j, 'POST', labels, add) : undefined;
  if (added && added.status !== 0) return added;
  for (const label of removing) {
    const ran = await written(j, 'DELETE', `${labels}/${encodeURIComponent(label)}`, []);
    if (ran.status !== 0) return ran;
  }
  return undefined;
}

/**
 * What of the open pull request is not as told or not labelled as planned, written, then read again: a write GitHub took is not asked
 * twice.
 */
async function updating(j: Judged, w: World) {
  const pr = w.pr;
  if (!pr) return await reread(j, w);
  if (!saysAs(pr, w.told)) {
    const ran = await written(j, 'PATCH', `pulls/${pr.number}`, [
      ['title', w.told.title],
      ['body', w.told.description],
    ]);
    if (ran.status !== 0) return unwritten(w, `updating #${pr.number}`, ran);
  }
  const failed = await relabelled(j, pr, w.plan);
  if (failed) return moved(w, { asked: 'failed' }, { waiting: `labelling #${pr.number} failed: ${failed.err}. It is asked again` });
  return await reread(j, w, true);
}

/** `w` once GitHub shows the pull request at the commit pushed, read again until it does or the bound is out. */
async function awaited(j: Judged, w: World) {
  const until = Date.now() + seconds('WF_PR_HEAD_SECONDS', HEAD_SECONDS) * 1000;
  let now: World = w;
  while (now.read.opened === 'open' && !now.read.shown && Date.now() < until) {
    await sleep(seconds('WF_PR_HEAD_POLL_SECONDS', HEAD_POLL_SECONDS) * 1000);
    now = await reread(j, now, now.read.matches);
  }
  return moved(
    now,
    {},
    {
      waiting: `#${now.pr?.number ?? 0} is at ${short(now.pr?.headRefOid ?? '')}, and ${short(now.head)} is pushed: waiting for GitHub to show it`,
    },
  );
}

/** Whether all that is left is for GitHub to show the pull request at the commit. */
const unshown = ({ read }: World) => read.push === 'made' && read.asked === 'none' && read.opened === 'open' && read.matches && !read.shown;

/** The acts done one after the other, the world read again after each, until `pushedWrite` answers one that ends the pass. */
async function settled(j: Judged, rules: string) {
  let w: World = await surveyed(j, rules);
  for (;;) {
    const act = pushedWrite(w.read);
    if (act === 'push') w = await pushing(j, w);
    else if (act === 'open') w = await opening(j, w);
    else if (act === 'update') w = await updating(j, w);
    else if (act === 'wait' && unshown(w) && !w.waiting) w = await awaited(j, w);
    else return { act, w };
  }
}

/** The one open pull request of the step's branch, as what the condition is about; nothing where none is open, or several are. */
const about = ({ read, pr }: World) =>
  pr === undefined || read.opened === 'several' ? {} : { subject: `#${pr.number}`, ...(pr.url ? { link: pr.url } : {}) };

/**
 * What to write for the condition `pushed` of the step's try, everything due before it done; undefined where nothing is.
 * @param j The step judged, checking a try whose `pushed` is not decided.
 * @param rules The factory's label rules (`pullRequestLabels`), as the setting gives them.
 */
async function judgePushed(j: Judged, rules: string) {
  try {
    const { act, w } = await settled(j, rules);
    if (act === 'pass')
      return {
        status: 'True' as const,
        reason: 'Pushed' as const,
        ...about(w),
        message: `#${w.pr?.number ?? 0} is at ${short(w.head)}, the commit this check judges: ${w.pr?.url ?? ''}`,
      };
    if (act === 'person')
      return (
        w.person && {
          status: 'False' as const,
          reason: 'Blocked' as const,
          ...about(w),
          message: `${w.person.why}.`,
          unblock: 'person' as const,
          remedies: w.person.remedies,
        }
      );
    if (act === 'retry')
      return { status: 'False' as const, reason: 'Refused' as const, ...about(w), message: w.session, unblock: 'retry' as const };
    const reason = w.read.push === 'failed' ? ('Pushing' as const) : ('Waiting' as const);
    return act === 'wait' ? { status: 'Unknown' as const, reason, ...about(w), message: w.waiting } : undefined;
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    return { status: 'Unknown' as const, reason: 'Unread' as const, message: saidWhole(err) };
  }
}

/**
 * Answers `pushed`.
 * @param call What the hook was handed.
 * @param given What the factory names.
 */
export const pushedOf = (call: Handed, given: Given) =>
  answered('pushed', call, folderOfStep(call.step.name), async ({ served, step, tried }) => {
    const { name: id, labels = {} } = served.metadata;
    const branch = call.step.branch ?? branchOf(served);
    if (branch === undefined) throw new Unread('no result branch to push');
    return (await judgePushed({ id, labels, step, tried, branch, cwd: here().cwd }, given.labels)) satisfies Written<'pushed'> | undefined;
  });
