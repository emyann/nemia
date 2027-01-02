/**
 * A run's result branches: the steps whose branch is its result (`resultSteps`), the
 * branch tips a pass records (`tipBranches`, `tipsSeen`), and the decider screen's reading of what a branch touched, told by where it is
 * (`radius`, `countsLine`).
 *
 * Data in, lines out. `changes.store.ts` asks the place's `report` what each branch changed, and nothing here reads
 * a disk or spawns a thing.
 *
 * A glob is a path from the
 * repository root: `*` and `?` stay within a directory, `**` crosses any number of them — a leading
 * `**` and its slash cross none as well, so the root's `package.json` is in the list — and a trailing
 * `/` takes everything below.
 */
import { isJoin } from '../joined/index.ts';
import { conditionOf, producerOf, type StepSpec } from '../step/step.ts';
import { consumedOf, terminalSteps, upstreamOf } from '../workflow/index.ts';
import { homeOf, ranShape } from '../workspace/index.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import type { Assessment } from '../tick/assess.ts';
import type { BranchStood } from '../place/place.ts';
import type { BranchesAsked } from '../../contracts/branches-asked.contract.ts';

/**
 * The steps whose branch is the run's result: the steps nothing waits on (`terminalSteps`) Pure.
 *
 * @param steps The run's steps.
 * @param run The run, read for the workflow nodes that routed it on; absent, none did.
 */
export function resultSteps(steps: readonly StepSpec[], run?: Run) {
  const routed = run ? routedResult(steps, run) : [];
  if (routed.length) return routed;
  const ends = terminalSteps(steps);
  return [...new Set(ends)];
}

/** The steps whose work `branch` holds as `step` ends: `step` and those before it that worked on it, but a wait, which writes nothing. */
function workOn(run: Run, steps: readonly StepSpec[], step: StepSpec, branch: string) {
  const before = upstreamOf(steps, step.name);
  const there = steps.filter((s) => s === step || before.has(s.name));
  return there.filter((s) => s.kind !== 'wait' && run.steps[s.name]?.branch === branch);
}

/**
 * The steps whose work is in the branch of `step`: those that worked on it, and those the branches it was cut from or merged held by then,
 * back to the first cut. A step that works on one of those branches beside the cut is not among them. None where `step` has no branch.
 */
function heldBy(run: Run, steps: readonly StepSpec[], step: StepSpec) {
  const held = new Set<StepSpec>();
  const cut = new Set([step]);
  for (const at of cut) {
    const own = run.steps[at.name]?.branch;
    if (!own) continue;
    const from = at.kind === 'step' ? ranShape(run, steps, at).step.after : [homeOf(run, steps, at)?.step];
    const parents = steps.filter((s) => from.includes(s.name));
    const branches = new Set([own, ...parents.flatMap((s) => run.steps[s.name]?.branch ?? [])]);
    for (const s of [...branches].flatMap((branch) => workOn(run, steps, at, branch))) held.add(s);
    for (const s of parents) cut.add(s);
  }
  return held;
}

/**
 * The branches of a run's result, each once, in the order of its steps: each result step's own (`resultSteps`), or, for one that runs no
 * session and has none on the record (a condition after a session, a card, a workflow node, a wait with no workspace before it), those
 * its work came from: the branches of the nearest steps before it that have one. So a run that ends on a node past its work still names
 * that work, and is read merged once it is on the base. A session step with no branch yet names none.
 *
 * A command or a wait records the branch it stood on, which is one parent's: a command's result names besides the work of its other
 * parents, which that branch does not hold, and so does that of a step after it, until a session merges it, itself or through a
 * branch that holds it (`heldBy`). Pure.
 * @param run The run.
 * @param steps Its steps.
 */
export function resultBranchesOf(run: Run, steps: readonly StepSpec[]) {
  type Work = { readonly branch: string; readonly by: StepSpec };
  type Named = { readonly own: string | undefined; readonly work: readonly Work[]; readonly besides: readonly Work[] };
  const named = new Map<StepSpec, Named>();
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it calls itself, whose type inference cannot give
  const namedBy = (step: StepSpec): Named => {
    const known = named.get(step);
    if (known) return known;
    const own = run.steps[step.name]?.branch;
    const session = step.kind === 'step';
    const before = steps.filter((s) => step.after.includes(s.name)).map(namedBy);
    const held = new Set([own, ...(session ? before.map((s) => s.own) : [])]);
    const handed = before.flatMap((s) => (step.run === undefined ? s.besides : s.work));
    const left = [...new Set(handed)].filter(({ branch }) => !held.has(branch));
    const deeper = left.length ? heldBy(run, steps, step) : new Set<StepSpec>();
    const besides = left.filter(({ branch, by }) => {
      const work = workOn(run, steps, by, branch);
      return !work.length || work.some((s) => !deeper.has(s));
    });
    const through = session ? [] : [...new Set(before.flatMap((s) => s.work))];
    const answer = { own, besides, work: own ? [{ branch: own, by: step }, ...besides] : through };
    named.set(step, answer);
    return answer;
  };
  return [...new Set(resultSteps(steps).flatMap((step) => namedBy(step).work.map((work) => work.branch)))];
}

