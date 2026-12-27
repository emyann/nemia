/**
 * A judge (`route: judge`): a condition answered by a read-only session. What load and start refuse of it (`judgeRefusal`), and what its
 * brief says of each route's targets (`judgeSection`). The field the run adds to its closeout is `JUDGE_ROUTE` (step.ts). Pure.
 */
import { firstLine } from '../record/record.ts';
import { isRemoteHarness } from '../harness/harness.ts';
import { JUDGE_ROUTE, routeWords, type NodeKey, type StepSpec } from '../step/step.ts';

/**
 * Whether `step` is a judge: a condition whose eval is `route: judge`.
 * @param step The step read: only its `route`.
 */
export const isJudge = (step: Pick<StepSpec, 'route'>) => step.route?.kind === 'judge';

/**
 * How load and start tell a judge's fence, handed in from the fence's own judgement (workflow/fence.ts): whether it writes nothing, as
 * resolved with its agent's (`writesNothing`), and whether the step's own file sets one, which no hire's agent replaces (`fencedItself`).
 */
export type JudgeFence = { writesNothing: (s: StepSpec) => boolean; fencedItself: (s: StepSpec) => boolean };

/**
 * A refusal of a workflow's routing, at the line that mends it.
 * @param step The step whose file is to mend.
 * @param key The key of that file to mend, or undefined where the step as a whole is refused (its name).
 * @param message The words that say what is wrong and the fix.
 */
export const refusedAt = (step: string, key: NodeKey | undefined, message: string) => ({ step, key, message });

/**
 * Why the judge `s` cannot run, at the key to mend (`output`, or `route` where its fence writes, since the fence may be its agent's), or
 * `undefined`: it declares the `route` the run owes it, or its fence writes (`JudgeFence`). A remote agent writes nothing here. With
 * `hireable`, at load, a judge with no agent and no fence of its own is left to the hire a factory files into it; a start judges it again
 * with its hire, or with none (`hireable` false).
 * @param s The step judged.
 * @param fence How load and start tell the step's fence: whether it writes nothing, and whether the step's own file sets one.
 * @param hireable Whether a judge with no agent and no fence of its own may be left to a hire: true at load, false at a start.
 */
export function judgeRefusal(s: StepSpec, fence: JudgeFence, hireable: boolean) {
  if (!isJudge(s)) return undefined;
  if (s.output && Object.hasOwn(s.output.schema.properties, JUDGE_ROUTE))
    return refusedAt(
      s.name,
      'output',
      `${s.name}: \`output: ${s.output.file}\` declares \`${JUDGE_ROUTE}\`, and ${s.name} is a judge (\`route: judge\`), so the run adds \`${JUDGE_ROUTE}\` to its closeout: the route it takes. Rename the field.`,
    );
  if (isRemoteHarness(s.harness) || fence.writesNothing(s)) return undefined;
  if (s.agent === undefined && hireable && !fence.fencedItself(s)) return undefined;
  const whose = s.agent ? `its agent, ${s.agent.name},` : 'its fence';
  return refusedAt(
    s.name,
    'route',
    `${s.name}: \`route: judge\` is a read-only session, and ${whose} lets it write. Run it on a fence that writes nothing — its harness's narrowest mode, one that asks before an edit and allows none, or a tool list with no tool that writes — or hire a read-only agent into it: nemia apply -f hire.yaml -n <factory>/${s.name}.`,
  );
}

/** What a workflow a judge routes to says of itself: its one-line description, and its body where it has one (`WORKFLOW.md`). */
export type JudgeTargets = Readonly<Record<string, { readonly description: string; readonly body: string | null }>>;

/** What a card node does, in the words a judge's brief says it: it files, edits or removes cards, or sends the run's card back. */
const cardNodeDoes = (node: Pick<StepSpec, 'forEach'>) =>
  node.forEach === undefined ? 'sends the card back to the inbox, unqueued' : 'files, edits or removes the cards its changes name';

/**
 * What a target says it is for: a step's own note's first line; or, for a workflow node, the run it starts and what its workflow says it is
 * for (`targets`, the workflow's description), else the node's own note.
 */
function described(target: StepSpec, targets: JudgeTargets) {
  const note = firstLine(target.agent ? target.agent.body : target.body) || firstLine(target.body);
  if (target.kind === 'card') return `${cardNodeDoes(target)} (${target.name}${note ? `: ${note}` : ''})`;
  if (target.workflow === undefined) return `the step ${target.name}${note ? `: ${note}` : ''}`;
  const about = targets[target.workflow]?.description ?? note;
  return `a run of the workflow ${target.workflow} (${target.name}${about ? `: ${about}` : ''})`;
}

/**
 * What a judge's brief says of its routes: each with what it reaches — each node after the judge that takes it, by its first line, a
 * workflow node by its workflow's description (`targets`) — or that it ends the run (`end`), then each workflow reached by its
 * body, under its name, where it has one, and the field its closeout owes. Empty for any other step.
 * @param step The step whose brief is written: a judge, or any other, which gets nothing.
 * @param steps The workflow's steps: the nodes after the judge that take each route.
 * @param targets Each workflow node's workflow description and body, by the workflow's name, which say what it reaches. Left out, none.
 */
export function judgeSection(step: StepSpec, steps: readonly StepSpec[], targets: JudgeTargets = {}) {
  if (!isJudge(step)) return '';
  const followers = steps.filter((s) => s.after.includes(step.name));
  const lines = Object.entries(step.routes ?? {}).map(([route, started]) => {
    if (started.length === 0) return `- \`${route}\`: ends the run; nothing after ${step.name} runs.`;
    const reached = followers.filter((f) => started.includes(f.name)).map((f) => described(f, targets));
    return `- \`${route}\`: ${reached.join('; ')}.`;
  });
  const bodies = [
    ...new Set(followers.flatMap((f) => (f.workflow !== undefined && targets[f.workflow]?.body ? [f.workflow] : []))),
  ].flatMap((workflow) => [`### ${workflow}`, '', (targets[workflow]?.body ?? '').trim(), '']);
  return [
    '',
    '## The routes you choose between',
    '',
    `You decide which route the run takes after ${step.name}. Each route, and what it reaches:`,
    '',
    ...lines,
    '',
    ...(bodies.length > 0 ? ['## What each workflow says of itself', '', ...bodies] : []),
    `Give the one you choose as \`${JUDGE_ROUTE}\` in your closeout, one of ${routeWords(step)
      .map((r) => `\`${r}\``)
      .join(', ')}. A closeout without it is unsigned, and nothing after ${step.name} starts. Change nothing: you only choose.`,
    '',
  ].join('\n');
}
