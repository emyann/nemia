/**
 * What a step is told: its brief (`composeBrief`) or, on a remote A2A agent, its remote brief (`remoteBrief`), with what the runs it waited
 * on or was handed as context concluded (`ParentCloseout`). Pure; the sections a brief is made of are `brief-sections.ts`'s.
 */
import { producerOf, stepChecks, type StepSpec } from '../step/step.ts';
import { fenced, isRepositoryRun, placeOf, type RepositoryRun, type Run, type StepStatus } from '../record/record.ts';
import type { FiledFolders } from '../filed/filed.ts';
import { closeoutContract, isLoopTarget, type Closeout } from '../closeout/index.ts';
import { handedSection, type Handed } from './handed.ts';
import { depsLines, givenPlan, inputsGiven, ranShape, workspacePlan, type Provisioned } from '../workspace/index.ts';
import {
  acceptedSection,
  answeredSection,
  approvedSection,
  fromSection,
  gatesAfterSection,
  headingOf,
  loopSection,
  retriedInRound,
  retrySection,
  roundSection,
  saidBeforeSection,
  type RetryBriefing,
  type RoundBriefing,
} from './brief-sections.ts';
import { filedOnSteps, notMadeSection, omittedSection, withoutOf } from './omitted.ts';
import { merged, owesReplies } from '../status/status.ts';
import { isRemoteHarness } from '../harness/harness.ts';
import { mergeReviewSection, mergeSection } from '../merge/merge.ts';
import { checkContract, checkHandedSection, checksContract, type CheckHanded } from '../check/index.ts';
import { artifactsContract } from '../artifacts/artifacts.ts';
import { briefBody, rendersAgent, skillLayers } from '../agents/agents.ts';
import { ownNote } from '../ending/ending.ts';
import { FENCE_KEYS, headedLayers, ownDenies, type ComposedLayer } from '../workflow/index.ts';
import { handedFilesLines, INPUTS_HEADING, inputsLine, mountsLine, namedInText } from '../start/index.ts';
import { costsSection, type WorkflowCosts } from '../costs/index.ts';
import { keptBefore } from '../say/say.ts';
import { sayFilled, type PlaceSay } from '../place/place.ts';
import { judgeSection, type JudgeTargets } from '../route/index.ts';
import type { RetryAsk } from '../retry/index.ts';
import type { ToldVia } from 'objects';

/**
 * What a step's place says to it: the place's commands (`say`), and, for a judge, what each workflow a
 * node after it routes to says it is for, and its body (`targets`, by the workflow's name).
 */
export type BriefPlace = {
  readonly say?: PlaceSay;
  /** What the step's workspace is, in its place's words: written under `## Your workspace`, to a step that starts a session. */
  readonly contract?: string;
  readonly targets?: JudgeTargets;
  /** The step's workspace, absolute, which a session that starts in its factory's home is told to work in (`mountsLine`). */
  readonly workspace?: string;
};

/**
 * What a step's closeout says of `replies` (`closeoutContract`): owed on a round filed, none on a merge filed — told by the round itself,
 * since its brief is composed before the record moves the try behind — else owed past round 1 (`owesReplies`), none for any other try of
 * a loop's target, and nothing for a step that closes no loop.
 */
const repliesOf = (step: StepSpec, run: Run, steps: readonly StepSpec[], round?: RoundBriefing) => {
  if (round) return round.merge ? 'none' : 'owed';
  if (owesReplies(steps, run, step.name)) return 'owed';
  return isLoopTarget(steps, step.name) ? 'none' : false;
};

/** The conflicts a step's merge left, named with how its place says to see them; nothing for a merge that left none. */
const conflictLines = (merge: { readonly conflicts: readonly string[]; readonly say: string } | undefined) =>
  merge?.conflicts.length
    ? [
        '',
        'The merge left conflicts, and they are yours to resolve — that is what a step waiting on several others is for:',
        '',
        ...merge.conflicts.map((file) => `- ${file}`),
        ...(merge.say ? ['', merge.say] : []),
      ]
    : [];