/** Whether a step signs off: a session's, or a condition a session answered. A command, and a node that files no task, says nothing. */
const signsOff = (run: Run, s: StepSpec) =>
  s.kind === 'step' || (Boolean(run.steps[s.name]?.taskId) && s.kind !== 'command' && s.run === undefined);

/**
 * The steps whose closeouts say what a run concluded: each step of its result (`resultSteps`), or, for one that signs nothing off (a wait,
 * a join, a card, a command), the nearest steps before it that do. A step never filed is named only where none of them was: beside one
 * that signed off it is on a route the run did not take. Pure.
 * @param run The run.
 * @param steps Its steps.
 */
export function accountSteps(run: Run, steps: readonly StepSpec[]) {
  const found = new Set<StepSpec>();
  const seen = new Set<StepSpec>();
  const left = resultSteps(steps, run);
  for (let step = left.shift(); step; step = left.shift()) {
    if (seen.has(step)) continue;
    seen.add(step);
    const { after } = step;
    if (signsOff(run, step)) found.add(step);
    else left.unshift(...steps.filter((s) => after.includes(s.name)));
  }
  const filed = [...found].filter((s) => run.steps[s.name]?.taskId);
  return filed.length ? filed : [...found];
}

/** Whether a join waits for the runs `split` starts, so the run goes on after them. */
const joinedAfter = (steps: readonly StepSpec[], split: StepSpec) => steps.some((s) => isJoin(s) && s.after.includes(split.name));

/**
 * The result of a run that routed on to another workflow: for each workflow node that started its run or filed its card
 * (`StepRecord.sent`), what its condition read — the producers of what it consumes, or the steps it waits on where it consumes
 * none. What the routed run is
 * handed. Empty for any other run, and for one whose split a join follows: that run goes on, and its last steps are its result.
 * @param steps The run's steps.
 * @param run The run, whose step records say which workflow node filed its card.
 */
function routedResult(steps: readonly StepSpec[], run: Run) {
  const read = steps.flatMap((s) => {
    const routedOn = (s.kind === 'workflow' || s.kind === 'card') && run.steps[s.name]?.sent && !joinedAfter(steps, s);
    const condition = routedOn ? conditionOf(s, steps) : undefined;
    const read = condition ? consumedOf(condition).flatMap((thing) => producerOf(steps, thing)?.name ?? []) : [];
    const names = condition ? (read.length ? read : condition.after) : [];
    return steps.filter((x) => names.includes(x.name));
  });
  return [...new Set(read)];
}

/**
 * The branches whose tips this pass records (`tipsSeen`): a stopped run's result branches — succeeded, failed or waiting on a person, so
 * neither running nor cancelled — when it cut worktrees and did not work on its base branch itself. What `nemia decide` offers to land.
 * None for any other run, so git is not asked about it.
 * @param run The run.
 * @param steps Its steps.
 * @param status Its status, as `assess` judged it.
 */
export function tipBranches(run: Run, steps: readonly StepSpec[], status: Assessment['status']) {
  if (!run.isolate || status === 'running' || status === 'cancelled') return [];
  const branches = resultBranchesOf(run, steps);
  return branches.includes(run.branch) ? [] : branches;
}

/**
 * The run's `tips` once this pass has seen its branches — `seen` is each branch git has, and the commit it is at — or undefined when
 * nothing changed, so an unchanged run is not written. Pure. A branch git no longer has keeps the tip last seen: that is what it is for.
 * @param run The run, whose `tips` are its last seen.
 * @param branches Its result branches.
 * @param seen Each branch git has, and the commit it is at.
 */
export function tipsSeen(run: Run, branches: readonly string[], seen: Readonly<Record<string, string>>) {
  const tips: Record<string, string> = { ...run.tips };
  let changed = false;
  for (const branch of branches) {
    const at = seen[branch];
    if (at && at !== tips[branch]) {
      tips[branch] = at;
      changed = true;
    }
  }
  return changed ? tips : undefined;
}

