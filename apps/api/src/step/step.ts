/**
 * A workflow step's page, for the board (`stepPage`, served as the Workflow's `step` verb, workflows/handlers.ts): the step as
 * written and as the loader read it, and what a run of it would be told now, by layer, with where each layer lives — the agent the
 * request's factory hires into it, the factories that hire into it, its skills, servers and rules, and its recent runs. And the
 * address of a run's workflow page (`workflowPageOf`), which a run's page links back to: the board builds no address from a store path.
 *
 * Everything here is read now, from the files: a run freezes its workflow and its hires as it starts, and what a run was told is its
 * step's own sub-resource (`GET /api/runs/:runId/steps/:step?include=told`, the package's `toldOf`).
 */
import path from 'node:path';
import { Effect } from 'effect';
import {
  AGENTS,
  AgentDoor,
  fillsOf,
  hireRefusalOf,
  keptRuns,
  listedAt,
  NotFound,
  SkillDoor,
  settingOrigin,
  templatedKeys,
  WORKFLOWS_STEP,
  workedOn,
} from 'agent-orchestrator';
import type { AgentReading, Factory, FactoryListing } from 'agent-orchestrator';
import { toldLayers, type Run } from 'agent-orchestrator/run';
import { fenceKeyOf, layerWordsOf, NODE_KEYS, secretsNamed, stepSharesOf } from 'agent-orchestrator/workflow';
import type { AgentGives, SkillsFound, StepSpec } from 'agent-orchestrator/workflow';
import { COMMON_KEYS, DEFAULT_NAMESPACE, FENCE_COMMON_KEY, type WorkflowStepPage } from 'objects';
import { givenSkills } from '../skills/skills.ts';
import type { Served } from '../layer.ts';
import { repoLayer } from '../factory/place.ts';
import { agentSkillsOf, keyRows, keyValue, placesOf, stepSourceOf, type WorkflowSource } from '../workflows/workflows.ts';

/** How many of a step's runs its page lists, newest first. */
export const RECENT_RUNS = 5;

/**
 * Where a workflow's page is on the board, and a step's page under it: where the workflow is read from, its name, and the place it is read
 * in — the factory, null for the default, and the repository, null where the request names none: the factory's only one, or none in the
 * default factory.
 */
type WorkflowPageAddress = { from: WorkflowSource | 'factory'; workflow: string; factory: string | null; repo: string | null };

/** The factory a record or a summary names, null for the default factory, whether it names `default` or none. */
const factoryNamed = (factory: string | null | undefined) => (factory && factory !== DEFAULT_NAMESPACE ? factory : null);

/**
 * The address of the page of the workflow `run` was started from, read on the repository `served` (the request's, none where it reads
 * none) with the store at `home`, or null where the board pages none: a folder of yours, in the run's factory on its repository; one of
 * its factory's own tree (`tree`), in that factory on its repository; one of the run's repository, in its factory, or in the default
 * factory on the repository the request reads; and no other folder — one given by path, a try's, or another repository's in the default
 * factory.
 * @param run The run's workflow folder, repository and factory.
 * @param served The repository the request reads, or undefined where it reads none.
 * @param home The store's root folder, whose workflows/ is your library.
 * @param tree The tree folder of the run's factory, whose workflows/ are the factory's own; undefined where it has none.
 */
export function workflowPageOf(
  run: { workflowDir: string; repo?: string | null; factory?: string | null },
  served: string | undefined,
  home: string,
  tree: string | undefined,
) {
  const dir = path.resolve(run.workflowDir);
  const workflow = path.basename(dir);
  const parent = path.dirname(dir);
  const factory = factoryNamed(run.factory);
  const repo = run.repo ? path.resolve(run.repo) : null;
  if (parent === path.join(path.resolve(home), 'workflows'))
    return { from: 'user', workflow, factory, repo: factory ? repo : null } satisfies WorkflowPageAddress | null;
  if (factory && tree !== undefined && parent === path.join(path.resolve(tree), 'workflows'))
    return { from: 'factory', workflow, factory, repo } satisfies WorkflowPageAddress | null;
  if (repo === null || parent !== path.join(repo, 'workflows')) return null satisfies WorkflowPageAddress | null;
  if (factory) return { from: 'repo', workflow, factory, repo } satisfies WorkflowPageAddress | null;
  return (
    served !== undefined && repo === path.resolve(served) ? { from: 'repo', workflow, factory: null, repo: null } : null
  ) satisfies WorkflowPageAddress | null;
}