/**
 * What a brief opens with, before anything else of Nemia's: which layer of what the session is told is which, and which wins where two
 * differ. It is the last thing Nemia says before the harness's own words about the folder it works in, and the only thing of ours that
 * lands after them, so it is where the precedence can be said as an instruction the session reads. Written once, read by `composeBrief` and
 * `remoteBrief`, which open every brief with it, and by `toldLayers`, which cuts a brief back on it.
 */
export const PRECEDENCE =
  "Of what you are told, your instructions are layer 1, the custom instructions 2, the files of the folder you work in 3, this factory's rules 4 and this step's policy 5: where two of them say different things, the higher number wins, and what is asked of you below is above them all.";

/**
 * What a step is told of what judges it before it signs off: a step
 * with one check, its line (`checkContract`); a step with several, each by its name (`checksContract`). Nothing for a step with none.
 */
const checksTold = (step: StepSpec) => {
  const plan = stepChecks(step);
  const only = plan.length === 1 ? plan[0] : undefined;
  if (only?.condition === undefined && only) return [checkContract(only.run)];
  return plan.length ? [checksContract(plan)] : [];
};

/**
 * What every brief ends on: the check the step is judged by, as a step's (`checkContract`, `checksContract`), where its
 * files go (`artifactsContract`), and the closeout, last (`closeoutContract`).
 */
const contractsOf = (
  step: StepSpec,
  run: Run,
  steps: readonly StepSpec[],
  at: { artifactsDir?: string; round?: RoundBriefing; inFolder: boolean },
) =>
  [
    ...checksTold(step),
    ...(at.artifactsDir ? [artifactsContract(at.artifactsDir, at.inFolder)] : []),
    closeoutContract(step, repliesOf(step, run, steps, at.round), at.inFolder),
  ].join('\n');

/** What the brief opens with: the precedence (`PRECEDENCE`), then the layers the step is told in its brief (`briefBody`), where it has
 * any. */
const opened = (step: StepSpec) => [PRECEDENCE, briefBody(step)].filter(Boolean).join('\n\n');

/**
 * What was said to the step before it was filed, for its first try (`keptBefore`, `saidBeforeSection`): none for a try or a round past it,
 * which is told what no session read by its own section (`RetryBriefing.unheard`), nor for a filing with a try behind it on the record.
 */
const saidBeforeOf = (step: StepSpec, run: Run, retry?: RetryBriefing, round?: RoundBriefing) =>
  !retry && !round ? saidBeforeSection(keptBefore(run, step.name)) : [];

/**
 * The head of a brief for a step that continues another's session (`resume`), on its first filing: what it is handed (`handed`, what was
 * said before it ran and a person's decisions), and the tree the run installed, never the spec again.
 */
const resumedBrief = (step: StepSpec, handed: readonly string[], tree: readonly string[]) =>
  opened(step) + handed.join('') + (tree.length ? ['', headingOf('Where to look'), '', ...tree].join('\n') : '');

/** What a continued session is told of its tree, which the run provisioned again under it: under its own heading, or nothing. */
const resumedLook = (tree: readonly string[]) => (tree.length ? ['', '', '## Where to look', '', ...tree, ''].join('\n') : '');

/** The files of `run.inputs` its brief names by a markdown image or link (`namedInText`): none for a run given none. */
const inputsNamed = (run: Run) => namedInText(run.brief, run.inputs ?? []);

/** The line a step's brief says of the run's inputs (`inputsLine`), naming the copy in its workspace where one is made (`inputsGiven`). */
function inputsSaid(run: Run, inputsDir: string | undefined, folders: Parameters<typeof inputsLine>[3]) {
  const copied = inputsGiven(run);
  const inFolder = placeOf(run) === 'folder';
  return inputsLine(inputsDir, run.inputs, copied ? { at: copied, inFolder } : null, folders, run.cards, inputsNamed(run));
}

/** What a step's brief says under `INPUTS_HEADING`: the run's own files, then those of each run it is handed; undefined where none. */
function filesSaid(step: Pick<StepSpec, 'harness'>, run: Run, inputsDir: string | undefined, folders: FiledFolders | undefined) {
  const said = [inputsSaid(run, inputsDir, folders), ...handedFilesLines(!isRemoteHarness(step.harness), folders?.runsFound)].filter(
    (x) => x !== undefined,
  );
  return said.length ? said.join('\n\n') : undefined;
}