/**
 * Whether a branch has merged into its base, read off where the place's `standing` says it stands: yes when it is on
 * its base — `true` with work past its run's base, `'unchanged'` with none or where git could not tell — and false otherwise, or where
 * nothing was read. Pure.
 * @param stood Where the place says the branch stands; undefined where nothing was read.
 */
export const mergedOver = (stood: BranchStood | undefined) =>
  stood?.onBase !== 'yes' ? false : stood.pastBase === true ? true : 'unchanged';

/**
 * One file a branch changed, as the place's `report` counts it (`ChangedFile`). A rename keeps where it came `from`.
 * A binary file has no line counts: `null`, never 0, because nothing was counted.
 */
export type Change = { path: string; from?: string; added: number | null; removed: number | null };

/** A part of the repository a change touched: a workspace package, a top-level directory, or the root. */
export type Group = { name: string; files: number; added: number; removed: number; binary: number };

export type Radius = {
  changes: Change[];
  groups: Group[];
};

/**
 * The sentence for a branch whose changes could not be read, with what the place said: never read as a branch that changed nothing.
 * @param said What the place said instead of the changes.
 */
export const notKnown = (said: string) => `what this run changed is not known: ${said}`;

/**
 * A `workspaces` glob as the radius matches it: a leading `./` and a trailing `/` dropped, so `./packages/*` is `packages/*`, with or
 * without a slash after it. npm reads them the same, and a regexp built from `./packages/*` as written matches no path git prints.
 * @param written The glob as the `package.json` writes it.
 */
const workspaceGlob = (written: string) => written.replace(/^(?:\.\/+)+/, '').replace(/\/+$/, '');

/** The group of a file in no directory. */
export const ROOT_GROUP = '(root)';

/**
 * A glob as a regexp of a whole path: `*` and `?` within one folder, `**` across folders, and a trailing `/` every path under it.
 * @param glob The glob.
 */