/**
 * What a step's page reads of a run: its folder and factory, its brief, the names of the steps it has (`steps`, the run's own and its
 * frozen workflow's) and the names among them that have a task (`filed`). No frozen body and no step's tries are kept.
 */
export type StepRun = {
  readonly id: string;
  readonly brief: string;
  readonly createdAt: string;
  readonly workflowDir: string;
  readonly factory?: string | null;
  readonly steps: readonly string[];
  readonly filed: readonly string[];
};

/**
 * A run as a step's page reads it (`StepRun`): the fields `recentRunsOf` reads, and no part of a step's body.
 * @param run The run, as its record reads.
 */
export const stepRun = (run: Run) =>
  ({
    id: run.id,
    brief: run.brief,
    createdAt: run.createdAt,
    workflowDir: run.workflowDir,
    steps: Object.keys(run.steps),
    filed: Object.entries(run.steps).flatMap(([name, s]) => ((s?.taskId ?? null) !== null ? [name] : [])),
    ...(run.factory === undefined ? {} : { factory: run.factory }),
  }) satisfies StepRun;

/**
 * The newest runs of the workflow folder `dir` that hold the step `step`, at most `RECENT_RUNS`, newest first: of every factory, or only
 * those of `factory` when one is named.
 * @param runs Every run a step's page reads.
 * @param dir The workflow's folder.
 * @param step The step's name.
 * @param factory The factory whose runs alone are kept, or null for every factory's.
 */
export function recentRunsOf(runs: readonly StepRun[], dir: string, step: string, factory: string | null) {
  const folder = path.resolve(dir);
  return runs
    .filter((run) => path.resolve(run.workflowDir) === folder)
    .filter((run) => run.steps.includes(step))
    .filter((run) => factory === null || factoryNamed(run.factory) === factory)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, RECENT_RUNS)
    .map((run) => ({
      id: run.id,
      brief: run.brief,
      createdAt: run.createdAt,
      factory: factoryNamed(run.factory),
      filed: run.filed.includes(step),
    }));
}

/**
 * The factories in `factories` that hire an agent into the step `step` of `workflow`, each with the agent: those that read, attach the
 * workflow and hire into the step — for a workflow of the repository's (`from`), only those working on `repo`, which reads it, and none
 * where the request reads no repository.
 * @param factories The store's factories, each as its file read.
 * @param workflow The workflow's name.
 * @param step The step's name.
 * @param from Where the workflow is read from.
 * @param repo The repository the request reads, or undefined where it reads none.
 */
export function hiredInOf(
  factories: readonly FactoryListing[],
  workflow: string,
  step: string,
  from: WorkflowSource,
  repo: string | undefined,
) {
  return factories.flatMap((factory) => {
    if ('error' in factory || !factory.workflows.includes(workflow)) return [];
    if (from === 'repo' && (repo === undefined || !workedOn(factory).includes(path.resolve(repo)))) return [];
    const agent = fillsOf(factory.hires, workflow)[step];
    return agent === undefined ? [] : [{ factory: factory.name, agent }];
  });
}

/**
 * Why no agent is offered to hire into a step when the agents beside its workflow do not read: the listing's own `message`.
 * @param message Why the agents did not read, as the listing says it.
 */
export const unreadAgentsRefusal = (message: string) =>
  `The agents beside this workflow could not be read, so none is offered to hire into this step: ${message}. The Agents page says which.`;

/**
 * Whether an agent can be hired into `step`, of the workflow `workflow` read from `from`, in `factory` (undefined for the default), which
 * hires `hired` into it: refused as `hireRefusalOf` judges, the step's own `agent:` read only where no hire fills it, and `agents` never
 * read then; else each agent `agents` reads from the same place that reads, sorted by name — or, when they cannot be read, why
 * (`unreadAgentsRefusal`), so the step's page still answers.
 * @param factory The factory the step is in, or undefined for the default.
 * @param workflow The workflow's name.
 * @param step The step's spec, read for its own agent.
 * @param hired The agent the factory hires into the step, or null where none is.
 * @param from Where the workflow is read from, which the agents offered are read from too.
 * @param agents What reads the agents, called only where a hire is not refused.
 */