/**
 * What a step is told. THE decision about what one step knows of another.
 *
 * It gets: its own prose, the original request, and where to look. It does NOT get the previous
 * step's transcript, reasoning or self-assessment.
 *
 * The reason is the one a pull request already demonstrates: a PR description is not the author's
 * transcript, it is an artifact the author deliberately produced, and the reviewer judges the diff
 * rather than the author's account of it. Passing the implementer's reasoning to the reviewer
 * would anchor it on the same context that produced the work — the failure we already avoid when
 * deciding whether to resume a failed session — and would offer unverifiable claims alongside
 * verifiable evidence.
 *
 * So: intent and artifacts travel, process does not. If a step wants to say something to the next
 * one, it declares it — an `output:` the next node consumes, handed on under
 * `## From <step>` — or writes a file, deliberately, like a person would. A declared output is the
 * producer's deliberate product, like the file; its summary is its account, and stays with the person.
 *
 * One level up, a run that waited on runs is handed what they concluded, summaries included, on its roots
 * (`## From run <id>`): by then a person has read those summaries and merged the work — see `fromRunSection`. A run handed others as
 * context (`--from`) is handed theirs the same way, after, each labelled merged or not merged, not judged — see `contextSection`.
 *
 * A step's first try is handed what was said to it before it was filed (`## Said before you started`), beside what was asked for, and
 * a later try what no session of the step has read — see `saidBeforeSection`.
 *
 * And a step after a gate is handed the approval that let it be filed, and the words given with it (`## Approved`): a person's decision
 * on the record, which the step after the gate and every step after that one read — see `approvedSection`. So is a step after one a
 * person sent back with an answer (`## Answered`), which every step after the answered one reads — see `answeredSection`.
 *
 * A step after a loop a person ended as it stands is handed the same way what they said and what the loop still had open (`## Accepted`):
 * it was filed because a person decided the findings are not this run's work, and it is the only step that can tell anyone — see
 * `acceptedSection`.
 *
 * A step filed after a step with a `check:` is handed what that check said (`## What <step>'s check said`): its exit, the last lines of
 * each stream, and every line of its stdout that starts `wf <name>:`, whole. That is evidence, not process: the run executed the command,
 * so what it printed is a fact about the work, as the diff is — a reviewer reads the lines a check marked in its brief rather than being
 * sent to a log its fence does not reach. See `checkHandedSection`.
 *
 * Every brief ends on what finishing means: the command the step is judged by, when it has one, where its files go, and then the
 * closeout, last, because it says to give it last. A loop's target past its first round answers the findings it was handed. A folder
 * run's steps are told of folders and never of git (`placeOf`). A try or a round that continues the last session is told only what
 * became of it and the contracts; a step that continues another (`resume`) is told what it reads and a tree the run installed, never the
 * spec again. How the run provisioned the tree is said only when it did more than copy it (`depsLines`). What was asked for carries the
 * folders the run mounts (`mountsLine`), only when there are any; the files given with it stand after it under a heading of their own
 * (`INPUTS_HEADING`, `inputsLine`), likewise, as part of what was asked and outside the request's own sections.
 *
 * A fan-in works on a branch with every step it waits on merged in, unless it works in a folder, where
 * nothing is merged. A folder step is told which earlier steps worked in its own folder, read off the folders the record names, not the
 * plan, and the folders it was given (`givenPlan`), inside the fence — never those of steps it does not wait on; it is told to judge
 * only what it can open.
 *
 * A judge (`route: judge`) is told its routes, each with what it reaches or that it ends the run, and the `route` it owes (`judgeSection`).
 *
 * @param step The step told.
 * @param run The run.
 * @param steps The run's steps.
 * @param closeoutOf How each step signed off. Read only for the producers of what this one consumes.
 * @param artifactsDir The directory the run made for this step's files (`artifactsDir` in store-files/paths.store.ts).
 * @param deps What the run made of this worktree's `node_modules` when it cut it (`provisionDeps` in worktree.store.ts), or before this
 *   try or round (`treeFor`): said to a session continued too, since its tree changed under it.
 * @param retry For a step tried again: the try, and what became of the one before it (`retrySection`).
 * @param round For a loop's target filed as its next round: the round, and what the looping step asked (`roundSection`).
 * @param parents For a step right after a join, on every try, its parts and what each concluded; for a root of a run that waited on runs
 * (`--after`), filed on the pass that saw them succeed, or was handed runs as context
 *   (`--from`): what each concluded (`handedSection`), the runs waited on first, gathered by file.verb.ts. Given to no other step: a run
 *   with neither, and every step after a root, is composed without it.
 * @param inputsDir The directory the run copied `nemia start --input` files into (`inputsDir` in paths.store.ts): named, with
 *   `run.inputs`, under their own heading after what was asked for, as mounted where `folders` holds it (`inputsLine`).
 * @param checked For a step filed after checked steps: what each of their checks said on the try or round it follows
 *   (`checkHandedSection`), read by file.verb.ts. Absent, and nothing is said of a check: the board's preview composes without it.
 * @param folders The folders the step is filed with beyond its factory's, each read-only (`filedFolders` in filed.ts): the artifacts
 *   folders of the steps before it and the store's its `reads:` names, named under what was asked for (`mountsLine`), and the run's
 *   inputs folder, named so on the inputs line (`inputsLine`). Absent, and nothing is said of them.
 * @param costs For a step whose `reads:` names `costs`: what recent finished runs of its workflow in its factory cost (`costsRead`), read
 *   by file.verb.ts and said among what the step is handed (`costsSection`). Absent, and nothing is said of costs.
 * @param place What the run's place says (`BriefPlace`): its workspace contract, written under `## Your workspace` to a step that
 *   starts a session (not to one that resumes another's), and the commands a step reads its work and merges its base with.
 * @param merge For a step that waits on several, as its place merged them (`make`): the paths the merge left conflicted, and the place's
 *   sentence of how to see them (`say.conflicts`). Conflicts are named under what is in the workspace; none, and nothing is said of them.
 * @param answers Every answer a person gave with `nemia retry --message` on the run, waiting or consumed (`asks.answers`): those to the
 *   steps this one comes after are handed on under `## Answered` (`answeredSection`). Absent, and nothing is said of them.
 * @param endedAs The word a step this one was filed without stopped on, by its name (`omittedSection`). Absent, the brief names it alone.
 */