function globRegExp(glob: string) {
  const g = glob.endsWith('/') ? `${glob}**` : glob;
  let re = '';
  for (let i = 0; i < g.length; i++) {
    if (g.startsWith('**/', i)) {
      re += '(?:.*/)?';
      i += 2;
    } else if (g.startsWith('**', i)) {
      re += '.*';
      i += 1;
    } else if (g.charAt(i) === '*') re += '[^/]*';
    else if (g.charAt(i) === '?') re += '[^/]';
    else re += g.charAt(i).replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

/**
 * Whether any of `globs` names `file` (`globRegExp`).
 * @param file The file's path from the repository's root.
 * @param globs The globs.
 */
export const matches = (file: string, globs: readonly string[]) => globs.some((g) => globRegExp(g).test(file));

/** Both ends of a rename: moving a test out of `test/` changes the check as much as editing it. */
const pathsOf = (c: Change) => (c.from ? [c.from, c.path] : [c.path]);

/**
 * The workspace package a file is in: the outermost directory on its way that a `workspaces` glob names (`packages/agent-orchestrator`),
 * or undefined when none does. Outermost, so a glob with `**`, which names every directory below `packages/`, puts a file in one package.
 * @param file The file's path from the repository's root.
 * @param workspaces The repository's `workspaces` globs, as written.
 */
function packageOf(file: string, workspaces: readonly string[]) {
  const dirs = file.split('/').slice(0, -1);
  const packages = workspaces.map((w) => globRegExp(workspaceGlob(w)));
  for (let n = 1; n <= dirs.length; n++) {
    const dir = dirs.slice(0, n).join('/');
    if (packages.some((p) => p.test(dir))) return dir;
  }
  return undefined;
}

/**
 * The group a file counts in: the workspace package it is in (`packageOf`), else its top-level directory, else the root.
 * @param file The file's path from the repository's root.
 * @param workspaces The repository's `workspaces` globs, as written; none where absent.
 */
export function groupOf(file: string, workspaces: readonly string[] = []) {
  const [top] = file.split('/').slice(0, -1);
  if (top === undefined) return ROOT_GROUP;
  return packageOf(file, workspaces) ?? top;
}

/**
 * What a branch touched, grouped by blast radius, from the files the place's `report` says it changed. A file counts in every group it
 * touched — a move from one package to another is a change to both — and a binary file counts as a file, with no lines.
 * @param files The files the branch changed, each with its lines added and removed.
 * @param workspaces The repository's `workspaces` globs, as written; none where absent.
 */
export function radius(files: readonly Change[], workspaces: readonly string[] = []) {
  const changes = [...files];
  const groups = new Map<string, Group>();
  for (const c of changes) {
    for (const name of new Set(pathsOf(c).map((p) => groupOf(p, workspaces)))) {
      const g = groups.get(name) ?? { name, files: 0, added: 0, removed: 0, binary: 0 };
      g.files++;
      if (c.added === null || c.removed === null) g.binary++;
      else {
        g.added += c.added;
        g.removed += c.removed;
      }
      groups.set(name, g);
    }
  }
  return {
    changes,
    groups: [...groups.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
  };
}

/**
 * The branches whose diff the screen reads: the run's result branches, or — when no terminal step has
 * one yet, as when the first step's check refused it — every branch a step worked on, since that is
 * where the work a person has to judge is.
 *
 * `base` is the run's own base branch, given only for a run that cut worktrees (`isolate`): it is dropped from that fallback, because
 * such a run's work is never on it. A step that recorded the base branch worked in the repository's own checkout,
 * where the run commits nothing — so the diff between the run's frozen base and that branch is not the run's work but the base moving
 * under it, which every other run's merge adds to, and read as the work it would show a person everything merged since the run
 * started. `tipBranches` refuses the same branch for the same reason.
 *
 * A run that worked on its base branch itself (`isolate` false) gives none: there that branch is exactly where its work is.
 * @param result The run's result branches.
 * @param worked The branch each step worked on, undefined for a step that has none.
 * @param base The run's base branch, for a run that cut worktrees; absent otherwise.
 */
export const branchesToRead = (result: readonly string[], worked: ReadonlyArray<string | undefined>, base?: string) =>
  result.length ? [...result] : [...new Set(worked.filter((b): b is string => Boolean(b) && b !== base))];

/**
 * The paths whose whole diff the screen asks for: each change a glob names at either end, by its path; the place diffs a rename as one.
 * @param changes The files a branch changed.
 * @param globs The globs of the files asked for in full.
 */
export const sensitivePaths = (changes: readonly Change[], globs: readonly string[]) =>
  changes.filter((c) => pathsOf(c).some((p) => matches(p, globs))).map((c) => c.path);

/**
 * How much a branch changed: its files, the lines added and removed over those that have counts, and how many files are binary.
 * @param r What the branch touched, grouped.
 */
export const countsOf = (r: Pick<Radius, 'changes'>) => ({
  files: r.changes.length,
  added: r.changes.reduce((total, c) => total + (c.added ?? 0), 0),
  removed: r.changes.reduce((total, c) => total + (c.removed ?? 0), 0),
  binary: r.changes.filter((c) => c.added === null || c.removed === null).length,
});

/**
 * How much a branch changed, in one line: `3 files: +14 −1`, and `, 1 binary` where a file has no line counts; null for a branch that
 * changed no file, which the screen beside it leaves unsaid.
 * @param r What the branch touched, grouped.
 */
export function countsLine(r: Radius) {
  const { files, added, removed, binary } = countsOf(r);
  if (!files) return null;
  const counted = files > binary ? ` +${added} −${removed}` : '';
  return `${files} file${files === 1 ? '' : 's'}:${counted}${binary ? `${counted ? ',' : ''} ${binary} binary` : ''}`;
}

/**
 * Which of a run's result branches its reading asks where they stand (`BranchesAsked`, contracts/branches-asked.contract.ts): every one
 * of a run that cut worktrees of its own, nobody called off, and that is no longer running, whatever its status and whether a step of it
 * merges; none of any other. Exactly the runs the tick's pass asks git of (`asksOwn`), so a branch asked is one that pass read.
 * Pure: what the judgement, the tick's `withStandings` and `nemia decide` all read a run's standings off.
 */
export const branchesAsked: BranchesAsked = ({ isolate, cancelled, running, results }) =>
  isolate && !cancelled && !running ? [...new Set(results)] : [];

/**
 * What `branchesAsked` is asked of `run`, off its record and its status (`assess`'s): its result branches, in the order of its steps.
 * @param run The run.
 * @param steps Its steps.
 * @param status Its status, as `assess` judged it.
 */
export const askedOf = (run: Run, steps: readonly StepSpec[], status: Assessment['status']) => ({
  isolate: isRepositoryRun(run) && Boolean(run.isolate),
  cancelled: Boolean(run.cancelledAt) || status === 'cancelled',
  running: status === 'running',
  results: resultBranchesOf(run, steps),
});