export async function hiringOf(
  factory: Pick<Factory, 'name' | 'workflows'> | undefined,
  workflow: string,
  step: Pick<StepSpec, 'agent'>,
  hired: string | null,
  from: WorkflowSource,
  agents: () => Promise<readonly Pick<AgentReading, 'name' | 'from' | 'description' | 'error'>[]>,
) {
  const refused = hireRefusalOf(factory, workflow, hired === null ? (step.agent?.name ?? null) : null);
  if (refused !== null) return { refused, agents: [] };
  return agents().then(
    (read) => ({
      refused: null,
      agents: read
        .filter((a) => a.from === from && a.error === null)
        .map(({ name, description }) => ({ name, description }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }),
    (err: unknown) => ({ refused: unreadAgentsRefusal(err instanceof Error ? err.message : String(err)), agents: [] }),
  );
}

/**
 * The skills `names` as a step's page lists them: each with where `found` has it — the factory's tree `tree` first, as a start in that
 * factory finds it — and what its SKILL.md there says it is for.
 * @param names The skills' names, as a line writes them.
 * @param found Where a start finds each skill.
 * @param repo The repository's folder, or undefined where there is none.
 * @param home The store's root folder.
 * @param tree The factory's tree folder, or undefined where it has none.
 */
export const foundSkillsOf = (
  names: readonly string[],
  found: SkillsFound,
  repo: string | undefined,
  home: string,
  tree: string | undefined,
) =>
  givenSkills(names, found, repo, home, tree).map(({ name, from, foundIn, entry }) => ({
    name,
    from,
    foundIn,
    description: entry?.description ?? null,
  })) satisfies WorkflowStepPage['shares']['step']['skills'];

/**
 * The keys every harness takes, each with its value as the session gets it and where it came from (`settingOrigin`): the step's own file,
 * its template (`templated`, the keys the template's copy writes by a setting), its agent or the default. The fence word is the common
 * key (`FENCE_COMMON_KEY`) on every harness, read under the harness's own key for it.
 * @param step The resolved step.
 * @param templated The keys its factory's template writes by one of its settings.
 * @param agent What the step's agent's own file gives, undefined where it has none or did not read.
 */
export function settingsOf(step: StepSpec, templated: readonly string[], agent: AgentGives | undefined) {
  return COMMON_KEYS.map((common) => {
    const named = common === FENCE_COMMON_KEY ? (fenceKeyOf(step.harness) ?? common) : common;
    const key = NODE_KEYS.find((k) => k === named) ?? common;
    const value = keyValue(step, key);
    const given = step.agent?.given[key as keyof NonNullable<StepSpec['agent']>['given']];
    const sets = step.agent === undefined ? value !== null : step.agent.keys.includes(key);
    return {
      key: common,
      value,
      from: settingOrigin(sets, given !== undefined, templated.includes(key)),
      agentValue: sets && step.agent !== undefined ? (agent?.keys[key] ?? given ?? null) : null,
    };
  }) satisfies WorkflowStepPage['settings'];
}

/**
 * A step's checks as its page draws them (`checks`): the chain in the order the file writes it, its retries, and the failure policy's
 * rules, from the loader's typed spec, never from the key rows' text.
 * @param step The step the loader read: its checks, its retries and its failure policy.
 */
export const checksOf = (step: Pick<StepSpec, 'checks' | 'retries' | 'checkFailurePolicy'>) =>
  ({
    chain: (step.checks ?? []).map((c) => ({
      name: c.name,
      condition: c.condition ?? null,
      after: [...c.after],
      secrets: secretsNamed(c.env),
    })),
    retries: step.retries ?? null,
    failurePolicy: (step.checkFailurePolicy?.rules ?? []).map((r) => ({
      action: r.action,
      operator: r.onExitCodes.operator,
      codes: [...r.onExitCodes.values],
    })),
  }) satisfies WorkflowStepPage['checks'];

/**
 * A step's page (objects' `WorkflowStepPage`, `GET /api/namespaces/<namespace>/workflows/<name>/steps/<step>`): the step `asked` of the
 * folder `dir` of the workflow `name`, read from `from`, as the loader reads it in the request's factory with its hires
 * (`WORKFLOWS_STEP`) — found among the steps the loader read, never joined from what was sent, so no name in the path reaches a file
 * outside the folder; a step the folder does not have is a 404 naming those it has (`NotFound`), and the loader's refusal of the folder
 * its 422, word for word (`Invalid`).
 *
 * The step's resolved agent carries its keys and words, not what its card says it can do: `agentSkills` is generated from the agent's
 * skills, found where the load found them (`cardSkills`) — the card's A2A skills, one for each skill its `skills:` gives a session, or one
 * made from its description — and null for a card the package refuses, whose words the agent's page shows. What a run would be told is
 * read now, never frozen: `layers` as a start would tell them with no task, the agent the factory hires into the step (`hired`), with no
 * factory the factories that hire into it (`hiredIn`), its skills, servers and rules, the agent's share and the step's apart (`shares`),
 * the words in each layer (`layerWords`), where each key every harness takes comes from (`settings`), the newest runs of the folder that
 * hold the step, in the factory where one is named (`recentRuns`), and whether an agent can be hired into it, with those it can
 * (`hiring`, the agents listed through the `AGENTS` handler), and its checks, typed (`checks`, `checksOf`).
 * @param s The request's services, its caller and the place it is answered in.
 * @param asked The step's name, as the path gives it.
 */
export async function stepPage(s: Served, { name, from, dir }: { name: string; from: WorkflowSource; dir: string }, asked: string) {
  const { home, factory, memo } = s;
  const repo = repoLayer(s);
  const input = { name, step: asked, dir, ...(repo !== undefined && { repo }), ...(factory && { factory: factory.name }) };
  const { step: found, steps } = await s.inRequest(WORKFLOWS_STEP.handler(input));
  if (!found) throw new NotFound({ message: `No step '${asked}' in workflow ${name} (${dir}). Its steps are: ${steps.join(', ')}.` });
  const places = placesOf(repo, home);
  const defs = await s.inRequest(
    Effect.all({
      agents: Effect.flatMap(AgentDoor, (door) => door.agents.found({ dir, places })),
      skills: Effect.flatMap(SkillDoor, (door) => door.skills.found({ dir, places })),
    }),
  );
  const layers = toldLayers(found, null);
  const tree = factory?.tree;
  const templated =
    factory?.template !== undefined && tree !== undefined && path.resolve(dir).startsWith(path.resolve(tree) + path.sep)
      ? await s.inRequest(templatedKeys(factory.template.source, name, found.name))
      : [];
  const attached = found.agent ? defs.agents.get(found.agent.name) : undefined;
  const gives = attached === undefined || attached instanceof Error ? undefined : attached;
  const shares = stepSharesOf(found, gives);
  const skillsOf = (names: readonly string[]) => foundSkillsOf(names, defs.skills, repo, home, tree);
  const hired = factory ? (fillsOf(factory.hires, name)[found.name] ?? null) : null;
  const agents = async () => (await s.inRequest(AGENTS.handler(repo === undefined ? {} : { repo }))).agents;
  return {
    workflow: name,
    from,
    dir,
    step: found.name,
    body: found.body,
    source: stepSourceOf(dir, found.name),
    keys: keyRows(found),
    agentSkills: agentSkillsOf(found, defs),
    factory: factory?.name ?? null,
    layers,
    hired,
    hiredIn: factory ? [] : hiredInOf(await s.inRequest(listedAt(home)), name, found.name, from, repo),
    hiring: await hiringOf(factory, name, found, hired, from, agents),
    shares: {
      agent: shares.agent === null ? null : { ...shares.agent, skills: skillsOf(shares.agent.skills) },
      step: { ...shares.step, skills: skillsOf(shares.step.skills) },
    },
    layerWords: layerWordsOf(layers),
    settings: settingsOf(found, templated, gives),
    secrets: secretsNamed(found.env),
    checks: checksOf(found),
    recentRuns: recentRunsOf(
      await s.inRequest(keptRuns(memo.records.step, stepRun, s.config.verifyRest)),
      dir,
      found.name,
      factory?.name ?? null,
    ),
  } satisfies WorkflowStepPage;
}