export function composeBrief(
  step: StepSpec,
  run: Run,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | undefined = () => undefined,
  artifactsDir?: string,
  deps?: Provisioned,
  retry?: RetryBriefing,
  round?: RoundBriefing,
  parents?: readonly Handed[],
  inputsDir?: string,
  checked?: readonly CheckHanded[],
  folders?: FiledFolders,
  costs?: WorkflowCosts,
  place: BriefPlace = {},
  merge?: { readonly conflicts: readonly string[]; readonly say: string },
  answers: readonly RetryAsk[] = [],
  endedAs?: (step: string) => StepStatus | undefined,
) {
  const inFolder = placeOf(run) === 'folder';
  const contracts = contractsOf(step, run, steps, { artifactsDir, round, inFolder });
  const again = againSection(step, run, steps, closeoutOf, inFolder, place.say, retry, round);
  const tree = depsLines(deps);
  if (retry?.resumed || round?.resumed) return again.slice(1) + resumedLook(tree) + contracts;
  const given =
    omittedSection(step, run, closeoutOf, endedAs) +
    givenSections(step, run, steps, closeoutOf, checked, place.say) +
    again +
    judgeSection(step, steps, place.targets);
  const handed = handedOf(step, run, steps, closeoutOf, parents, costs, answers);
  const saidBefore = saidBeforeOf(step, run, retry, round);

  if (step.resume && !retry && !round) return resumedBrief(step, [saidBefore.join('\n'), ...handed.decided], tree) + given + contracts;

  const before = filedOnSteps(run, step);
  const earlier = before.length ? before : steps.filter((s) => s.name !== step.name && run.steps[s.name]?.taskId).map((s) => s.name);

  const files = filesSaid(step, run, inputsDir, folders);
  const workspace = place.contract === undefined ? [] : ['', headingOf('Your workspace'), '', place.contract];
  const request = [run.brief, ...mountsLine(step, run, folders, place.workspace), ...(files ? ['', INPUTS_HEADING, '', files] : [])];
  const opening = [opened(step), ''];
  const parts = [
    ...opening,
    headingOf('What was asked for'),
    '',
    ...request,
    ...saidBefore,
    ...handed.parents,
    ...handed.decided,
    ...workspace,
  ];

  if (before.length > 1 && !inFolder) {
    return [
      ...parts,
      '',
      headingOf('What is in this workspace'),
      '',
      `The work of ${before.join(' and ')} has been merged into this branch.`,
      ...conflictLines(merge),
      ...(tree.length ? ['', ...tree] : []),
      ...(given ? [given] : []),
      contracts,
    ].join('\n');
  }

  const look = lookLines(step, run, steps, earlier, place.say);
  if (look.length || tree.length)
    parts.push('', headingOf('Where to look'), '', ...look, ...(look.length && tree.length ? [''] : []), ...tree);

  parts.push(...(given ? [given] : []), contracts);
  return parts.join('\n');
}

/**
 * What a step after others is told under `## Where to look`: in a folder run, which folders its work and the others' are in; in a
 * repository run, who worked in the workspace before it and how to read what they changed. Nothing where there is nothing to say.
 */
function lookLines(step: StepSpec, run: Run, steps: readonly StepSpec[], earlier: readonly string[], say: PlaceSay | undefined) {
  const look: string[] = [];
  if (placeOf(run) === 'folder') {
    const shaped = ranShape(run, steps, step);
    const plan = workspacePlan(shaped.steps, shaped.step, shaped.shared);
    const here = run.steps[step.name]?.workspace ?? (plan.kind === 'inherit' ? run.steps[plan.from]?.workspace : undefined);
    const inHere = earlier.filter((name) => here !== undefined && run.steps[name]?.workspace === here);
    const given = givenPlan(run, plan);
    if (inHere.length) look.push(`This folder has already been worked in by: ${inHere.join(', ')}. Their work is on disk here.`);
    if (given.from.length) {
      const where = given.from.map((g) => `- ${g.step}: \`${g.dir}\``);
      look.push(
        '',
        `${inHere.length ? 'Other steps' : 'The steps before you'} worked in folders of their own, which this one is not. What each left has been copied into this folder:`,
        '',
        ...where,
        '',
        'Read what you need there. Each is a copy, taken as this step was filed, so nothing you do to it reaches them: what you make goes in this folder, outside `given`.',
      );
    }
    if (inHere.length || given.from.length) {
      look.push('', 'Judge what is there. You have not been given their reasoning, on purpose — read the work,', 'not an account of it.');
    }
  } else if (earlier.length && isRepositoryRun(run)) {
    look.push(
      `This workspace has already been worked in by: ${earlier.join(', ')}.`,
      ...laterLook(run, say),
      '',
      'Judge what is there. You have not been given their reasoning, on purpose — read the change,',
      'not an account of it.',
    );
  }
  while (look[0] === '') look.shift();
  return look;
}

/** How a step after others reads what they changed against the run's base: the place's own commands (`say.look`), where it has any. */
function laterLook(run: RepositoryRun, say: PlaceSay | undefined) {
  const lead = `Their work is on disk, and against \`${run.baseRef}\` you can see exactly what changed`;
  if (!say) return [`${lead}.`];
  return [`${lead}:`, '', '```', ...say.look.map((line) => sayFilled(line, { baseRef: run.baseRef })), '```'];
}

/**
 * What a step is handed under what was asked for: what each run it waited on or was handed concluded (`parents`), then what a person
 * approved, answered and accepted before it, the gates after it, and what recent runs of its workflow cost (`decided`), each section
 * left out where it says nothing.
 */
function handedOf(
  step: StepSpec,
  run: Run,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | undefined,
  parents: readonly Handed[] = [],
  costs?: WorkflowCosts,
  answers: readonly RetryAsk[] = [],
) {
  return {
    parents: parents.map((p) => handedSection(p)),
    decided: [
      approvedSection(step, run, steps),
      answeredSection(step, run, steps, answers),
      acceptedSection(step, run, steps, closeoutOf),
      gatesAfterSection(step, run, steps),
      costs ? costsSection(costs) : '',
    ].filter(Boolean),
  };
}

/** What a step filed again is told of why: its try's section (`retrySection`), its merge's (`mergeSection`) or its round's, or nothing. */
function againSection(
  step: StepSpec,
  run: Run,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | undefined,
  inFolder: boolean,
  say: PlaceSay | undefined,
  retry?: RetryBriefing,
  round?: RoundBriefing,
) {
  if (retry)
    return (
      retrySection(step, retry, inFolder, retry.resumed && owesReplies(steps, run, step.name)) +
      retriedInRound(step, run, steps, retry, closeoutOf)
    );
  if (round?.merge) return mergeSection(step, round.merge, round.loop, steps, say);
  return round ? roundSection(step, round, steps, closeoutOf, inFolder) : '';
}

/**
 * `## Handed: <thing>` for a thing this run does not make but its page takes: said to be handed by the node that started the run, whose run
 * closeouts are under `## From run`, or not handed where nothing started the run.
 * @param thing The thing the step consumes.
 * @param by The run and node that started this run, if one did.
 */
const handedThing = (thing: string, by: { readonly run: string; readonly node: string } | undefined) =>
  by === undefined
    ? `\n## Handed: ${thing}\n\n\`${thing}\` was not handed: no workflow node started this run, so it has none. Work without it.\n`
    : `\n## Handed: ${thing}\n\n\`${thing}\` is not made in this run: the node ${by.node} of run ${by.run} started it and hands it where it had it. Read it in that run's closeouts (\`## From run ${by.run}\`); where none says it, that run did not have it and it was not handed.\n`;

/**
 * `## From <producer>` for each thing a step consumes: the closeout of the node that produces it, handed as data, or that it was
 * not made where the step was filed without that node.
 * @param step The step whose brief is written.
 * @param steps The run's steps.
 * @param closeoutOf How each step signed off.
 * @param run The run: the node that started it, if one did, and what the step was filed without.
 */
function consumedSections(
  step: StepSpec,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | undefined,
  run: Pick<Run, 'steps' | 'startedBy'>,
) {
  const without = withoutOf(run, step);
  return (step.consumes ?? []).map((thing) => {
    const from = producerOf(steps, thing)?.name;
    if (from === undefined) return handedThing(thing, run.startedBy);
    if (without.includes(from)) return notMadeSection(from, thing);
    return fromSection(from, steps, closeoutOf, { because: `this step consumes \`${thing}\``, omit: [] });
  });
}

/**
 * What a step is handed of the steps before it, in every brief but a resumed try's or round's: what each handoff it consumes declared
 * (`## From <step>`), what each checked step it follows was told by its check (`## What <step>'s check said`), and its loop's findings.
 */
function givenSections(
  step: StepSpec,
  run: Run,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | undefined,
  checked: readonly CheckHanded[] = [],
  say?: PlaceSay,
) {
  return (
    consumedSections(step, steps, closeoutOf, run).join('\n') +
    checked.map((c) => checkHandedSection(c)).join('') +
    (step.loop
      ? merged(run.steps[step.name])
        ? mergeReviewSection(step, run, closeoutOf, say)
        : loopSection(step, run, steps, closeoutOf)
      : '')
  );
}

/**
 * The brief of a step on a remote A2A agent (`harness: a2a:<name>`): the precedence (`PRECEDENCE`), its note, what was asked for,
 * what the runs this one waited on concluded, what a person approved, answered or accepted before it, what the steps it reads declared,
 * and, on a try, which try it is and what a person said with it; with what was said to the step that no session of it has read.
 *
 * Nothing of this machine. The agent runs somewhere else, as its operator configured it, so a path under the store — an artifacts
 * directory, the run's inputs, a workspace — names nothing it can open, and none is said: files given with `nemia start --input` are named,
 * never located. Nor a contract: it has no `check:`, no `output:` and no closing statement's schema (`remoteRefusal` in
 * harness/harness.ts), and it is done when its Task completes. A try is a new Task, never a turn of the last one, so it is told what any
 * first try is, and then which try it is.
 * @param step The step told.
 * @param run The run.
 * @param steps The run's steps.
 * @param closeoutOf How a step signed off, by its name; undefined where it has not, and for every step where absent.
 * @param retry For a step tried again: the try, and what became of the one before it; absent for a first try.
 * @param parents For a root of a run that waited on runs or was handed them as context: what each concluded; absent for any other.
 * @param answers Every answer a person gave with `nemia retry --message` on the run; none where absent.
 * @param endedAs The word a step this one was filed without stopped on, by its name; left out, the brief names it alone.
 */
export function remoteBrief(
  step: StepSpec,
  run: Run,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | undefined = () => undefined,
  retry?: RetryBriefing,
  parents?: readonly Handed[],
  answers: readonly RetryAsk[] = [],
  endedAs?: (step: string) => StepStatus | undefined,
) {
  const opening = [opened(step), ''];
  const inputs = run.inputs?.length
    ? [
        '',
        `Files were given with it (\`nemia start --input\`): ${run.inputs.map((n) => `\`${n}\``).join(', ')}. They stay on the machine that runs this workflow and are not sent to you.`,
      ]
    : [];
  const cards = run.cards?.length
    ? [
        '',
        `Inbox cards were handed with it (\`nemia start --card\`): ${run.cards.map((n) => `\`${n}\``).join(', ')}. They stay on the machine that runs this workflow and are not sent to you.`,
      ]
    : [];
  const handed = [
    ...(parents ?? []).map((p) => handedSection(p, true)),
    approvedSection(step, run, steps),
    answeredSection(step, run, steps, answers),
    acceptedSection(step, run, steps, closeoutOf),
    gatesAfterSection(step, run, steps),
  ].filter(Boolean);
  const given = [omittedSection(step, run, closeoutOf, endedAs), ...consumedSections(step, steps, closeoutOf, run)].filter(Boolean);
  return [
    ...opening,
    headingOf('What was asked for'),
    '',
    run.brief,
    ...inputs,
    ...cards,
    ...saidBeforeOf(step, run, retry),
    ...handed,
    ...given,
    ...(retry ? [remoteTrySection(step, retry)] : []),
  ].join('\n');
}

/**
 * `## Try <n>` of a step on a remote A2A agent: who asked for it, how the last try ended, and what a person said with it, fenced as data.
 */
function remoteTrySection(step: StepSpec, r: RetryBriefing) {
  const who =
    r.by === 'retries'
      ? `The run filed this try itself: this step declares \`retries: ${step.retries ?? 0}\`.`
      : r.by === 'signoff' || r.by === 'pause'
        ? 'The run filed this try itself.'
        : `A person asked for this try (\`nemia retry\`)${r.message !== undefined ? ', with what they said below' : ''}.`;
  return [
    '',
    headingOf('Try <n>', r.try),
    '',
    `The last try of this step ended \`${r.status}\`. ${who} This is a new task: nothing of the last one is continued, so do the work asked for above.`,
    ...(r.message !== undefined ? ['', headingOf('Your answer'), '', ...fenced(r.message, 'text')] : []),
    ...saidBeforeSection(r.unheard),
  ].join('\n');
}

/**
 * What a step was told, by layer: its agent and the agent's instructions, the person's custom instructions for it and the agent's own
 * skills; the rules of the factory its run was started in (`factory`), as the run froze them; the step's policy, its own note, the skills
 * its line adds (`skillLayers`) and the fence lines it tightens its agent's with (`fenceLines`); and the task, what its brief told it
 * after them. Null where the step has none. `via` says where the agent's words, the person's and the factory's went: the session's prompt
 * (`prompt`), or the head of its brief (`brief`).
 */
export type ToldLayers = {
  agent: string | null;
  instructions: string | null;
  custom: string | null;
  factory: string | null;
  agentSkills: string[];
  policy: string;
  addedSkills: string[];
  fence: Array<{ key: string; value: string }>;
  task: string | null;
  via: ToldVia;
};

/**
 * The fence lines step `step`'s own file sets over its agent's (`StepAgent.keys`), each as resolved, a list joined with `, `, in the
 * order of `FENCE_KEYS`: none for a step with no agent, whose fence is no layer over another's. Its `disallowedTools:` is its own rules
 * alone (`ownDenies`), which add to its agent's, and none where it only repeated them.
 */
function fenceLines(step: StepSpec) {
  const own = step.agent?.keys ?? [];
  return FENCE_KEYS.flatMap((key) => {
    const value = key === 'disallowedTools' && step[key] !== undefined ? ownDenies(step) : step[key];
    if (!own.includes(key) || value === undefined || (key === 'disallowedTools' && !value.length)) return [];
    return [{ key, value: Array.isArray(value) ? value.join(', ') : value }];
  });
}

/**
 * What the frozen `step` was told, by layer (`ToldLayers`), its task cut from `brief`, the brief it was filed with or would be: after the
 * precedence (`PRECEDENCE`) and its own note where its agent is rendered (`rendersAgent`), after the precedence and its instructions,
 * custom instructions, factory's rules and note, each under its heading (`headedLayers`), where they head the brief — a step on another
 * harness or on `resume:`, or one filed with its rendered folder gone. A brief filed before either the precedence or the headings was
 * written opens with the same layers plainly joined, and cuts on them too. A brief that opens with none of them, then a blank line — a
 * resumed try's, or one of a record frozen without its instructions — is the task whole, never cut at a guess; a null brief is no task.
 * @param step The frozen step.
 * @param brief The brief it was filed with or would be; null where there is none, and no task.
 */
export function toldLayers(step: StepSpec, brief: string | null) {
  const agent = step.agent;
  const policy = ownNote(step);
  const instructions = agent?.instructions ?? null;
  const custom = agent?.customInstructions ?? null;
  const factory = agent?.factoryRules ?? null;
  const skills = skillLayers(step);
  const opened = brief === null ? undefined : openingOf(step, policy, brief);
  return {
    agent: agent?.name ?? null,
    instructions,
    custom,
    factory,
    agentSkills: skills.agent,
    policy,
    addedSkills: skills.added,
    fence: fenceLines(step),
    task: brief === null || !opened ? brief : brief.slice(opened.head.length),
    via: opened?.via ?? (rendersAgent(step) ? 'prompt' : 'brief'),
  };
}

/**
 * The head of `brief` the task starts after, and where the layers above it went (`ToldLayers.via`), or undefined where the brief opens
 * with none of the heads a brief of `step` has ever opened with. Every candidate is tried, the longest first — the precedence
 * (`PRECEDENCE`) above each of them, as every brief composed since it was written opens; then each of them alone, as a brief filed before
 * it does — so a head that is another's prefix never cuts a brief short.
 *
 * @param policy The step's own note (`ownNote`), the opening of a rendered step's brief, whose layers above went into its prompt.
 */
function openingOf(step: StepSpec, policy: string, brief: string) {
  const agent = step.agent;
  const layers: ReadonlyArray<readonly [ComposedLayer, string | undefined]> = [
    ['instructions', agent?.instructions],
    ['custom', agent?.customInstructions],
    ['factory', agent?.factoryRules],
    ['policy', policy],
  ];
  const bodies: Array<{ via: ToldLayers['via']; opening: string }> = [
    ...(rendersAgent(step) ? [{ via: 'prompt' as const, opening: policy }] : []),
    ...(agent ? [{ via: 'brief' as const, opening: headedLayers(layers) }] : []),
    {
      via: 'brief',
      opening: layers
        .map(([, words]) => words)
        .filter(Boolean)
        .join('\n\n'),
    },
  ];
  const heads = [
    ...bodies.map(({ via, opening }) => ({ via, head: `${PRECEDENCE}\n\n${opening ? `${opening}\n\n` : ''}` })),
    ...bodies.filter(({ opening }) => opening).map(({ via, opening }) => ({ via, head: `${opening}\n\n` })),
  ];
  return heads.find(({ head }) => brief.startsWith(head));
}
