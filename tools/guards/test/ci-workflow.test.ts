/**
 * The Actions workflow agrees with the repository it checks.
 *
 * `.github/workflows/ci.yml` is prose to every test but this one: nothing here can run it, and its first real verdict comes when the
 * owner pushes main. What it can hold is the agreement between the file and the repository, which is what drifts — a workspace that has a
 * suite and no leg, a node floor the matrix no longer tests, a job the gate forgot to need — and each such drift is green on GitHub while
 * testing less than it claims, which is the worst way to be wrong. So each clause is a pure function returning a sentence that names the
 * fix, one test runs them all against the shipped file, and a `REFUSED:` test breaks a parsed copy once per clause.
 *
 * Branch protection requires one context, `ci`, from the gate job, and never names another: that is why the gate must need every job of
 * the file and carry `always()`, and why a job added by a later card without a line in `needs` is refused here.
 *
 * What the gate's script actually decides is run rather than read, next door in `ci-gate.boundary.test.ts`: matching its text would
 * prove nothing about its verdict.
 *
 * It reads the e2e's own `pages/NAMES` too, only to refuse a shard count the pages cannot fill: which pages a shard visits is dealt by
 * the runner from the pages that exist (`shardOf`, `apps/web/test/e2e/pages.ts`), and coverage is proved there, over them. A hand-written
 * shard list anywhere here would be the second list of pages that `apps/web/CLAUDE.md` forbids — a new page is its file and its NAMES
 * line and nothing else — so there is no list to diff, and the clause holds the wiring instead: the leg's shard, and the matrix's count.
 *
 * The test reads files outside this workspace, the workflow and the root's `package.json`: `turbo.json` lists `.github/` among the
 * `guards#test` task's inputs, or turbo replays a pass from its cache after an edit to the workflow, and `due.ts` reads the same
 * inputs to decide when CI runs this suite at all.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { claimsOf } from '../due.ts';
import {
  ALWAYS,
  BOARD,
  BUILD,
  BUILD_COMMAND,
  BUILT_FLAG,
  dueCommand,
  DUE_IF,
  DUE_LEG_AXIS,
  DUE_STEP,
  E2E,
  E2E_COMMAND,
  FILE,
  GATE,
  GENERATED,
  gateSteps,
  LEGS,
  LOOK,
  LOOK_FLAG,
  OWN_JOB,
  STORIES,
  STORIES_COMMAND,
  STORIES_FOLDER,
  readWorkflow,
  runSteps,
  ALLOWLIST_STEP,
  actionDrift,
  allowlistStep,
  SCAN,
  SCAN_CONFIG,
  SCAN_STEP,
  scanStep,
  shardRunStep,
  REACHED_IF,
  STAND,
  STAND_ANSWERS,
  STAND_COMMAND,
  STAND_IF,
  STAND_ON,
  STAND_OUTPUTS,
  STAMP_COMMAND,
  stallDrift,
  staleStep,
  statusDrift,
  VERDICT,
  STALE_STEP,
  setupCacheDrift,
  targetDrift,
  type Job,
  type Step,
  type Workflow,
  workflowText,
} from './ci-workflow.ts';
import { REACHED } from '../stand.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');

/**
 * What an Actions expression reads: the contexts it names (`github.ref`, `matrix.workspace`, `needs`), the functions it calls, the
 * string literals it compares with and its comparison operators. The guard holds an expression to what it reads, never to its spelling,
 * so a space or a quote style moved is no drift.
 */
type Reads = { contexts: string[]; calls: string[]; literals: string[]; operators: string[] };

/** What the one expression `${{ … }}` that is all of `text` reads, or `undefined` where `text` is not one expression. */
export function readsOf(text: unknown) {
  const whole = /^\$\{\{([^}]*)\}\}$/.exec(String(text).trim());
  if (!whole) return undefined satisfies Reads | undefined;
  const body = whole[1];
  const literals = [...body.matchAll(/'((?:[^']|'')*)'/g)].map(([, value]) => value.replaceAll("''", "'"));
  const bare = body.replace(/'(?:[^']|'')*'/g, ' ');
  const words = [...bare.matchAll(/([A-Za-z_][\w-]*(?:\.[\w*-]+)*)\s*(\()?/g)];
  return {
    contexts: words
      .filter(([, , call]) => !call)
      .map(([, word]) => word)
      .filter((word) => !['true', 'false', 'null'].includes(word)),
    calls: words.filter(([, , call]) => call).map(([, word]) => word),
    literals,
    operators: [...bare.matchAll(/[!=<>]=|&&|\|\||[<>!]/g)].map(([operator]) => operator),
  } satisfies Reads | undefined;
}

/** The expression after `flag` in `run` (`--filter=${{ … }}`, `--shard ${{ … }}`), as what it reads. */
const flagReads = (run: string, flag: string) => {
  const found = new RegExp(`${flag}[ =](\\$\\{\\{[^}]*\\}\\})`).exec(run);
  return (found ? readsOf(found[1]) : undefined) satisfies Reads | undefined;
};

/** Whether `reads` reads `context` and nothing else, through no function. */
const readsOnly = (reads: Reads | undefined, context: string) =>
  reads !== undefined && reads.contexts.length === 1 && reads.contexts[0] === context && reads.calls.length === 0;

/** What `cancel-in-progress` must read, as the sentence that refuses another value spells it out. */
const SPARED = "${{ github.ref != 'refs/heads/main' }}";

/** The filter every leg's suite run must carry, so the leg tests the workspace its name claims. */
const FILTERED = '--filter=${{ matrix.workspace }}';

/** What the gate's step must be given, the needed jobs' results as JSON, through the environment and not the command line. */
const RESULTS = '${{ toJSON(needs) }}';

/** The action every job installs its node with, by the prefix that matches it at any major tag. */
const SETUP_NODE = 'actions/setup-node';

/** The action that keeps a job's files, by the prefix that matches it at any major tag. */
const UPLOAD = 'actions/upload-artifact';

/** A path whose first segment is dotted, which `upload-artifact` skips unless it is told to take hidden files. */
const HIDDEN = /(^|\/)\.[^/]/;

/** A `node-version` that is an expression, the legs' `${{ matrix.node }}`: held by `nodeDrift` off the matrix, not by its pin. */
const OFF_MATRIX = /\$\{\{/;

/**
 * A workspace of this repository, by the name a turbo filter gives it, whether it has a suite to run, and the `test` script that runs
 * it: a leg that runs a shard of a suite is held against the script that would have to take the shard, since a script with no hole for
 * it runs the whole suite under every shard and the leg reports a half it never ran.
 */
type Workspace = { name: string; folder: string; suite: boolean; test?: string };

/**
 * Every workspace the root `package.json` claims, expanded from its globs: the folders under a `<top>/*` that hold a `package.json`,
 * and a folder named whole (`tools/guards`) as itself.
 */
function readWorkspaces() {
  const root = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
    workspaces: string[];
    engines: { node: string };
  };
  return root.workspaces
    .flatMap((glob) =>
      glob.endsWith('/*') ? fs.readdirSync(path.join(ROOT, glob.slice(0, -2))).map((name) => `${glob.slice(0, -2)}/${name}`) : [glob],
    )
    .flatMap((folder) => {
      const file = path.join(ROOT, folder, 'package.json');
      if (!fs.existsSync(file)) return [];
      const pkg = JSON.parse(fs.readFileSync(file, 'utf8')) as { name: string; scripts?: Record<string, string> };
      return [{ name: pkg.name, folder, suite: pkg.scripts?.test !== undefined, test: pkg.scripts?.test }];
    })
    .sort((a, b) => a.name.localeCompare(b.name)) satisfies Workspace[];
}

/** What `engines.node` claims, as the root writes it. */
const readEngine = () =>
  (JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { engines: { node: string } }).engines.node;

/** The workspaces the matrix's own axis names: the legs that run a whole suite. */
const legWorkspaces = (workflow: Workflow) => (workflow.jobs[LEGS]?.strategy?.matrix?.workspace ?? []) satisfies unknown[];

/** The node versions the matrix's axis names, as YAML read them: a string, or a number where a quote was forgotten. */
const legNodes = (workflow: Workflow) => (workflow.jobs[LEGS]?.strategy?.matrix?.node ?? []) satisfies unknown[];

/** The entries of the matrix's `include`, each of which `includeDrift` holds to the shape that makes a leg of its own. */
const legIncludes = (workflow: Workflow) => (workflow.jobs[LEGS]?.strategy?.matrix?.include ?? []) as Record<string, unknown>[];

/** A leg of the test job: a workspace on a node, running the whole suite or the one shard of it the leg names. */
type Leg = { workspace: unknown; node: unknown; shard: unknown };

/**
 * Every leg the test job expands to: the axes' cross product, plus one leg per `include` entry. An `include` entry makes a leg of its
 * own only because its `workspace` is a value the axis does not hold — GitHub adds an entry's keys to the matching combinations
 * otherwise — so this reading is true exactly while `includeDrift` is green, which is why that clause is beside this one.
 */
const legs = (workflow: Workflow) =>
  [
    ...legWorkspaces(workflow).flatMap((workspace) => legNodes(workflow).map((node) => ({ workspace, node, shard: undefined }))),
    ...legIncludes(workflow).map((entry) => ({ workspace: entry.workspace, node: entry.node, shard: entry.shard })),
  ] satisfies Leg[];

/** The workspaces the legs run, each named once, in the order the legs name them. */
const workedspaces = (workflow: Workflow) => [...new Set(legs(workflow).map((leg) => leg.workspace))] satisfies unknown[];

/**
 * A workspace with a suite and no leg, and a leg naming a workspace this repository does not have. `OWN_JOB`'s workspace needs no leg
 * while the job of its own is in the file (`guardsDrift` holds that job); without the job it is refused as any other.
 */
function legDrift(workflow: Workflow, workspaces: Workspace[]) {
  const named = workedspaces(workflow);
  const ownJob = (workspace: Workspace) =>
    workspace.folder === OWN_JOB.folder && workspace.name === OWN_JOB.name && workflow.jobs[OWN_JOB.job] !== undefined;
  return [
    ...workspaces
      .filter((workspace) => workspace.suite && !named.includes(workspace.name) && !ownJob(workspace))
      .map(
        (workspace) =>
          `${workspace.name} has a test script and no leg in ${FILE}: add ${workspace.name} to the ${LEGS} job's matrix.workspace, or to its matrix.include with a shard of its own, or CI reports green having never run its suite`,
      ),
    ...named
      .filter((leg) => !workspaces.some((workspace) => workspace.name === leg))
      .map(
        (leg) =>
          `the ${LEGS} job's matrix in ${FILE} names ${String(leg)}, which is no workspace of this repository: take it off the matrix, or add the workspace it means`,
      ),
  ] satisfies string[];
}

/**
 * An `include` entry that does not make a leg of its own. GitHub adds an entry's keys to every combination it does not contradict, and
 * makes a new combination only of an entry whose value for an axis the axis does not hold: so an entry naming a workspace the axis
 * already names would hand its shard to that workspace's existing legs rather than splitting them, and an entry with no node would be
 * added to every leg of the matrix instead.
 */
function includeDrift(workflow: Workflow) {
  const axis = legWorkspaces(workflow);
  const nodes = legNodes(workflow);
  return legIncludes(workflow).flatMap((entry, i) => {
    if (entry.workspace === undefined)
      return [
        `the ${LEGS} job's matrix.include in ${FILE} has an entry (${i + 1} of ${legIncludes(workflow).length}) that names no workspace: GitHub adds such an entry's keys to every combination of the matrix instead of making a leg of its own, so give it workspace: <the workspace it is a shard of>, or take it off include`,
      ];
    if (axis.includes(entry.workspace))
      return [
        `the ${LEGS} job's matrix.include in ${FILE} holds an entry for ${String(entry.workspace)}, which matrix.workspace already names: GitHub adds such an entry's keys to the matching combinations instead of making a leg of its own, so its shard would be added to an existing leg rather than splitting it — take ${String(entry.workspace)} off matrix.workspace, or the entry off include`,
      ];
    if (entry.node === undefined)
      return [
        `the ${LEGS} job's matrix.include entry for ${String(entry.workspace)} in ${FILE} names no node: an entry that contradicts one axis and leaves another open is one leg, not one per node, so write node: '${String(nodes[0])}' on it — one entry per node the matrix names`,
      ];
    return [];
  }) satisfies string[];
}

/**
 * A node version written unquoted, an `engines.node` with no floor to read, a matrix that does not test that floor, and a workspace
 * whose legs do not cover every node the axis names. The cross product gives that coverage for nothing; an `include` entry is written
 * by hand, one per node, so a workspace that arrived through `include` can lose a node without a word — tested on one version while
 * the matrix claims two.
 */
function nodeDrift(workflow: Workflow, engine: string) {
  const nodes = [...new Set(legs(workflow).map((leg) => leg.node))];
  const sentences = nodes
    .filter((node) => typeof node !== 'string')
    .map(
      (node) =>
        `the ${LEGS} job's matrix.node in ${FILE} holds ${String(node)} unquoted: YAML reads it as a number and setup-node then installs another version, so write it '${String(node)}'`,
    );
  const floor = /^>=(\d+\.\d+\.\d+)$/.exec(engine)?.[1];
  if (floor === undefined)
    sentences.push(
      `engines.node in package.json reads ${engine}, which names no floor to test: write it >=<major>.<minor>.<patch>, so the matrix can be held to the version the package claims to run on`,
    );
  else if (!nodes.includes(floor))
    sentences.push(
      `the ${LEGS} job's matrix.node in ${FILE} does not test ${floor}, the floor engines.node claims in package.json: add '${floor}' to the matrix, or lower engines.node to a version the matrix tests`,
    );
  const expanded = legs(workflow);
  for (const workspace of workedspaces(workflow))
    for (const node of legNodes(workflow))
      if (!expanded.some((leg) => leg.workspace === workspace && leg.node === node))
        sentences.push(
          `${String(workspace)}'s legs in ${FILE} do not run on node ${String(node)}, which the ${LEGS} job's matrix.node names: give it a leg on every node the matrix names, or a workspace is tested on one version while the matrix claims two`,
        );
  return sentences satisfies string[];
}

/**
 * A job that pins its node by hand and pins it off the floor. Every job of this workflow but the legs runs the repository's own code on
 * the one version it claims to run on — `docs/plan-github-ci.md` says the check runs "whole, on the floor", and the e2e shards,
 * their bound and the build run it no less — so a pin that is not the floor is refused wherever it is, and a job a later card adds is
 * held the day it is written. The legs' own `${{ matrix.node }}` is `nodeDrift`'s, and skipped here.
 *
 * Unheld, the file could claim `>=26.15.1` in `engines.node` and still run five jobs on 22.18.0, where `npm ci` refuses them with
 * `EBADENGINE` — which is what CI did on run 39349841691.
 */
function pinDrift(workflow: Workflow, engine: string) {
  const floor = /^>=(\d+\.\d+\.\d+)$/.exec(engine)?.[1];
  if (floor === undefined) return [] satisfies string[];
  return Object.entries(workflow.jobs).flatMap(([name, job]) =>
    (job.steps ?? [])
      .filter((step) => step.uses?.startsWith(SETUP_NODE))
      .flatMap((step) => {
        const pin = (step.with ?? {})['node-version'];
        if (pin === undefined)
          return [
            `the ${name} job in ${FILE} pins no node-version, so it runs on whatever node the runner happens to ship: give its ${SETUP_NODE} step node-version: '${floor}', the floor engines.node claims in package.json`,
          ];
        if (typeof pin === 'string' && OFF_MATRIX.test(pin)) return [];
        return pin === floor
          ? []
          : [
              `the ${name} job in ${FILE} runs on node ${String(pin)}, not ${floor}, the floor engines.node claims in package.json: every job but the legs runs this repository's code on its floor, so write node-version: '${floor}', or npm ci refuses the job with EBADENGINE`,
            ];
      }),
  ) satisfies string[];
}

/**
 * An upload of a hidden path that does not take hidden files. `actions/upload-artifact` skips a dotted path by default, so an upload of
 * the e2e's `.e2e/` found nothing: with `if-no-files-found: error` that failed every shard whose pages had all passed, and with
 * `ignore` it would have dropped a failing page's pictures without a word. CI run 39349841691 is both.
 */
function hiddenDrift(workflow: Workflow) {
  return Object.entries(workflow.jobs).flatMap(([name, job]) =>
    (job.steps ?? [])
      .filter((step) => step.uses?.startsWith(UPLOAD))
      .flatMap((step) => {
        const kept = (step.with ?? {})['path'];
        if (typeof kept !== 'string' || !kept.split('\n').some((line) => HIDDEN.test(line.trim()))) return [];
        return (step.with ?? {})['include-hidden-files'] === true
          ? []
          : [
              `the ${name} job in ${FILE} uploads ${kept}, a hidden path, without include-hidden-files: ${UPLOAD} skips a dotted path by default, so write include-hidden-files: true beside the path, or the upload keeps nothing`,
            ];
      }),
  ) satisfies string[];
}

/** A gate that does not run whatever happens, or that does not need every other job of the file. */
function gateDrift(workflow: Workflow) {
  const gate = workflow.jobs[GATE];
  if (gate === undefined)
    return [
      `${FILE} has no ${GATE} job: branch protection requires the one context ${GATE}, so add the gate job that needs every other job and fails unless each succeeded`,
    ] satisfies string[];
  const needs = gate.needs ?? [];
  return [
    ...((gate.if ?? '').includes('always()')
      ? []
      : [
          `the ${GATE} job in ${FILE} does not carry if: always(): a failed job skips the gate, the ${GATE} context never reports, and branch protection waits for ever`,
        ]),
    ...Object.keys(workflow.jobs)
      .filter((job) => job !== GATE && !needs.includes(job))
      .map(
        (job) =>
          `the ${GATE} job in ${FILE} does not need ${job}: branch protection names ${GATE} and nothing else, so add ${job} to the gate's needs, or its failure reports green`,
      ),
  ] satisfies string[];
}

/** The timezone every leg runs its suite under. */
const ZONE_EVERY = 'UTC';

/** The second timezone, run by one leg alone. */
const ZONE_LOCAL = 'America/New_York';

/** The one workspace whose code reads local time, and so the one leg that runs its suite a second time. */
const LOCAL_LEG = 'web';

/** What the second zone's run step must be conditioned on, so it runs for that leg and no other, where the leg's suite is due. */
const LOCAL_IF = `${DUE_IF} && (matrix.workspace == '${LOCAL_LEG}')`;

/** The environment variable the orchestrator's `test` script reads its shard out of. */
const SHARD_ENV = 'WF_TEST_SHARD';

/** What that variable must be given: the leg's own shard, never a literal, or every leg would run the same half. */
const SHARD_VALUE = '${{ matrix.shard }}';

/** The hole a `test` script needs for a shard to reach `vitest run`, which expands to nothing where no shard is set. */
const SHARD_HOLE = '${WF_TEST_SHARD:+--shard=$WF_TEST_SHARD}';

/** A shard as `Vitest's --shard` takes one: the index of a count, both counting from one. */
const FRACTION = /^(\d+)\/(\d+)$/;

/** Each run of the suite in the leg, by the timezone it sets, what it is conditioned on, its shard, and whether it passes `--force`. */
const suiteRuns = (workflow: Workflow) =>
  (workflow.jobs[LEGS]?.steps ?? [])
    .filter((step) => step.run?.includes('turbo run test') === true)
    .map((step) => ({
      zone: step.env?.TZ,
      if: step.if,
      shard: step.env?.[SHARD_ENV],
      forced: step.run?.includes('--force') === true,
    })) satisfies { zone: string | undefined; if?: string; shard: string | undefined; forced: boolean }[];

/**
 * The zones the legs run their suites under, which is two things rather than one: every leg under `UTC`, and the web alone a second
 * pass under `America/New_York`. The second zone is the web's because local time is read in `apps/web/src/lib` and nowhere else in
 * this repository, and the condition on that step is what keeps four legs from paying for a zone their code cannot read: the sentences
 * below refuse dropping it from the web, widening it back to every leg, and adding a third zone nothing here can account for.
 * `docs/plan-github-ci.md` holds the measurement that chose it.
 *
 * A run that does not pass `--force` is the invisible one: `turbo.json` hashes no environment, so it replays the run before it from the
 * cache and that timezone is never tested at all.
 */
function zoneDrift(workflow: Workflow) {
  const runs = suiteRuns(workflow);
  const sentences: string[] = [];
  const every = runs.filter((run) => run.zone === ZONE_EVERY);
  if (every.length === 0)
    sentences.push(
      `the ${LEGS} job in ${FILE} does not run its suite under TZ=${ZONE_EVERY}: give it a run step of the suite with env TZ: ${ZONE_EVERY} and if: ${DUE_IF}, or a leg reports green having run no suite at all`,
    );
  sentences.push(
    ...every
      .filter((run) => run.if !== DUE_IF)
      .map(
        (run) =>
          `the ${LEGS} job's suite run under TZ=${ZONE_EVERY} in ${FILE} is conditioned on ${run.if === undefined ? 'nothing' : `if: ${run.if}`}, not on if: ${DUE_IF}: every leg runs its suite under ${ZONE_EVERY}, so write that condition and no other, or the legs another leaves out report green having run nothing`,
      ),
  );
  const local = runs.filter((run) => run.zone === ZONE_LOCAL);
  if (local.length === 0)
    sentences.push(
      `the ${LEGS} job in ${FILE} does not run its suite under TZ=${ZONE_LOCAL}: give it a run step of the suite with env TZ: ${ZONE_LOCAL} and if: ${LOCAL_IF}, or a test of the ${LOCAL_LEG}'s local-time code passes CI and fails on a machine in another zone`,
    );
  sentences.push(
    ...local
      .filter((run) => run.if !== LOCAL_IF)
      .map(
        (run) =>
          `the ${LEGS} job's suite run under TZ=${ZONE_LOCAL} in ${FILE} is conditioned on ${run.if === undefined ? 'nothing' : `if: ${run.if}`}, not on if: ${LOCAL_IF}: ${LOCAL_LEG} is the one workspace of this repository whose code reads local time, so write if: ${LOCAL_IF} on that step, or the other legs run their suites twice for a zone they cannot read`,
      ),
  );
  sentences.push(
    ...runs
      .filter((run) => run.zone !== ZONE_EVERY && run.zone !== ZONE_LOCAL)
      .map(
        (run) =>
          `the ${LEGS} job in ${FILE} runs its suite under TZ=${String(run.zone)}, a zone this file knows nothing about: the legs run under ${ZONE_EVERY}, and ${LOCAL_LEG} alone a second pass under ${ZONE_LOCAL} — take the step off, or say in docs/plan-github-ci.md why a third zone is tested and hold it here`,
      ),
  );
  sentences.push(
    ...runs
      .filter((run) => !run.forced)
      .map(
        (run) =>
          `the ${LEGS} job's suite run under TZ=${String(run.zone)} in ${FILE} does not pass --force: turbo hashes no environment, so it replays the run before it from the cache and that timezone is never tested`,
      ),
  );
  return sentences satisfies string[];
}

/**
 * A set of shards that does not tile the suite it splits, a shard written in a form `Vitest's --shard` does not take, a workspace whose
 * `test` script cannot take a shard at all, and a suite run that does not hand the leg's own shard through the environment.
 *
 * Each is green on GitHub while testing less than it claims. Shards `1/2` alone leave half the files run by nobody; a script with no
 * hole for the fraction runs the whole suite under both legs, which is slower than before and reports two halves it never ran.
 *
 * The shards are read per leg a shard splits — one workspace on one node — and a group whose shards do not read as fractions is
 * reported for that alone, since nothing can be said about whether unreadable fractions tile. The `test` script and the run step's env
 * are asked of a file that shards something and of no other, so a card that takes the shards off is not then held to a hole in a
 * script and a variable nothing reads.
 */
function legShardDrift(workflow: Workflow, workspaces: Workspace[]) {
  const expanded = legs(workflow);
  const sentences: string[] = [];
  const sharded = new Set<unknown>();
  const groups = new Map<string, Leg[]>();
  for (const leg of expanded) {
    const key = `${String(leg.workspace)} on node ${String(leg.node)}`;
    groups.set(key, [...(groups.get(key) ?? []), leg]);
  }
  for (const [key, group] of groups) {
    const named = group.filter((leg) => leg.shard !== undefined);
    if (named.length === 0) continue;
    sharded.add(group[0].workspace);
    const unreadable = named.filter((leg) => typeof leg.shard !== 'string' || !FRACTION.test(leg.shard));
    if (unreadable.length > 0) {
      sentences.push(
        ...unreadable.map(
          (leg) =>
            `the leg for ${key} in ${FILE} names shard ${JSON.stringify(leg.shard)}, which is not <i>/<n>: Vitest's --shard takes the index of a count, both counting from one, so write it '1/2', or take the shard off the leg and run its suite whole`,
        ),
      );
      continue;
    }
    const have = named.map((leg) => leg.shard as string);
    const total = Number(FRACTION.exec(have[0])![2]);
    const want = Array.from({ length: total }, (_shard, i) => `${i + 1}/${total}`);
    if (have.length !== want.length || want.some((shard, i) => shard !== have[i]))
      sentences.push(
        `the legs for ${key} in ${FILE} run shards ${JSON.stringify(have)}, which do not tile ${want.join(' … ')} in order: a shard no leg names is a part of that suite run by nobody, so give it a leg for each of ${want.join(' … ')}, or write no shard and run the suite whole`,
      );
    if (group.length !== named.length)
      sentences.push(
        `the legs for ${key} in ${FILE} are ${group.length}, of which ${named.length} name a shard: a leg beside the shards runs the whole suite again, so give every leg of that workspace and node a shard of its own, or none of them one`,
      );
  }
  if (sharded.size === 0) return sentences satisfies string[];
  for (const name of sharded) {
    const workspace = workspaces.find((each) => each.name === name);
    if (workspace === undefined) continue;
    if (workspace.test === undefined || !workspace.test.includes(SHARD_HOLE))
      sentences.push(
        `${workspace.name}'s legs in ${FILE} run shards of its suite and its test script cannot take one: write ${SHARD_HOLE} into that script — the fraction reaches the suite through the variable alone — or every shard runs the whole suite and the leg reports a half it never ran`,
      );
  }
  for (const run of suiteRuns(workflow)) {
    if (run.shard === undefined)
      sentences.push(
        `the ${LEGS} job's suite run under TZ=${String(run.zone)} in ${FILE} is not given ${SHARD_ENV}: ${SHARD_VALUE} in its env: without it the script's shard hole expands to nothing and every shard leg runs the whole suite`,
      );
    else if (run.shard !== SHARD_VALUE)
      sentences.push(
        `the ${LEGS} job's suite run under TZ=${String(run.zone)} in ${FILE} is given ${SHARD_ENV}: ${run.shard}, not ${SHARD_VALUE}: every leg would run that one shard, and the rest of each suite is run by nobody`,
      );
  }
  return sentences satisfies string[];
}

/**
 * A leg name that does not name the shard. Two halves of one workspace's suite on one node then read alike in the run's summary, and a
 * person reading a red `ci` cannot tell which half failed — nor the two apart in the timings this card was measured from.
 */
function nameDrift(workflow: Workflow) {
  if (!legs(workflow).some((leg) => leg.shard !== undefined)) return [] satisfies string[];
  const name = workflow.jobs[LEGS]?.name ?? '';
  return (
    name.includes(SHARD_VALUE)
      ? []
      : [
          `the ${LEGS} job's name in ${FILE} does not name ${SHARD_VALUE}: two shards of one workspace on one node then read alike in the run's summary, and a person cannot tell which half failed`,
        ]
  ) satisfies string[];
}

/**
 * A run of the suite that does not filter to the leg's own workspace. `legDrift` proves the matrix names every workspace; this proves the
 * leg runs the one it is named for, and without it twelve legs could run one package's suite while eleven of them report another's.
 */
function filterDrift(workflow: Workflow) {
  return (workflow.jobs[LEGS]?.steps ?? [])
    .filter((step) => step.run?.includes('turbo run test') === true && !readsOnly(flagReads(step.run, '--filter'), 'matrix.workspace'))
    .map(
      (step) =>
        `the ${LEGS} job's suite run under TZ=${String(step.env?.TZ)} in ${FILE} does not pass ${FILTERED}: every leg would run the same package's suite, and the legs report a workspace they never tested`,
    ) satisfies string[];
}

/**
 * A gate whose verdict is not one step reading `toJSON(needs)` out of the environment. The results are a fork's to shape on a pull
 * request, so they must reach the step's shell through `env` and never be interpolated into its command line.
 */
function verdictDrift(workflow: Workflow) {
  const steps = gateSteps(workflow);
  if (steps.length !== 1)
    return [
      `the ${GATE} job in ${FILE} has ${steps.length} steps that run a command, not one: give it the single step that reads the results out of env and fails unless each is success`,
    ] satisfies string[];
  const [step] = steps as [Step];
  const sentences: string[] = [];
  const givesResults = (value: string) => {
    const reads = readsOf(value);
    return reads !== undefined && reads.calls.join() === 'toJSON' && reads.contexts.join() === 'needs';
  };
  if (!Object.values(step.env ?? {}).some(givesResults))
    sentences.push(
      `the ${GATE} job's step in ${FILE} is not given ${RESULTS} in its env: without it the step reads no result, and the ${GATE} context says nothing about the jobs it needs`,
    );
  if ((step.run ?? '').includes('${{'))
    sentences.push(
      `the ${GATE} job's step in ${FILE} interpolates an expression into its run: on a pull request a fork shapes what needs holds, so pass it through env and read it as a shell variable instead`,
    );
  return sentences satisfies string[];
}

/** Whether `value` is the one expression that cancels a branch's superseded run and spares every run of main, as the owner chose. */
const sparesMain = (value: unknown) => {
  const reads = readsOf(value);
  return (
    reads !== undefined &&
    reads.contexts.join() === 'github.ref' &&
    reads.literals.join() === 'refs/heads/main' &&
    reads.operators.join() === '!=' &&
    reads.calls.length === 0
  );
};

/** A `cancel-in-progress` that does not spare main: `true` cancels a landing's run, and anything else cancels nothing or is unreadable. */
function cancelDrift(workflow: Workflow) {
  const value = workflow.concurrency?.['cancel-in-progress'];
  return (
    sparesMain(value)
      ? []
      : [
          `concurrency.cancel-in-progress in ${FILE} reads ${String(value)}: write it ${SPARED} so a branch's superseded run is cancelled and every push to main keeps its own run, since the ${GATE} gate reads a cancelled job as a failure and a landing that was never tested would report red`,
        ]
  ) satisfies string[];
}

/**
 * The value of an Actions expression body under `github`, read as Actions reads it: string literals, `github.<name>` contexts, `==` and
 * `!=` (case-insensitive, as Actions compares strings), `&&` and `||` (each giving back one of its operands) and parentheses.
 * `undefined` where the body holds anything else, so a group the clause cannot evaluate is drift rather than a pass.
 */
export function evaluate(body: string, github: Record<string, string>) {
  const tokens = [...body.matchAll(/\s*('(?:[^']|'')*'|[A-Za-z_][\w.-]*|==|!=|&&|\|\||\(|\)|\S)/g)].map(([, token]) => token);
  let at = 0;
  const truthy = (value: string | boolean) => value !== '' && value !== false;
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  const primary = (): string | boolean | undefined => {
    const token = tokens[at++];
    if (token === undefined) return undefined;
    if (token === '(') {
      const inner = or();
      return tokens[at++] === ')' ? inner : undefined;
    }
    if (token.startsWith("'")) return token.slice(1, -1).replaceAll("''", "'");
    if (token === 'true' || token === 'false') return token === 'true';
    const name = /^github\.([\w-]+)$/.exec(token)?.[1];
    return name !== undefined && name in github ? github[name] : undefined;
  };
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  const equality = (): string | boolean | undefined => {
    const left = primary();
    if (tokens[at] !== '==' && tokens[at] !== '!=') return left;
    const operator = tokens[at++];
    const right = primary();
    if (left === undefined || right === undefined) return undefined;
    const same = String(left).toLowerCase() === String(right).toLowerCase();
    return operator === '==' ? same : !same;
  };
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  const and = (): string | boolean | undefined => {
    let left = equality();
    while (tokens[at] === '&&') {
      at++;
      const right = equality();
      if (left === undefined || right === undefined) return undefined;
      left = truthy(left) ? right : left;
    }
    return left;
  };
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  const or = (): string | boolean | undefined => {
    let left = and();
    while (tokens[at] === '||') {
      at++;
      const right = and();
      if (left === undefined || right === undefined) return undefined;
      left = truthy(left) ? left : right;
    }
    return left;
  };
  const value = or();
  return (at === tokens.length ? value : undefined) satisfies string | boolean | undefined;
}

/** The concurrency group `group` names for a run of `ref` at `sha`, or `undefined` where an expression in it cannot be evaluated. */
export function groupOf(group: string, ref: string, sha: string) {
  let unreadable = false;
  const named = group.replace(/\$\{\{([^}]*)\}\}/g, (_, body: string) => {
    const value = evaluate(body, { ref, sha });
    if (value === undefined) unreadable = true;
    return String(value);
  });
  return (unreadable ? undefined : named) satisfies string | undefined;
}

/** Two commits and the refs the clause runs the group for: main's push, and a branch's pull request. */
const MAIN_REF = 'refs/heads/main';
const BRANCH_REF = 'refs/pull/1/merge';
const GROUP_REFS = ['refs/heads/gh-readonly-queue/main/pr-1-1ae76136', 'refs/heads/gh-readonly-queue/main/pr-2-4d2da905'] as const;
const SHAS = ['1ae76136c0000000000000000000000000000000', '4d2da905e0000000000000000000000000000000'] as const;

/**
 * A concurrency group that does not give each push to main a group of its own while a branch's runs share one. GitHub keeps one run
 * pending per group and cancels the older pending one whatever `cancel-in-progress` says, so a group main's pushes share cancels a
 * landing's run before it starts; a branch's group that names the commit would never cancel a superseded run.
 */
export function groupDrift(workflow: Workflow) {
  const group = workflow.concurrency?.group ?? '';
  const [first, second] = SHAS;
  const main = SHAS.map((sha) => groupOf(group, MAIN_REF, sha));
  const branch = SHAS.map((sha) => groupOf(group, BRANCH_REF, sha));
  if ([...main, ...branch].includes(undefined))
    return [
      `concurrency.group in ${FILE} reads ${group}, which this guard cannot evaluate: write it from github.ref and github.sha alone, with ==, !=, && and ||, such as ci-\${{ github.ref == '${MAIN_REF}' && github.sha || github.ref }}`,
    ] satisfies string[];
  const drift: string[] = [];
  if (main[0] === main[1] || !main[0]?.includes(first) || !main[1]?.includes(second))
    drift.push(
      `concurrency.group in ${FILE} gives two pushes to main the group ${main[0]} and ${main[1]}: name the commit (github.sha) in main's group, since GitHub cancels a group's older pending run whatever cancel-in-progress says and the ${GATE} gate would read a landing that was never tested as red`,
    );
  if (branch[0] !== branch[1] || branch.some((name) => name?.includes(first) || name?.includes(second)))
    drift.push(
      `concurrency.group in ${FILE} gives two pushes to one branch the group ${branch[0]} and ${branch[1]}: leave the commit out of a branch's group, so its superseded run is cancelled`,
    );
  const groups = GROUP_REFS.map((ref, i) => groupOf(group, ref, SHAS[i] ?? ''));
  if (groups[0] === groups[1] || groups.some((name) => name === groupOf(group, MAIN_REF, first)))
    drift.push(
      `concurrency.group in ${FILE} gives two merge groups the group ${groups[0]} and ${groups[1]}, or one main's: give each its own, from github.ref, so a run of one merge group never cancels another's`,
    );
  return drift satisfies string[];
}

/** The expression the shard's run must be given its shard by: the leg's own, never a literal, or every leg would run shard 1. */
const SHARD_FLAG = '--shard ${{ matrix.shard }}';

/** The expression the shard count must be written as: read back off the matrix, so the count is written once, in the matrix itself. */
const OF_FLAG = '--of ${{ strategy.job-total }}';

/** The pages the e2e has, read off its own NAMES: a name a line, the blank lines left out. */
const readPages = () =>
  fs
    .readFileSync(path.join(ROOT, 'apps', 'web', 'test', 'e2e', 'pages', NAMES_FILE), 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean) satisfies string[];

/** Where the e2e says which pages there are, relative to the repository, as the sentences that refuse a shard count name it. */
const NAMES_FILE = 'NAMES';
const NAMES_PATH = 'apps/web/test/e2e/pages/NAMES';

/** The shards the e2e job's matrix names, as YAML read them. */
const shardLegs = (workflow: Workflow) => (workflow.jobs[E2E]?.strategy?.matrix?.shard ?? []) satisfies unknown[];

/**
 * A shard matrix that is not 1..n contiguous, a run that does not take its shard off the leg or its count off the matrix, and more shards
 * than the e2e has pages. The first is the invisible one: shards [1, 2, 4] of `strategy.job-total` 3 run shard 4 of 3, which the runner
 * refuses, while shard 3's pages are visited by nobody — and a literal `--of 4` beside three legs would leave a quarter of the pages
 * unvisited, green.
 */
function shardDrift(workflow: Workflow, pages: readonly string[]) {
  const shards = shardLegs(workflow);
  const sentences: string[] = [];
  const wanted = Array.from({ length: shards.length || 4 }, (_shard, i) => i + 1);
  if (!shards.length || shards.some((shard, i) => shard !== wanted[i]))
    sentences.push(
      `the ${E2E} job's matrix.shard in ${FILE} reads ${JSON.stringify(shards)}, not 1 to ${wanted.length} in order: write it [${wanted.join(', ')}], since the run takes its count off strategy.job-total and a shard outside 1..n visits nothing while another's pages are visited by nobody`,
    );
  const run = shardRunStep(workflow)?.run;
  if (run === undefined)
    sentences.push(
      `the ${E2E} job in ${FILE} has no step that runs \`${E2E_COMMAND}\`: give it one passing ${SHARD_FLAG} ${OF_FLAG}, or the job reports green having visited no page`,
    );
  else
    for (const [flag, name, context] of [
      [SHARD_FLAG, '--shard', 'matrix.shard'],
      [OF_FLAG, '--of', 'strategy.job-total'],
    ] as const)
      if (!readsOnly(flagReads(run, name), context))
        sentences.push(
          `the ${E2E} job's run of \`${E2E_COMMAND}\` in ${FILE} does not pass ${flag}: write it \`${E2E_COMMAND} -- ${SHARD_FLAG} ${OF_FLAG}\`, or the shards visit the wrong pages — every leg the same one, or a count adrift from the legs, and the pages of a shard nobody runs are never visited`,
        );
  if (shards.length > pages.length)
    sentences.push(
      `the ${E2E} job's matrix.shard in ${FILE} names ${shards.length} shards and ${NAMES_PATH} names ${pages.length} pages: a shard of them would visit nothing, so cut the matrix to ${pages.length} shards at most`,
    );
  return sentences satisfies string[];
}

/** The look job's step that runs the e2e. */
const lookRunStep = (workflow: Workflow) =>
  runSteps(workflow, LOOK).find((step) => step.run?.includes(E2E_COMMAND) === true) satisfies Step | undefined;

/**
 * A look job that is not there or runs other than the look's tests alone, and a shard that runs them too. The look's tests run once per
 * push: in every shard they ran four times, each file with its own Chromium, and nowhere they would run not at all.
 */
function lookDrift(workflow: Workflow) {
  const command = `${E2E_COMMAND} -- ${LOOK_FLAG}`;
  if (workflow.jobs[LOOK] === undefined)
    return [
      `${FILE} has no ${LOOK} job: add one that runs \`${command}\`, or nothing in CI runs the look's browser tests, which the shards do not`,
    ] satisfies string[];
  const sentences: string[] = [];
  const run = lookRunStep(workflow)?.run ?? '';
  const words = run.split(/\s+/);
  if (!run.includes(command) || words.includes('--shard') || words.includes('--pages'))
    sentences.push(
      `the ${LOOK} job in ${FILE} does not run \`${command}\` alone: write its step \`${command}\`, with no --shard or --pages, so it runs every look test and no page`,
    );
  if ((shardRunStep(workflow)?.run ?? '').split(/\s+/).includes(LOOK_FLAG))
    sentences.push(
      `the ${E2E} job's run of \`${E2E_COMMAND}\` in ${FILE} passes ${LOOK_FLAG}: take it off, since the ${LOOK} job runs the look's tests once and every shard would run them again`,
    );
  return sentences satisfies string[];
}

/** The stories job's step that runs them. */
const storiesRunStep = (workflow: Workflow) =>
  runSteps(workflow, STORIES).find((step) => step.run?.includes(STORIES_COMMAND) === true) satisfies Step | undefined;

/**
 * A stories job that is not there, or runs other than every story from the board's folder: a file named runs only that file, and
 * `--update` draws the pictures that differ, so a job given one would pass every picture it was meant to compare.
 */
function storiesDrift(workflow: Workflow) {
  if (workflow.jobs[STORIES] === undefined)
    return [
      `${FILE} has no ${STORIES} job: add one that runs \`${STORIES_COMMAND}\` from ${STORIES_FOLDER}, or nothing in CI runs the stories, which the ${LOOK} job does not`,
    ] satisfies string[];
  const step = storiesRunStep(workflow);
  if (step?.run?.trim() !== STORIES_COMMAND || step['working-directory'] !== STORIES_FOLDER)
    return [
      `the ${STORIES} job in ${FILE} does not run \`${STORIES_COMMAND}\` alone: write its step \`${STORIES_COMMAND}\`, with working-directory: ${STORIES_FOLDER} and no file and no --update, so it compares every story`,
    ] satisfies string[];
  return [] satisfies string[];
}

/** Where Playwright keeps the browsers it downloads, the one path the e2e job may cache. */
const BROWSERS = '~/.cache/ms-playwright';

/** The lockfile's entry whose version names the browsers a run downloads, which the cache's key must be read off. */
const PLAYWRIGHT_PIN = 'node_modules/playwright';

/** The step of the e2e job that installs Chromium. */
const installStep = (steps: Step[]) => steps.find((step) => step.run?.includes('playwright install') === true) satisfies Step | undefined;

/**
 * An e2e job whose browsers are not restored from a cache keyed on the Playwright the lockfile pins, or that installs them on a hit.
 * The install's `--with-deps` runs apt, which stalled shards for ten minutes on cache hits of a key the lockfile's hash made. And the
 * cache holds the browsers alone: a build or a page's result restored from one would be a verdict nothing in the run decided.
 */
function browserDrift(workflow: Workflow, job: string) {
  const steps = workflow.jobs[job]?.steps ?? [];
  const caches = steps.filter((step) => step.uses?.startsWith('actions/cache@') === true);
  const cache = caches[0];
  if (caches.length !== 1 || cache === undefined || cache.with?.path !== BROWSERS)
    return [
      `the ${job} job in ${FILE} does not cache ${BROWSERS} alone: give it one actions/cache step whose path is ${BROWSERS}, so Chromium is restored rather than installed, and cache nothing else, so no verdict is read from a cache`,
    ] satisfies string[];
  const sentences: string[] = [];
  const keyed = /^\$\{\{ steps\.([\w-]+)\.outputs\.key \}\}$/.exec(String(cache.with.key ?? ''));
  const reader = steps.findIndex((step) => keyed !== null && step.id === keyed[1]);
  const read = steps[reader]?.run ?? '';
  if (reader === -1 || reader > steps.indexOf(cache) || !read.includes('package-lock.json') || !read.includes(PLAYWRIGHT_PIN))
    sentences.push(
      `the browsers' cache of the ${job} job in ${FILE} is not keyed on the version of ${PLAYWRIGHT_PIN} in package-lock.json: key it on \${{ steps.<id>.outputs.key }} of a step before it that reads that version, so a lockfile change that moves no Playwright keeps the browsers`,
    );
  if (cache.with['restore-keys'] !== undefined)
    sentences.push(
      `the browsers' cache of the ${job} job in ${FILE} has restore-keys: take them off, since a near miss holds another Playwright's builds, which the install downloads past and the save then carries too`,
    );
  const install = installStep(steps);
  const hit = `${DUE_IF} && (steps.${cache.id ?? '<id>'}.outputs.cache-hit != 'true')`;
  if (install === undefined || cache.id === undefined || install.if !== hit || steps.indexOf(install) < steps.indexOf(cache))
    sentences.push(
      `the ${job} job in ${FILE} does not install Chromium on a cache miss alone: give the cache step an id and the install, after it, if: ${hit}, or every shard runs apt on a hit`,
    );
  return sentences satisfies string[];
}

/** The two commands the build job must run, and what each writes, as the sentence that refuses its absence names it. */
const BUILT: { command: string; writes: string }[] = [
  { command: 'npm run build', writes: 'apps/web/src/routeTree.gen.ts' },
  { command: 'npm run theme:generate', writes: 'packages/ui/theme/' },
];

/**
 * A build job that is not there, does not run a generator, or whose staleness step does not name a generated path — and a `GENERATED`
 * path this repository does not have, which would make the step guard nothing while reading as though it guarded everything.
 */
function buildDrift(workflow: Workflow, generated: readonly string[] = GENERATED) {
  const sentences = generated
    .filter((generated) => !fs.existsSync(path.join(ROOT, generated)))
    .map(
      (path_) =>
        `GENERATED in ci-workflow.ts names ${path_}, which this repository does not have: a step that diffs a path that is not there refuses nothing, so write the path the generator writes, or take it off the list`,
    );
  if (workflow.jobs[BUILD] === undefined)
    return [
      ...sentences,
      `${FILE} has no ${BUILD} job: add the job that runs ${BUILT.map((built) => `\`${built.command}\``).join(' and ')} and then refuses a diff of ${generated.join(' and ')}, or a generated file committed stale passes CI and fails a person's check`,
    ] satisfies string[];
  const runs = runSteps(workflow, BUILD)
    .filter((step) => step.id !== STALE_STEP)
    .map((step) => step.run ?? '')
    .join('\n');
  sentences.push(
    ...BUILT.filter((built) => !runs.includes(built.command)).map(
      (built) =>
        `the ${BUILD} job in ${FILE} does not run \`${built.command}\`: it is what writes ${built.writes}, so without it the staleness step reads the committed bytes against themselves and refuses nothing`,
    ),
  );
  const stale = staleStep(workflow)?.run;
  if (stale === undefined)
    sentences.push(
      `the ${BUILD} job in ${FILE} has no step with id: ${STALE_STEP}: give it the step that refuses a diff of ${generated.join(' and ')} by name, with that id, which ci-build.boundary.test.ts runs as GitHub runs it`,
    );
  else
    sentences.push(
      ...generated
        .filter((path_) => !stale.includes(path_))
        .map(
          (path_) =>
            `the ${BUILD} job's ${STALE_STEP} step in ${FILE} does not name ${path_}: a generator rewrites it, so add it to the paths the step diffs, or a stale ${path_} reports green`,
        ),
    );
  return sentences satisfies string[];
}

/** The action that brings a job another's files, by the prefix that matches it at any major tag. */
const DOWNLOAD = 'actions/download-artifact';

/** The first step of `steps` that takes `action` for the board, by the artifact's name. */
const boardAt = (steps: readonly Step[], action: string) =>
  steps.findIndex((step) => step.uses?.startsWith(`${action}@`) === true && step.with?.name === BOARD.name);

/**
 * A board the shards would not take from the build job, or could not trust: a build job that does not build, stamp and upload it in that
 * order, whole, its hidden stamp included, and shards that do not download it where the e2e serves it from, before they visit a page, or
 * that do not say `BUILT_FLAG`, without which a shard handed no board builds one again, green. That the shards wait for the build job is
 * `standDrift`'s.
 */
function boardDrift(workflow: Workflow) {
  const sentences: string[] = [];
  const made = workflow.jobs[BUILD]?.steps ?? [];
  const built = made.findIndex((step) => step.run?.trim() === BUILD_COMMAND);
  const stamped = made.findIndex((step) => step.run?.trim() === STAMP_COMMAND);
  const up = boardAt(made, UPLOAD);
  if (built < 0 || stamped < built)
    sentences.push(
      `the ${BUILD} job in ${FILE} does not run \`${STAMP_COMMAND}\` after \`${BUILD_COMMAND}\`: put it straight after, since a build empties dist/ and the stamp with it, and the shards refuse a board with none`,
    );
  const kept = { name: BOARD.name, path: BOARD.path, 'include-hidden-files': true, 'if-no-files-found': 'error' };
  if (up < 0 || up < stamped || Object.entries(kept).some(([key, value]) => made[up].with?.[key] !== value))
    sentences.push(
      `the ${BUILD} job in ${FILE} does not hand on the stamped board: after \`${STAMP_COMMAND}\`, give it a step that takes ${UPLOAD} with ${JSON.stringify(kept)}, the stamp being a hidden file`,
    );
  const visited = workflow.jobs[E2E]?.steps ?? [];
  const run = visited.findIndex((step) => step.run?.includes(E2E_COMMAND) === true);
  const down = boardAt(visited, DOWNLOAD);
  if (down < 0 || down > run || visited[down].with?.path !== BOARD.path)
    sentences.push(
      `the ${E2E} job in ${FILE} does not take the board before it visits its pages: give it a step that takes ${DOWNLOAD} with name: ${BOARD.name} and path: ${BOARD.path}, where the e2e serves it from`,
    );
  if (!(visited[run]?.run ?? '').split(/\s+/).includes(BUILT_FLAG))
    sentences.push(
      `the ${E2E} job's run of \`${E2E_COMMAND}\` in ${FILE} does not pass ${BUILT_FLAG}: add it, or a shard whose board is not its commit's builds one of its own and says nothing`,
    );
  return sentences satisfies string[];
}

/** Where the runtime writes its deliberate stub secrets, the one file the scan's allowlist may name. */
const STUBS = 'packages/agent-runtime/test/remote-agent.test.ts';

/**
 * A stub secret of that file: a word, four hex digits and SECRET, which is how the runtime's test writes a token nobody can use. A bare
 * `'SECRET'` is not one — gitleaks flags a string by its entropy, and that has none.
 */
const stubSecrets = () =>
  [...fs.readFileSync(path.join(ROOT, STUBS), 'utf8').matchAll(/'([a-z]+-[\da-f]{4}-SECRET[^'\n]*)'/g)].map(
    (found) => found[1],
  ) satisfies string[];

/** What the scan is configured by, or an empty string where the file is not there, which is a drift of its own. */
const readConfig = () => {
  const file = path.join(ROOT, SCAN_CONFIG);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
};

/**
 * What the one allowlist of `SCAN_CONFIG` names, read off its own text: the files it is scoped to, and the shapes it allows in them.
 * Each array is read greedily to the last bracket of its line, since a regex of its own holds brackets and a lazy or negated class
 * would end the array inside one.
 */
function readAllowlist(text: string) {
  const listed = (key: string) => {
    const array = new RegExp(`^${key} = \\[(.*)\\]$`, 'm').exec(text)?.[1] ?? '';
    return [...array.matchAll(/'([^']*)'/g)].map((found) => found[1]) satisfies string[];
  };
  return { paths: listed('paths'), regexes: listed('regexes') } satisfies { paths: string[]; regexes: string[] };
}

/** The one gitleaks rule the allowlist is scoped to: the rule that flags the stub secrets, by their entropy. */
const RULE = 'generic-api-key';

/** Each table of `SCAN_CONFIG` in order, by its header, with the key lines under it, the comments left out. */
const blocks = (text: string) => {
  const found: { header: string; lines: string[] }[] = [];
  for (const line of text.split('\n').map((line) => line.trim())) {
    if (line === '' || line.startsWith('#')) continue;
    const header = /^\[\[?([\w.]+)\]\]?$/.exec(line);
    if (header !== null) found.push({ header: header[1], lines: [] });
    else if (found.length > 0) found[found.length - 1].lines.push(line);
  }
  return found satisfies { header: string; lines: string[] }[];
};

/**
 * How the one allowlist is nested and joined, which is what no reading of this file can tell and what went wrong: a top-level
 * `[[allowlists]]` is global, and a global allowlist's `paths` entry skips the whole file whatever its `condition`, so the file allows
 * every secret in `STUBS` while its own comment says it allows two shapes. Nested under a `[[rules]]` block naming the rule it is
 * scoped to that rule alone — and because gitleaks appends an allowlist array and replaces every other attribute, the block must carry
 * its `id` and nothing else, or the default rule is replaced by one that detects nothing.
 *
 * `condition` is the same failure one key lower, and the default is the wrong one: without `condition = "AND"` a rule allowlist joins
 * its criteria with OR, so `paths` alone allows a finding and `regexes` alone does too — the whole file allowed for that rule, and a
 * stub's shape allowed anywhere in the repository. The file would read exactly as it does now.
 */
function formDrift(text: string) {
  const found = blocks(text);
  if (found.some((block) => block.header === 'allowlists'))
    return [
      `${SCAN_CONFIG} holds a top-level [[allowlists]]: a global allowlist's paths entry skips the whole file whatever its condition, so every secret in ${STUBS} is allowed and a real one pasted in beside the stubs goes through. Nest it instead as [[rules.allowlists]] under a [[rules]] block carrying id = "${RULE}", which scopes it to that one rule`,
    ] satisfies string[];
  const rules = found.filter((block) => block.header === 'rules');
  const rule = rules.find((block) => block.lines.includes(`id = "${RULE}"`));
  if (rules.length !== 1 || rule === undefined || found.filter((block) => block.header === 'rules.allowlists').length !== 1)
    return [
      `${SCAN_CONFIG} does not nest one [[rules.allowlists]] under one [[rules]] block carrying id = "${RULE}": write it that way, or the allowlist is global and skips every secret in the file its paths names rather than the two shapes it lists`,
    ] satisfies string[];
  if (found.find((block) => block.header === 'rules.allowlists')?.lines.includes('condition = "AND"') !== true)
    return [
      `${SCAN_CONFIG}'s [[rules.allowlists]] does not carry condition = "AND": a rule allowlist joins its criteria with OR by default, so paths alone allows a finding and regexes alone allows one too — every generic key in ${STUBS} allowed, and a stub's shape allowed anywhere in the repository. Write condition = "AND", which allows a finding only where its path and its shape both match`,
    ] satisfies string[];
  return rule.lines
    .map((line) => /^([\w-]+)\s*=/.exec(line)?.[1])
    .filter((key) => key !== undefined && key !== 'id')
    .map(
      (key) =>
        `${SCAN_CONFIG}'s [[rules]] block carries ${key} beside its id: gitleaks appends an allowlist array but replaces every other attribute of a rule, so the default ${RULE} rule becomes one that detects nothing and the scan goes blind to every generic key in the repository. Take ${key} out, leaving the id and the [[rules.allowlists]] block under it`,
    ) satisfies string[];
}

/**
 * An allowlist that has drifted from the file it was written for. Both ways are invisible: a shape no longer matched turns the scan red
 * on a stub nobody can use, and an unanchored shape allows a real secret that happens to hold one — the whole job reporting green over
 * a leak.
 */
function allowDrift(text: string, stubs: readonly string[]) {
  if (text === '') return [] satisfies string[];
  const form = formDrift(text);
  if (form.length > 0) return form satisfies string[];
  const { paths, regexes } = readAllowlist(text);
  const sentences: string[] = [];
  if (paths.length !== 1 || !paths[0].includes(STUBS.replaceAll('.', '\\.')))
    sentences.push(
      `the allowlist in ${SCAN_CONFIG} is scoped to ${JSON.stringify(paths)}, not to ${STUBS} alone: it is the one file of this repository that may hold a stub secret, so scope the allowlist to it with paths = ['${STUBS.replaceAll('.', '\\.')}$'] and nothing wider`,
    );
  return [
    ...sentences,
    ...regexes
      .filter((regex) => !(regex.startsWith('^') && regex.endsWith('$')))
      .map(
        (regex) =>
          `the allowlist in ${SCAN_CONFIG} holds ${regex}, anchored at neither end: write it ^${regex}$, or a real secret that happens to hold a stub's shape is allowed along with it`,
      ),
    ...stubs
      .filter((stub) => !regexes.some((regex) => new RegExp(regex).test(stub)))
      .map(
        (stub) =>
          `${STUBS} writes the stub secret ${stub}, which no regex in ${SCAN_CONFIG} matches: add its shape to the allowlist, anchored at both ends, or the ${SCAN} job refuses every push over a secret nobody can use`,
      ),
  ] satisfies string[];
}

/** The flags the scan must carry: the range of new commits, the redaction a public log needs, and the allowlist above. */
const SCAN_FLAGS = ['--log-opts', '--redact', '--exit-code 2', `--config ${SCAN_CONFIG}`];

/** A download URL that pins the version it takes, through the step's own env, rather than a tag that floats to the latest release. */
const PINNED = /gitleaks\/releases\/download\/v\$\{VERSION\}\//;

/**
 * A scan job that is not there, takes its binary unpinned or unchecked, or scans without its allowlist or over the whole history. The
 * history its range needs is `checkoutDrift`'s.
 */
function scanDrift(workflow: Workflow, config: string) {
  const job = workflow.jobs[SCAN];
  if (job === undefined)
    return [
      `${FILE} has no ${SCAN} job: add the job that downloads gitleaks at a pinned version, checks it against that release's sha256 and scans the push's new commits with --config ${SCAN_CONFIG}, or a secret committed to a public repository is noticed by nobody`,
    ] satisfies string[];
  const sentences: string[] = [];
  if (config === '')
    sentences.push(
      `${SCAN_CONFIG} is not in this repository, so the ${SCAN} job scans with gitleaks' own rules alone: write it, allowing the stub secrets of ${STUBS} and nothing else, or every push is refused over them`,
    );
  const runs = runSteps(workflow, SCAN)
    .map((step) => `${step.run ?? ''}\n${Object.values(step.env ?? {}).join('\n')}`)
    .join('\n');
  if (!PINNED.test(runs))
    sentences.push(
      `the ${SCAN} job in ${FILE} does not download gitleaks from a release pinned by \${VERSION}: write the URL .../releases/download/v\${VERSION}/..., with the version in the step's env, or a release that moves under it moves what CI refuses`,
    );
  if (!runs.includes('sha256sum --check') || !/[\da-f]{64}/.test(runs))
    sentences.push(
      `the ${SCAN} job in ${FILE} does not check the download against a sha256: give the step env SHA256 with the 64-digit hash from that release's gitleaks_<version>_checksums.txt and pipe it to \`sha256sum --check --strict -\`, or a third party's bytes run here unverified`,
    );
  if (scanStep(workflow) === undefined)
    sentences.push(
      `the ${SCAN} job in ${FILE} has no step with id: ${SCAN_STEP}: give that id to the step that scans the push's new commits, which ci-scan.boundary.test.ts runs as GitHub runs it`,
    );
  if (allowlistStep(workflow) === undefined)
    sentences.push(
      `the ${SCAN} job in ${FILE} has no step with id: ${ALLOWLIST_STEP}: add back, with that id, the step that scans a fixture with the pinned binary, with ${SCAN_CONFIG} and without it, and refuses unless the stub shapes are allowed at their one path and nothing else is. It is the only thing that proves what ${SCAN_CONFIG} allows, since a configuration's meaning is not in its text`,
    );
  sentences.push(
    ...SCAN_FLAGS.filter((flag) => !runs.includes(flag)).map(
      (flag) =>
        `the ${SCAN} job's scan in ${FILE} does not pass ${flag}: add it to the gitleaks command, or the scan reads the whole history instead of this push's commits, allows what ${SCAN_CONFIG} says it allows, or prints a found secret into a public run's log`,
    ),
  );
  return sentences satisfies string[];
}

/**
 * A guards job that would not run the guards' suite when it is due, or would skip the whole of CI when it is not. The job runs every
 * event and its suite step alone is conditioned on the due step's answer: a skipped step leaves the job `success`, so the gate's
 * whitelist stands, where a workflow-level `paths:` skips every job and the gate's required context never reports. Its absence from the
 * gate's needs is `gateDrift`'s, which refuses any job the gate does not need, and its checkout `checkoutDrift`'s.
 */
function guardsDrift(workflow: Workflow) {
  const job = workflow.jobs[OWN_JOB.job];
  const sentences: string[] = [];
  for (const [event, trigger] of Object.entries(workflow.on ?? {}))
    for (const key of ['paths', 'paths-ignore'] as const)
      if (trigger?.[key] !== undefined)
        sentences.push(
          `${FILE}'s ${event} trigger carries ${key}: an event it filters out runs no job, and the ${GATE} context branch protection requires never reports. Take it off, and leave the guards' suite step's if: ${DUE_IF} to skip that one suite`,
        );
  if (job === undefined)
    return [
      ...sentences,
      `${FILE} has no ${OWN_JOB.job} job: add the job that runs \`${dueCommand(OWN_JOB.job)}\` as step id ${DUE_STEP} and then the ${OWN_JOB.name} suite under if: ${DUE_IF}, or the ${OWN_JOB.folder} workspace's suite runs in no CI at all`,
    ] satisfies string[];
  const steps = job.steps ?? [];
  const due = steps.find((step) => step.id === DUE_STEP);
  if (due?.run?.trim() !== dueCommand(OWN_JOB.job))
    sentences.push(
      `the ${OWN_JOB.job} job in ${FILE} has no step id ${DUE_STEP} that runs \`${dueCommand(OWN_JOB.job)}\`: give the step that id and that command, since the suite step's if: reads its output and nothing else decides when the suite is due`,
    );
  const suite = steps.find((step) => step.run?.includes('turbo run test') === true && step.run.includes(`--filter=${OWN_JOB.name}`));
  if (suite === undefined)
    sentences.push(
      `the ${OWN_JOB.job} job in ${FILE} does not run \`npx turbo run test --force --filter=${OWN_JOB.name}\`: add that step under if: ${DUE_IF}, or the job reports green having run no suite`,
    );
  else if (suite.if !== DUE_IF)
    sentences.push(
      `the ${OWN_JOB.job} job's suite step in ${FILE} is conditioned on ${suite.if === undefined ? 'nothing' : `if: ${suite.if}`}: write if: ${DUE_IF}, so the suite runs exactly when ${dueCommand(OWN_JOB.job)} says the event touched what the guards read`,
    );
  return sentences satisfies string[];
}

/** The id of a job's first checkout, whose outcome the second try reads. */
const CHECKOUT_STEP = 'checkout';

/** The condition the second try runs under: the first failed, or was cut at its bound. */
const CHECKOUT_FAILED = `steps.${CHECKOUT_STEP}.outcome == 'failure'`;

/**
 * Git's depth with no end: the action then fetches the commit under test and what it descends from, where `0` asks it
 * for every branch and tag and its default for the commit alone, in which no range's first end resolves.
 */
const ANCESTRY = 2147483647;

/** The filter that leaves out the files of older commits, which git fetches where a step asks for one. */
const NO_OLD_FILES = 'blob:none';

/** The jobs that read the files of older commits, each with the filter it takes: the scan none, the legs one on all but the templates'. */
const READS_OLD_FILES: Readonly<Record<string, string | undefined>> = {
  [SCAN]: undefined,
  [LEGS]: `\${{ matrix.workspace != 'templates' && '${NO_OLD_FILES}' || '' }}`,
};

/**
 * A job but the gate that does not begin by checking out the commit under test with what it descends from alone, or does not try a second
 * time where the first try failed. The first try is allowed to fail and the second is not, so the second alone decides; both fetch the
 * same, and both bounds fit in the job's, or a stall in the first leaves the second no time.
 */
function checkoutDrift(workflow: Workflow) {
  return Object.entries(workflow.jobs).flatMap(([name, job]) => {
    if (name === GATE) return [];
    const [first, second] = job.steps ?? [];
    const isCheckout = (step: Step | undefined) => step?.uses?.startsWith('actions/checkout@') === true;
    const sentences: string[] = [];
    if (!isCheckout(first) || first.id !== CHECKOUT_STEP || first.if !== undefined || first['continue-on-error'] !== true)
      sentences.push(
        `the ${name} job's first step in ${FILE} is not a checkout with id: ${CHECKOUT_STEP} and continue-on-error: true: write it so, or a fetch that stalls fails the job with no second try`,
      );
    if (!isCheckout(second) || second.if !== CHECKOUT_FAILED || second['continue-on-error'] !== undefined)
      sentences.push(
        `the ${name} job's second step in ${FILE} is not a checkout under if: ${CHECKOUT_FAILED} with no continue-on-error: add it, so a failed checkout is tried once more and the job fails where that fails too`,
      );
    const filter = name in READS_OLD_FILES ? READS_OLD_FILES[name] : NO_OLD_FILES;
    const wanted = { 'fetch-depth': ANCESTRY, ...(filter === undefined ? {} : { filter }) };
    for (const [nth, step] of [
      ['first', first],
      ['second', second],
    ] as const)
      if (isCheckout(step) && !isDeepStrictEqual(step.with, wanted))
        sentences.push(
          `the ${name} job's ${nth} checkout in ${FILE} is given ${JSON.stringify(step.with ?? {})}: give it ${JSON.stringify(wanted)}, so it fetches the commit and what it descends from, which the job's range needs, and no other branch or tag`,
        );
    const both = Number(first?.['timeout-minutes']) + Number(second?.['timeout-minutes']);
    if (both >= Number(job['timeout-minutes']))
      sentences.push(
        `the ${name} job's two checkouts in ${FILE} are bounded at ${both} minutes together, not under its job's ${String(job['timeout-minutes'])}: raise the job's bound, or a first try that stalls leaves the second no time`,
      );
    return sentences;
  }) satisfies string[];
}

/** What the due step's env reads each sha from, as the gitleaks scan reads them: through env, never interpolated into a command. */
const DUE_ENV: Readonly<Record<string, string>> = {
  BASE: '${{ github.event.pull_request.base.sha }}',
  HEAD_SHA: '${{ github.event.pull_request.head.sha }}',
  GROUP_BASE: '${{ github.event.merge_group.base_sha }}',
  GROUP_HEAD: '${{ github.event.merge_group.head_sha }}',
  BEFORE: '${{ github.event.before }}',
};

/** The one status condition a step after the due step may carry instead of the due condition: a failure's upload. */
const ON_FAILURE = 'failure()';

/**
 * Whether a step after the due step runs only where the job is due: `if:` the due condition alone, or `<due condition> && (<rest>)`
 * whose parenthesis closes at the end, so no `||` in the rest can reach past it, or `failure()` alone, which no job that ran nothing
 * meets. Parentheses inside a quoted literal are not counted.
 */
const dueConditioned = (condition: string | undefined) => {
  if (condition === DUE_IF || condition === ON_FAILURE) return true;
  const head = `${DUE_IF} && (`;
  if (condition === undefined || !condition.startsWith(head)) return false;
  const rest = condition.slice(head.length);
  let depth = 1;
  let quoted = false;
  for (let i = 0; i < rest.length; i += 1) {
    const char = rest[i];
    if (char === "'") quoted = !quoted;
    else if (!quoted && char === '(') depth += 1;
    else if (!quoted && char === ')') {
      depth -= 1;
      if (depth === 0) return i === rest.length - 1;
    }
  }
  return false;
};

/** Whether `name` is a job of work: one that runs only where it is due, and only where the run does not stand, or names it. */
const isWork = (name: string) => name !== GATE && name !== STAND && !ALWAYS.includes(name);

/** The job that installs clean from the lockfile wherever it starts, restoring nothing, so a broken lockfile is red whatever is kept. */
const CLEAN = 'check';

/** What an install is made by. */
const INSTALL = 'npm ci';

/** Whether a step's script runs `INSTALL`, whatever flags or commands stand beside it. */
const installs = (step: Step) => /(?:^|[\s;&|(])npm ci(?![\w-])/.test(step.run ?? '');

/** The workflow that keeps main's install, on every push to main, whether or not the push stands. */
const KEEP_FILE = '.github/workflows/install.yml';

/** The condition of a save in `ci`, beside the miss: on a push `KEEP_FILE` saves. */
const OFF_PUSH = "github.event_name != 'push'";

const RESTORE = 'actions/cache/restore@';
const SAVE = 'actions/cache/save@';

/** The action that restores and saves by one step, the save as the job ends, whether or not the job installed. */
const CACHE = 'actions/cache@';

/** What a kept install is keyed by: the runner's OS and architecture, the Node set up, and the lockfile. */
const INSTALL_KEY =
  "install-${{ runner.os }}-${{ runner.arch }}-node-${{ steps.node.outputs.node-version }}-${{ hashFiles('package-lock.json') }}";

/** Whether a step is of an install: it looks for or restores one, makes it, or saves it. */
const isInstall = (step: Step) =>
  step.run?.trim() === INSTALL || step.uses?.startsWith(RESTORE) === true || step.uses?.startsWith(SAVE) === true;

/** The folders the root's workspaces lie under (`packages`, `apps`, `tools`), each of whose members may hold a `node_modules`. */
const readTops = () => [...new Set(readWorkspaces().map(({ folder }) => folder.split('/')[0]))] satisfies string[];

/** The paths a cache step names, a line each. */
const pathsOf = (step: Step) =>
  String(step.with?.path ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .sort() satisfies string[];

/** The paths of a whole install: the root's `node_modules`, and those of the workspaces under `tops`. */
const installPaths = (tops: readonly string[]) => ['node_modules', ...tops.map((top) => `${top}/*/node_modules`)].sort();

/** Whether a cache step names the whole install by its key, with no near miss. */
const keeps = (step: Step | undefined, tops: readonly string[]) =>
  step?.with?.key === INSTALL_KEY && step.with['restore-keys'] === undefined && isDeepStrictEqual(pathsOf(step), installPaths(tops));

/** The system a runner's label opens with (`ubuntu`, `macos`). */
const systemOf = (runner: unknown) => String(runner).split('-')[0];

/** What a job installs on: its runner's system, or each its matrix names where it runs on `matrix.runner`. */
const systemsOf = (job: Job) =>
  job['runs-on'] === '${{ matrix.runner }}' ? [...new Set((job.strategy?.matrix?.runner ?? []).map(systemOf))] : [systemOf(job['runs-on'])];

/**
 * A job that installs without the kept install, or keeps one it did not just make. Every job that runs `npm ci` first restores what
 * `INSTALL_KEY` names, whole and with no near miss, and installs on a miss alone; `CLEAN` only looks, and installs whatever it finds. A
 * save is the step after the install, on a miss and off a push, so no job saves an install it did not make, nor what its tests wrote
 * there, and none is kept by a `CACHE` step, which saves whatever the job did; and each system a job installs on has one job that saves.
 * `tops` is the folders the workspaces lie under.
 */
function installDrift(workflow: Workflow, tops: readonly string[]) {
  const paths = installPaths(tops);
  const sentences: string[] = [];
  const savers = new Map<string, string[]>();
  for (const [name, job] of Object.entries(workflow.jobs)) {
    const steps = job.steps ?? [];
    for (const step of steps.filter((each) => each.uses?.startsWith(CACHE) === true))
      if (step.with?.key === INSTALL_KEY || pathsOf(step).some((each) => /(?:^|\/)node_modules\/?$/.test(each)))
        sentences.push(
          `the ${name} job in ${FILE} keeps the install by ${String(step.uses)}, which saves as the job ends whether or not it installed: restore it by ${RESTORE}v<major>, and save it by ${SAVE}v<major> straight after ${INSTALL}`,
        );
    const at = steps.findIndex(installs);
    const restore = steps.slice(0, Math.max(at, 0)).find((step) => step.uses?.startsWith(RESTORE) === true);
    const missed = `steps.${restore?.id ?? '<id>'}.outputs.cache-hit != 'true'`;
    const onMiss = name === CLEAN ? missed : `${DUE_IF} && (${missed})`;
    const saved = name === CLEAN ? `${OFF_PUSH} && ${missed}` : `${DUE_IF} && (${OFF_PUSH} && ${missed})`;
    for (const step of steps.filter((each) => each.uses?.startsWith(SAVE) === true))
      if (at === -1 || steps.indexOf(step) !== at + 1 || step.if !== saved || !keeps(step, tops))
        sentences.push(
          `the ${name} job in ${FILE} saves an install it did not just make: put the save straight after ${INSTALL}, if: ${saved}, with the key and the paths it restores, or an empty or a written-over install is kept for every job`,
        );
    if (at === -1) continue;
    const saver = steps.some((step) => step.uses?.startsWith(SAVE) === true) ? [name] : [];
    for (const system of systemsOf(job)) savers.set(system, [...(savers.get(system) ?? []), ...saver]);
    if (
      restore?.id === undefined ||
      !keeps(restore, tops) ||
      !steps.some((step) => step.id === 'node' && step.uses?.startsWith(SETUP_NODE) === true)
    )
      sentences.push(
        `the ${name} job in ${FILE} does not restore the install before ${INSTALL}: give setup-node id: node, and a ${RESTORE}v<major> step an id, key ${INSTALL_KEY}, the paths ${paths.join(', ')} and no restore-keys`,
      );
    else if ((restore.with?.['lookup-only'] === true) !== (name === CLEAN) || steps[at].if !== (name === CLEAN ? undefined : onMiss))
      sentences.push(
        name === CLEAN
          ? `the ${name} job in ${FILE} does not install clean wherever it starts: give its restore step lookup-only: true and its ${INSTALL} no if:, since it is the one job a broken lockfile turns red`
          : `the ${name} job in ${FILE} does not install on a miss alone: take lookup-only off its restore step and write its ${INSTALL} if: ${onMiss}`,
      );
  }
  if (savers.get('ubuntu')?.includes(CLEAN) !== true)
    sentences.push(`the ${CLEAN} job in ${FILE} installs clean and keeps nothing: give it the ${SAVE}v<major> step after ${INSTALL}`);
  for (const [system, names] of savers)
    if (names.length !== 1)
      sentences.push(
        `${FILE} saves the install of ${system} in ${names.length === 0 ? 'no job' : names.join(' and ')}: save it in one job, or every run installs again, or packs what another job saves`,
      );
  return sentences satisfies string[];
}

/**
 * Main's install not kept for the pull requests, which restore main's and their own alone. `ci` keeps none on a push, and a push that
 * stands runs none of its jobs, so `KEEP_FILE` runs on every push to main, under no condition, on each system a job of `ci` installs on
 * and with the Node `CLEAN` sets up, and there only looks, installs on a miss, and saves what it just installed under the key and the paths
 * `ci` restores. `tops` is the folders the workspaces lie under.
 */
function keepDrift(keep: Workflow, ci: Workflow, tops: readonly string[]) {
  const sentences: string[] = [];
  if (!isDeepStrictEqual(keep.on, { push: { branches: ['main'] } }))
    sentences.push(`${KEEP_FILE} does not run on every push to main and on nothing else: write on: push: branches: [main], with no paths:`);
  const jobs = Object.entries(keep.jobs);
  const [name, job] = jobs[0];
  const steps = job.steps ?? [];
  const nodeOf = (each: Job | undefined) => each?.steps?.find((step) => step.uses?.startsWith(SETUP_NODE) === true);
  const wanted = [...new Set(Object.values(ci.jobs).flatMap((each) => (each.steps?.some(installs) ? systemsOf(each) : [])))];
  if (
    jobs.length !== 1 ||
    job.if !== undefined ||
    job['runs-on'] !== '${{ matrix.runner }}' ||
    !isDeepStrictEqual((job.strategy?.matrix?.runner ?? []).map(systemOf).sort(), wanted.sort())
  )
    sentences.push(
      `the ${name} job in ${KEEP_FILE} does not run on each system ${FILE} installs on: give it no if:, runs-on: \${{ matrix.runner }}, and one runner of each of ${wanted.join(', ')} in its matrix`,
    );
  const node = nodeOf(job);
  if (node?.id !== 'node' || node.with?.['node-version'] !== nodeOf(ci.jobs[CLEAN])?.with?.['node-version'])
    sentences.push(
      `the ${name} job in ${KEEP_FILE} does not set up, as id node, the Node the ${CLEAN} job of ${FILE} does: write the same node-version, or the key it saves is one no job restores`,
    );
  const at = steps.findIndex(installs);
  const [look, install, save] = steps.slice(Math.max(at - 1, 0));
  const missed = `steps.${look?.id ?? '<id>'}.outputs.cache-hit != 'true'`;
  if (
    at === -1 ||
    look?.uses?.startsWith(RESTORE) !== true ||
    look.id === undefined ||
    look.if !== undefined ||
    look.with?.['lookup-only'] !== true ||
    !keeps(look, tops) ||
    install?.if !== missed ||
    save?.uses?.startsWith(SAVE) !== true ||
    save.if !== missed ||
    !keeps(save, tops)
  )
    sentences.push(
      `the ${name} job in ${KEEP_FILE} does not keep the install ${FILE} restores: give it, in this order, a ${RESTORE}v<major> step with an id and lookup-only: true, ${INSTALL}, and a ${SAVE}v<major> step, both under if: ${missed}, with the key ${INSTALL_KEY} and the paths ${installPaths(tops).join(', ')}`,
    );
  return sentences satisfies string[];
}

/** The keys the workflow asks `due.ts`, each by the job that asks it: a matrix job with a leg axis asks one per leg, its include's too. */
const askedKeys = (workflow: Workflow) =>
  Object.entries(workflow.jobs)
    .filter(([name]) => isWork(name))
    .flatMap(([name, job]) => {
      const key = name;
      const axis = DUE_LEG_AXIS[name];
      if (axis === undefined) return [{ job: name, key }];
      const matrix = job.strategy?.matrix ?? {};
      const includes = (matrix.include ?? []) as Record<string, unknown>[];
      return [...new Set([...(matrix[axis] ?? []), ...includes.map((entry) => entry[axis])])].map((leg) => ({
        job: name,
        key: `${key} ${String(leg)}`,
      }));
    }) satisfies { job: string; key: string }[];

/**
 * A job of work that does not ask `due.ts` before it works, or asks it so that a step can run where the job is not due, and a key the
 * workflow asks that `due.ts`'s claims do not hold, or one they hold that no job asks. Every job of work (`isWork`) checks out
 * the commit (`checkoutDrift`), sets up node, and asks `dueCommand(<its key>)`, with its leg
 * as env `LEG` read off its axis alone, before anything else, `npm ci` included; every step after it is `dueConditioned`, but the
 * install of `CLEAN`, which runs wherever the job starts and whose conditions `installDrift` holds. A skipped step leaves the job
 * `success`, so the gate's whitelist stands. `keys` is what `claimsOf` reads off the repository.
 */
function dueDrift(workflow: Workflow, keys: readonly string[]) {
  const sentences: string[] = [];
  for (const [name, job] of Object.entries(workflow.jobs)) {
    if (!isWork(name)) continue;
    const steps = job.steps ?? [];
    const command = dueCommand(name);
    const at = steps.findIndex((step) => step.id === DUE_STEP);
    const due = steps[at];
    if (due === undefined || due.run?.trim() !== command) {
      sentences.push(
        `the ${name} job in ${FILE} has no step id ${DUE_STEP} that runs \`${command}\`: give it that step after its checkout and setup-node, and every later step if: ${DUE_IF}, so the job runs its work exactly when the change reaches what it checks`,
      );
      continue;
    }
    if (steps.slice(0, at).some((step) => !/^actions\/(checkout|setup-node)@/.test(step.uses ?? '')))
      sentences.push(
        `the ${name} job in ${FILE} runs a step before its due step other than checkout and setup-node: move the due step up, so a job that is not due pays for nothing, npm ci included`,
      );
    const env = due.env ?? {};
    if (Object.entries(DUE_ENV).some(([key, value]) => env[key] !== value))
      sentences.push(
        `the ${name} job's due step in ${FILE} does not read its shas as the guards' does: give it env ${Object.entries(DUE_ENV)
          .map(([key, value]) => `${key}: ${value}`)
          .join(', ')}`,
      );
    const axis = DUE_LEG_AXIS[name];
    const leg = axis === undefined ? undefined : `\${{ matrix.${axis} }}`;
    if (env.LEG !== leg)
      sentences.push(
        leg === undefined
          ? `the ${name} job's due step in ${FILE} sets LEG: take it off, since the job asks one key, ${name}`
          : `the ${name} job's due step in ${FILE} does not give LEG as ${leg}: write env LEG: ${leg}, so each leg asks its own key`,
      );
    for (const step of steps.slice(at + 1))
      if (!(name === CLEAN && isInstall(step)) && !dueConditioned(step.if))
        sentences.push(
          `the step "${step.name ?? step.uses ?? step.run ?? '?'}" of the ${name} job in ${FILE} is conditioned on ${step.if === undefined ? 'nothing' : `if: ${step.if}`}: write if: ${DUE_IF}, or ${DUE_IF} && (<its own condition>), or ${ON_FAILURE} alone, so it runs only where the job is due`,
        );
  }
  const asked = askedKeys(workflow);
  for (const { job, key } of asked)
    if (!keys.includes(key))
      sentences.push(
        `the ${job} job in ${FILE} asks tools/guards/due.ts for ${key}, which its claimsOf holds not: give the key claims in due.ts, or ask one it holds`,
      );
  for (const key of keys)
    if (!asked.some((each) => each.key === key))
      sentences.push(
        `tools/guards/due.ts's claimsOf holds ${key}, which no job of ${FILE} asks: ask it from the job that checks it, or take its claims off`,
      );
  return sentences satisfies string[];
}

/** What the stand step's env gives it: the commit before the push, and the token `gh` asks GitHub with. */
const STAND_ENV: Readonly<Record<string, string>> = { BEFORE: '${{ github.event.before }}', GH_TOKEN: '${{ github.token }}' };

/** What the stand job's token may do: read the commit, and list the runs of `ci`. */
const STAND_GRANTS = { contents: 'read', actions: 'read' };

/**
 * A run that would stand and run its jobs all the same, or a job that a pull request, or a run that does not stand, would skip. The stand
 * job runs on a push and on the release branch's dispatch alone and gives its step's answers; every job of work needs it alone, but the
 * e2e's shards, which need the build job's board besides (`boardDrift`), and runs under `STAND_IF`, or `REACHED_IF` for the one a
 * release's version reaches; the jobs of `ALWAYS` wait on nothing; the gate's step is given the answers, without which it reads each
 * skipped job, or the one that ran, as red; and no other job is granted the Actions it reads.
 */
function standDrift(workflow: Workflow) {
  const stand = workflow.jobs[STAND];
  if (stand === undefined)
    return [
      `${FILE} has no ${STAND} job: add the job that runs \`${STAND_COMMAND}\` on a push, or a merge whose head was judged green runs every job again`,
    ] satisfies string[];
  const sentences: string[] = [];
  if (stand.if !== STAND_ON)
    sentences.push(
      `the ${STAND} job in ${FILE} runs under if: ${stand.if ?? 'nothing'}: write if: ${STAND_ON}, since only a push to main and the release branch's dispatch can stand on a run before them`,
    );
  const step = stand.steps?.find((each) => each.id === STAND);
  if (step?.run?.trim() !== STAND_COMMAND || !isDeepStrictEqual(step.env, STAND_ENV))
    sentences.push(
      `the ${STAND} job in ${FILE} has no step id ${STAND} that runs \`${STAND_COMMAND}\` with env ${JSON.stringify(STAND_ENV)}: write it so, or nothing decides whether the push stands`,
    );
  for (const [name, output] of Object.entries(STAND_OUTPUTS))
    if (stand.outputs?.[name] !== output)
      sentences.push(
        `the ${STAND} job in ${FILE} gives outputs.${name} as ${stand.outputs?.[name] ?? 'nothing'}: write ${output}, the answer of its step`,
      );
  if (!isDeepStrictEqual(stand.permissions, STAND_GRANTS))
    sentences.push(
      `the ${STAND} job in ${FILE} is granted ${JSON.stringify(stand.permissions ?? {})}: grant it ${JSON.stringify(STAND_GRANTS)}, what listing the runs of a commit takes and no more`,
    );
  for (const [name, answer] of Object.entries(STAND_ANSWERS))
    if (gateSteps(workflow)[0]?.env?.[name] !== answer)
      sentences.push(
        `the ${GATE} job's step in ${FILE} is not given ${answer} in its env: add it as ${name}, or a run that stands reads red`,
      );
  if (workflow.permissions?.actions !== undefined)
    sentences.push(`${FILE}'s top-level permissions grant actions: take it off, and grant actions: read to the ${STAND} job alone`);
  for (const [name, job] of Object.entries(workflow.jobs)) {
    if (name !== STAND && job.permissions?.actions !== undefined)
      sentences.push(`the ${name} job in ${FILE} is granted actions: take it off: only the ${STAND} job lists the runs of a commit`);
    const condition = name === REACHED ? REACHED_IF : STAND_IF;
    const needs = name === E2E ? [STAND, BUILD] : [STAND];
    if (isWork(name) && (!isDeepStrictEqual(job.needs, needs) || job.if !== condition))
      sentences.push(
        `the ${name} job in ${FILE} needs ${JSON.stringify(job.needs ?? [])} and runs under if: ${job.if ?? 'nothing'}: write needs: [${needs.join(', ')}] and if: ${condition}, so it is skipped where the run stands and does not name it, and nowhere else`,
      );
    if (ALWAYS.includes(name) && (job.needs !== undefined || job.if !== undefined))
      sentences.push(
        `the ${name} job in ${FILE} waits on a job or a condition: take its needs and its if: off, since it runs on every event`,
      );
  }
  return sentences satisfies string[];
}

/** Every clause, over the shipped file. */
const drift = (
  workflow: Workflow,
  workspaces: Workspace[],
  engine: string,
  text: string,
  pages: readonly string[],
  config: string,
  stubs: readonly string[],
) =>
  [
    ...legDrift(workflow, workspaces),
    ...includeDrift(workflow),
    ...nodeDrift(workflow, engine),
    ...legShardDrift(workflow, workspaces),
    ...nameDrift(workflow),
    ...pinDrift(workflow, engine),
    ...hiddenDrift(workflow),
    ...gateDrift(workflow),
    ...guardsDrift(workflow),
    ...dueDrift(workflow, Object.keys(claimsOf(ROOT))),
    ...standDrift(workflow),
    ...checkoutDrift(workflow),
    ...stallDrift(workflow),
    ...actionDrift(workflow),
    ...setupCacheDrift(workflow),
    ...installDrift(workflow, readTops()),
    ...zoneDrift(workflow),
    ...filterDrift(workflow),
    ...verdictDrift(workflow),
    ...statusDrift(workflow, GATE, GATE, VERDICT),
    ...cancelDrift(workflow),
    ...groupDrift(workflow),
    ...targetDrift(text),
    ...shardDrift(workflow, pages),
    ...lookDrift(workflow),
    ...storiesDrift(workflow),
    ...browserDrift(workflow, E2E),
    ...browserDrift(workflow, LOOK),
    ...browserDrift(workflow, STORIES),
    ...buildDrift(workflow),
    ...boardDrift(workflow),
    ...scanDrift(workflow, config),
    ...allowDrift(config, stubs),
  ] satisfies string[];

test('the shipped CI workflow agrees with the repository it checks', () => {
  const workspaces = readWorkspaces();
  assert.ok(workspaces.length >= 4, `the scan read ${workspaces.length} workspaces: the repository has more, so the clauses read nothing`);
  assert.ok(
    workspaces.filter((workspace) => workspace.suite).length >= 4,
    'the scan found fewer than four workspaces with a test script: the leg clause reads nothing',
  );
  assert.equal(
    legs(readWorkflow()).length,
    13,
    'the matrix expands to thirteen legs today: eleven workspaces on the one node a release ships, and the orchestrator in two shards — a clause reading an empty matrix or an unexpanded include would bless the file having read nothing',
  );
  const pages = readPages();
  assert.ok(pages.length > 100, `${NAMES_PATH} names ${pages.length} pages: the shard clause reads a list that is not the e2e's`);
  const stubs = stubSecrets();
  assert.equal(stubs.length, 3, `${STUBS} writes ${stubs.length} stub secrets today, and every one of them is held by a clause`);
  assert.deepEqual(drift(readWorkflow(), workspaces, readEngine(), workflowText(), pages, readConfig(), stubs), []);
});

test('the shipped CI workflow runs on the four events, and reads alone', () => {
  const workflow = readWorkflow();
  assert.ok(
    Object.keys(workflow).includes('on'),
    'js-yaml reads the on: key as a string: quote it in the workflow if it ever reads as true',
  );
  assert.deepEqual(
    workflow.on?.push?.branches,
    ['main'],
    'push fires on main alone: every other branch is tested through its pull request',
  );
  assert.ok(workflow.on !== undefined && 'pull_request' in workflow.on, `${FILE} must trigger on pull_request`);
  assert.deepEqual(
    workflow.on?.merge_group?.types,
    ['checks_requested'],
    `${FILE} must trigger on merge_group, which the merge queue's required ci reports on`,
  );
  assert.ok(
    workflow.on !== undefined && 'workflow_dispatch' in workflow.on,
    `${FILE} must trigger on workflow_dispatch, so the owner can fire it by hand`,
  );
  assert.deepEqual(workflow.permissions, { contents: 'read' }, 'the token reads the code and no more');
  assert.match(workflow.concurrency?.group ?? '', /github\.ref/, 'a run is superseded per ref');
  assert.equal(workflow.jobs[LEGS]?.strategy?.['fail-fast'], false, 'every leg runs: one failure says nothing about the others');
});

test('REFUSED: a workspace with no leg, a leg with no workspace, a node floor adrift, an unquoted node, a job pinned off the floor and one unpinned, a hidden path uploaded as if it were not, a job outside the gate, a third party, a timezone untested, a run unforced, a landing cancelled, a landing superseded while pending, a fork with a writable token', () => {
  const workspaces = readWorkspaces();
  const engine = readEngine();
  const text = workflowText();
  const shipped = readWorkflow(text);

  const matrixOf = (workflow: Workflow) => {
    const matrix = workflow.jobs[LEGS]?.strategy?.matrix;
    assert.ok(matrix !== undefined, `the ${LEGS} job has a matrix today`);
    return matrix satisfies Record<string, unknown[]>;
  };

  const renode = (workflow: Workflow, to: unknown) => {
    const matrix = matrixOf(workflow);
    matrix.node = [to];
    for (const entry of matrix.include as { node?: unknown }[]) if (entry.node === '26.15.1') entry.node = to;
  };

  const dropped = structuredClone(shipped);
  const without = legWorkspaces(dropped).filter((leg) => leg !== 'docs');
  assert.equal(without.length, legWorkspaces(dropped).length - 1, 'docs is a leg today');
  matrixOf(dropped).workspace = without;
  assert.deepEqual(legDrift(dropped, workspaces), [
    "docs has a test script and no leg in .github/workflows/ci.yml: add docs to the test job's matrix.workspace, or to its matrix.include with a shard of its own, or CI reports green having never run its suite",
  ]);

  const unincluded = structuredClone(shipped);
  assert.equal((matrixOf(unincluded).include ?? []).length, 2, "the orchestrator's two shard legs arrive through include today");
  matrixOf(unincluded).include = [];
  assert.deepEqual(
    legDrift(unincluded, workspaces),
    [
      "agent-orchestrator has a test script and no leg in .github/workflows/ci.yml: add agent-orchestrator to the test job's matrix.workspace, or to its matrix.include with a shard of its own, or CI reports green having never run its suite",
    ],
    'the clause reads the include entries as legs: with them gone the orchestrator has none, and it is on the axis nowhere',
  );

  const extra = structuredClone(shipped);
  matrixOf(extra).workspace = [...legWorkspaces(extra), 'legacy'];
  assert.deepEqual(legDrift(extra, workspaces), [
    "the test job's matrix in .github/workflows/ci.yml names legacy, which is no workspace of this repository: take it off the matrix, or add the workspace it means",
  ]);

  const adrift = structuredClone(shipped);
  renode(adrift, '22.19.0');
  assert.deepEqual(nodeDrift(adrift, '>=22.18.0'), [
    "the test job's matrix.node in .github/workflows/ci.yml does not test 22.18.0, the floor engines.node claims in package.json: add '22.18.0' to the matrix, or lower engines.node to a version the matrix tests",
  ]);
  for (const unreadable of ['22', '*', '^22.18.0'])
    assert.deepEqual(nodeDrift(shipped, unreadable), [
      `engines.node in package.json reads ${unreadable}, which names no floor to test: write it >=<major>.<minor>.<patch>, so the matrix can be held to the version the package claims to run on`,
    ]);

  const unquoted = structuredClone(shipped);
  renode(unquoted, 22.18);
  assert.deepEqual(nodeDrift(unquoted, engine), [
    "the test job's matrix.node in .github/workflows/ci.yml holds 22.18 unquoted: YAML reads it as a number and setup-node then installs another version, so write it '22.18'",
    "the test job's matrix.node in .github/workflows/ci.yml does not test 26.15.1, the floor engines.node claims in package.json: add '26.15.1' to the matrix, or lower engines.node to a version the matrix tests",
  ]);

  const halfnoded = structuredClone(shipped);
  matrixOf(halfnoded).node = ['26.15.1', '27'];
  assert.deepEqual(
    nodeDrift(halfnoded, engine),
    [
      "agent-orchestrator's legs in .github/workflows/ci.yml do not run on node 27, which the test job's matrix.node names: give it a leg on every node the matrix names, or a workspace is tested on one version while the matrix claims two",
    ],
    'an include entry is written by hand, one per node, so a workspace that arrived through include can lose a node without a word',
  );

  const setupOf = (workflow: Workflow, job: string) => {
    const step = (workflow.jobs[job]?.steps ?? []).find((each) => each.uses?.startsWith(SETUP_NODE));
    assert.ok(step?.with !== undefined, `the ${job} job pins its node through setup-node today`);
    return step satisfies Step;
  };

  const lowered = structuredClone(shipped);
  setupOf(lowered, 'check').with!['node-version'] = '22.18.0';
  assert.deepEqual(pinDrift(lowered, '>=26.15.1'), [
    "the check job in .github/workflows/ci.yml runs on node 22.18.0, not 26.15.1, the floor engines.node claims in package.json: every job but the legs runs this repository's code on its floor, so write node-version: '26.15.1', or npm ci refuses the job with EBADENGINE",
  ]);

  const unpinned = structuredClone(shipped);
  delete setupOf(unpinned, BUILD).with!['node-version'];
  assert.deepEqual(pinDrift(unpinned, '>=26.15.1'), [
    "the build job in .github/workflows/ci.yml pins no node-version, so it runs on whatever node the runner happens to ship: give its actions/setup-node step node-version: '26.15.1', the floor engines.node claims in package.json",
  ]);

  assert.deepEqual(
    pinDrift(shipped, '>=26.15.1'),
    [],
    "the legs' node-version is an expression off the matrix, which pinDrift leaves to nodeDrift rather than reading as a pin",
  );

  const shown = structuredClone(shipped);
  const uploads = (shown.jobs[E2E]?.steps ?? []).filter((step) => step.uses?.startsWith(UPLOAD));
  assert.equal(uploads.length, 1, 'the e2e job uploads its failing pages today');
  for (const upload of uploads) delete upload.with!['include-hidden-files'];
  assert.deepEqual(hiddenDrift(shown), [
    'the e2e job in .github/workflows/ci.yml uploads .e2e/*.png, a hidden path, without include-hidden-files: actions/upload-artifact skips a dotted path by default, so write include-hidden-files: true beside the path, or the upload keeps nothing',
  ]);

  const unneeded = structuredClone(shipped);
  const gate = unneeded.jobs[GATE];
  const needed = gate?.needs;
  assert.ok(gate !== undefined && needed !== undefined && needed.includes('check'), 'the gate needs check today');
  gate.needs = needed.filter((job) => job !== 'check');
  assert.deepEqual(gateDrift(unneeded), [
    "the ci job in .github/workflows/ci.yml does not need check: branch protection names ci and nothing else, so add check to the gate's needs, or its failure reports green",
  ]);

  const always = structuredClone(shipped);
  delete always.jobs[GATE]?.if;
  assert.deepEqual(gateDrift(always), [
    'the ci job in .github/workflows/ci.yml does not carry if: always(): a failed job skips the gate, the ci context never reports, and branch protection waits for ever',
  ]);

  const ungated = structuredClone(shipped);
  delete ungated.jobs[GATE];
  assert.deepEqual(gateDrift(ungated), [
    '.github/workflows/ci.yml has no ci job: branch protection requires the one context ci, so add the gate job that needs every other job and fails unless each succeeded',
  ]);

  const pinned = structuredClone(shipped);
  const steps = pinned.jobs[LEGS]?.steps;
  assert.equal(steps?.[0]?.uses, 'actions/checkout@v7', 'the first step of a leg checks the code out today');
  steps[0] = { uses: 'actions/checkout@v7.0.1' };
  steps[1] = { uses: ['a', 'third', 'party'].join('-') + '/setup@v1' };
  assert.deepEqual(actionDrift(pinned), [
    "the test job in .github/workflows/ci.yml takes actions/checkout@v7.0.1: this workflow takes GitHub's own actions by major tag alone, so write it actions/<name>@v<major>, and take a third party's code as a pinned download in a run step instead",
    "the test job in .github/workflows/ci.yml takes a-third-party/setup@v1: this workflow takes GitHub's own actions by major tag alone, so write it actions/<name>@v<major>, and take a third party's code as a pinned download in a run step instead",
  ]);

  const stepsOf = (workflow: Workflow) => {
    const steps = workflow.jobs[LEGS]?.steps;
    assert.ok(steps !== undefined, `the ${LEGS} job has steps today`);
    return steps satisfies Step[];
  };
  const runOf = (workflow: Workflow, zone: string) => {
    const step = stepsOf(workflow).find((each) => each.env?.TZ === zone);
    assert.ok(step !== undefined, `the ${LEGS} job runs its suite under TZ=${zone} today`);
    return step satisfies Step;
  };

  assert.equal(suiteRuns(shipped).length, 2, 'the leg has two suite runs today, the second of them the web leg alone');

  const onezone = structuredClone(shipped);
  onezone.jobs[LEGS].steps = stepsOf(onezone).filter((step) => step.env?.TZ !== 'America/New_York');
  assert.equal(zoneDrift(onezone).length, 1, "no second zone: the web's local-time code is tested in one zone alone");

  const nozone = structuredClone(shipped);
  nozone.jobs[LEGS].steps = stepsOf(nozone).filter((step) => step.env?.TZ !== 'UTC');
  assert.equal(zoneDrift(nozone).length, 1, 'no run under UTC: a leg reports green having run no suite at all');
  assert.ok(zoneDrift(nozone)[0].includes(`if: ${DUE_IF}`), 'and the fix names the one condition the run takes');

  const everyleg = structuredClone(shipped);
  runOf(everyleg, 'America/New_York').if = DUE_IF;
  assert.equal(
    zoneDrift(everyleg).length,
    1,
    'the second zone on every leg is the cost that card took off: four legs paying a second pass for a zone no code of theirs reads',
  );

  const otherleg = structuredClone(shipped);
  runOf(otherleg, 'America/New_York').if = `${DUE_IF} && (matrix.workspace == 'api')`;
  assert.equal(zoneDrift(otherleg).length, 1, 'the second zone on a leg that is not the web');

  const conditioned = structuredClone(shipped);
  runOf(conditioned, 'UTC').if = "matrix.workspace == 'web'";
  assert.equal(zoneDrift(conditioned).length, 1, 'a condition that leaves legs out: they report green having run nothing');

  const unconditioned = structuredClone(shipped);
  delete runOf(unconditioned, 'UTC').if;
  assert.equal(zoneDrift(unconditioned).length, 1, 'every leg on every push, reached by the change or not');

  const landed = structuredClone(shipped);
  runOf(landed, 'UTC').if = `${DUE_IF} && (github.event_name != 'pull_request')`;
  assert.equal(zoneDrift(landed).length, 1, 'a suite left to main alone: a pull request reads green having run nothing');

  const third = structuredClone(shipped);
  const tokyo = structuredClone(runOf(third, 'UTC'));
  tokyo.name = 'test under TZ=Asia/Tokyo';
  tokyo.env = { ...tokyo.env, TZ: 'Asia/Tokyo' };
  stepsOf(third).push(tokyo);
  assert.deepEqual(zoneDrift(third), [
    'the test job in .github/workflows/ci.yml runs its suite under TZ=Asia/Tokyo, a zone this file knows nothing about: the legs run ' +
      'under UTC, and web alone a second pass under America/New_York — take the step off, or say in docs/plan-github-ci.md why a third ' +
      'zone is tested and hold it here',
  ]);

  const unforced = structuredClone(shipped);
  const twice = unforced.jobs[LEGS]?.steps?.filter((step) => step.run?.includes('turbo run test') === true) ?? [];
  assert.equal(twice.length, 2, 'the leg runs its suite twice today');
  twice[1].run = twice[1].run?.replace(' --force', '');
  assert.deepEqual(zoneDrift(unforced), [
    "the test job's suite run under TZ=America/New_York in .github/workflows/ci.yml does not pass --force: turbo hashes no environment, so it replays the run before it from the cache and that timezone is never tested",
  ]);

  for (const value of [true, false, undefined, "${{ github.ref != 'refs/heads/next' }}"]) {
    const cancelled = structuredClone(shipped);
    assert.ok(cancelled.concurrency !== undefined, 'the workflow sets concurrency today');
    cancelled.concurrency['cancel-in-progress'] = value;
    assert.deepEqual(cancelDrift(cancelled), [
      `concurrency.cancel-in-progress in .github/workflows/ci.yml reads ${String(value)}: write it ${SPARED} so a branch's superseded run is cancelled and every push to main keeps its own run, since the ci gate reads a cancelled job as a failure and a landing that was never tested would report red`,
    ]);
  }

  assert.deepEqual(groupDrift(shipped), [], "the shipped group gives each push to main its own and a branch's pushes one");
  for (const [group, refused] of [
    ['ci-${{ github.ref }}', 'main'],
    ['ci-${{ github.ref }}-${{ github.sha }}', 'branch'],
    ['ci-${{ github.ref }}-${{ github.run_id }}', 'unreadable'],
    ["ci-${{ github.ref == 'refs/heads/main' && github.sha || 'branch' }}", 'groups'],
  ] as const) {
    const regrouped = structuredClone(shipped);
    assert.ok(regrouped.concurrency !== undefined, 'the workflow sets concurrency today');
    regrouped.concurrency.group = group;
    assert.equal(groupDrift(regrouped).length, 1, `${group} is refused for one reason: ${refused}`);
    const [a, b] = [groupOf(group, 'refs/heads/main', 'a'), groupOf(group, 'refs/heads/main', 'b')];
    if (refused === 'unreadable') assert.equal(a, undefined, `${group} reads a context the clause does not evaluate`);
    else assert.equal(a === b, refused === 'main', `${group}: main's two pushes share a group exactly where that is the refusal`);
  }

  const target = ['pull', 'request', 'target'].join('_');
  assert.deepEqual(targetDrift(text.replace('pull_request:', `${target}:`)), [
    `.github/workflows/ci.yml names ${target}: a fork's code must not run with a token that can write, so trigger on pull_request instead and read nothing of the fork's with write access`,
  ]);
});

test('REFUSED: an include entry the axis already names, one with no node or no workspace, shards that do not tile, a shard that is no fraction, a leg beside the shards, a test script with no hole for one, a suite run not given the shard or given a literal, and a job name that does not name it', () => {
  const shipped = readWorkflow();
  const workspaces = readWorkspaces();
  assert.deepEqual(includeDrift(shipped), [], "the orchestrator's include entries each make a leg of their own today");
  assert.deepEqual(
    legShardDrift(shipped, workspaces),
    [],
    'the two shards tile the suite, the script takes one and both runs hand it on today',
  );
  assert.deepEqual(nameDrift(shipped), [], "the leg's name names its shard today");

  const includeOf = (workflow: Workflow) => {
    const include = workflow.jobs[LEGS]?.strategy?.matrix?.include as Record<string, unknown>[] | undefined;
    assert.equal(include?.length, 2, "the orchestrator's two shard legs arrive through include today");
    return include satisfies Record<string, unknown>[];
  };

  const merged = structuredClone(shipped);
  includeOf(merged).push({ workspace: 'web', node: '26.15.1', shard: '1/2' });
  assert.deepEqual(
    includeDrift(merged),
    [
      "the test job's matrix.include in .github/workflows/ci.yml holds an entry for web, which matrix.workspace already names: GitHub " +
        "adds such an entry's keys to the matching combinations instead of making a leg of its own, so its shard would be added to an " +
        'existing leg rather than splitting it — take web off matrix.workspace, or the entry off include',
    ],
    'the whole reading of the matrix rests on GitHub making a leg of an entry that contradicts an axis: an entry the axis agrees with ' +
      'is merged into its legs instead, and the shard it carries would be handed to a leg that runs the suite whole',
  );

  const nodeless = structuredClone(shipped);
  delete includeOf(nodeless)[0].node;
  assert.deepEqual(includeDrift(nodeless), [
    "the test job's matrix.include entry for agent-orchestrator in .github/workflows/ci.yml names no node: an entry that contradicts " +
      "one axis and leaves another open is one leg, not one per node, so write node: '26.15.1' on it — one entry per node the matrix names",
  ]);

  const nameless = structuredClone(shipped);
  delete includeOf(nameless)[0].workspace;
  assert.deepEqual(includeDrift(nameless), [
    "the test job's matrix.include in .github/workflows/ci.yml has an entry (1 of 2) that names no workspace: GitHub adds such an " +
      "entry's keys to every combination of the matrix instead of making a leg of its own, so give it workspace: <the workspace it is " +
      'a shard of>, or take it off include',
  ]);

  const half = structuredClone(shipped);
  includeOf(half).splice(1, 1);
  assert.deepEqual(
    legShardDrift(half, workspaces),
    [
      'the legs for agent-orchestrator on node 26.15.1 in .github/workflows/ci.yml run shards ["1/2"], which do not tile 1/2 … 2/2 in ' +
        'order: a shard no leg names is a part of that suite run by nobody, so give it a leg for each of 1/2 … 2/2, or write no shard ' +
        'and run the suite whole',
    ],
    'the invisible one: the leg reports green having run half the suite, and says 1/2 in its name while the other half is run by nobody',
  );

  const untiled = structuredClone(shipped);
  includeOf(untiled)[1].shard = '3/2';
  assert.deepEqual(legShardDrift(untiled, workspaces), [
    'the legs for agent-orchestrator on node 26.15.1 in .github/workflows/ci.yml run shards ["1/2","3/2"], which do not tile 1/2 … ' +
      '2/2 in order: a shard no leg names is a part of that suite run by nobody, so give it a leg for each of 1/2 … 2/2, or write no ' +
      'shard and run the suite whole',
  ]);

  for (const value of ['half', '1 of 2', 2]) {
    const unreadable = structuredClone(shipped);
    includeOf(unreadable)[1].shard = value;
    assert.deepEqual(legShardDrift(unreadable, workspaces), [
      `the leg for agent-orchestrator on node 26.15.1 in .github/workflows/ci.yml names shard ${JSON.stringify(value)}, which is not ` +
        "<i>/<n>: Vitest's --shard takes the index of a count, both counting from one, so write it '1/2', or take the shard off the " +
        'leg and run its suite whole',
    ]);
  }

  const beside = structuredClone(shipped);
  includeOf(beside).push({ workspace: 'agent-orchestrator', node: '26.15.1' });
  assert.deepEqual(
    legShardDrift(beside, workspaces),
    [
      'the legs for agent-orchestrator on node 26.15.1 in .github/workflows/ci.yml are 3, of which 2 name a shard: a leg beside the ' +
        'shards runs the whole suite again, so give every leg of that workspace and node a shard of its own, or none of them one',
    ],
    'an entry whose shard was forgotten runs the whole suite beside its own halves, which is the slowest the job has ever been and ' +
      'reads in the summary exactly like a third half',
  );

  const holeless = workspaces.map((workspace) =>
    workspace.name === 'agent-orchestrator'
      ? { ...workspace, test: workspace.test?.replace(' ${WF_TEST_SHARD:+--shard=$WF_TEST_SHARD}', '') }
      : workspace,
  );
  assert.notDeepEqual(holeless, workspaces, "the orchestrator's test script carries the shard hole today");
  assert.deepEqual(
    legShardDrift(shipped, holeless),
    [
      "agent-orchestrator's legs in .github/workflows/ci.yml run shards of its suite and its test script cannot take one: write " +
        '${WF_TEST_SHARD:+--shard=$WF_TEST_SHARD} into that script — the fraction reaches the suite through the variable alone — or ' +
        'every shard runs the whole suite and the leg reports a half it never ran',
    ],
    'the hole is the whole route the fraction travels: without it both halves run the whole suite, slower than one pass was, each ' +
      'reporting a half it never ran',
  );

  const unhanded = structuredClone(shipped);
  const utc = (unhanded.jobs[LEGS]?.steps ?? []).find((step) => step.env?.TZ === 'UTC');
  assert.ok(utc?.env !== undefined, 'the UTC run is given its environment today');
  delete utc.env.WF_TEST_SHARD;
  assert.deepEqual(legShardDrift(unhanded, workspaces), [
    "the test job's suite run under TZ=UTC in .github/workflows/ci.yml is not given WF_TEST_SHARD: ${{ matrix.shard }} in its env: " +
      "without it the script's shard hole expands to nothing and every shard leg runs the whole suite",
  ]);

  const literal = structuredClone(shipped);
  const run = (literal.jobs[LEGS]?.steps ?? []).find((step) => step.env?.TZ === 'UTC');
  run!.env!.WF_TEST_SHARD = '1/2';
  assert.deepEqual(legShardDrift(literal, workspaces), [
    "the test job's suite run under TZ=UTC in .github/workflows/ci.yml is given WF_TEST_SHARD: 1/2, not ${{ matrix.shard }}: every " +
      'leg would run that one shard, and the rest of each suite is run by nobody',
  ]);

  const unnamed = structuredClone(shipped);
  const name = unnamed.jobs[LEGS]?.name;
  assert.ok(name?.includes('${{ matrix.shard }}') === true, "the leg's name names its shard today");
  unnamed.jobs[LEGS].name = name.replace(' ${{ matrix.shard }}', '');
  assert.deepEqual(nameDrift(unnamed), [
    "the test job's name in .github/workflows/ci.yml does not name ${{ matrix.shard }}: two shards of one workspace on one node then " +
      "read alike in the run's summary, and a person cannot tell which half failed",
  ]);

  const unsharded = structuredClone(unnamed);
  unsharded.jobs[LEGS].strategy!.matrix!.include = [];
  assert.deepEqual(
    nameDrift(unsharded),
    [],
    'the shard is asked of the name only while a leg names one: a card that takes the shards off is not held to a name that reads an ' +
      'empty expression',
  );
});

test('REFUSED: a shard matrix that is not 1..n, a shard taken off no leg, a count written as a literal, more shards than the e2e has pages', () => {
  const shipped = readWorkflow();
  const pages = readPages();
  const shardsOf = (workflow: Workflow) => {
    const matrix = workflow.jobs[E2E]?.strategy?.matrix;
    assert.ok(matrix !== undefined, `the ${E2E} job has a matrix today`);
    matrix.shard ??= [];
    return matrix.shard satisfies unknown[];
  };

  assert.deepEqual(shardLegs(shipped), [1, 2, 3, 4], 'the e2e runs in four shards today');

  assert.deepEqual(shardDrift(shipped, pages), [], 'the shards are wired to the matrix and the pages today');
  for (const [why, legs] of [
    ['not contiguous', [1, 2, 4, 8]],
    ['none at all, as a half-written matrix leaves it', []],
  ] as const) {
    const adrift = structuredClone(shipped);
    shardsOf(adrift).splice(0, 4, ...legs);
    const drift = shardDrift(adrift, pages);
    assert.equal(drift.length, 1, why);
    assert.ok(drift[0].startsWith(`the e2e job's matrix.shard in .github/workflows/ci.yml reads ${JSON.stringify(legs)}`), why);
    assert.ok(drift[0].includes(`not 1 to ${legs.length || 4} in order`), why);
    assert.ok(drift[0].includes(`write it [${Array.from({ length: legs.length || 4 }, (_leg, i) => i + 1).join(', ')}]`), why);
    assert.ok(drift[0].includes('strategy.job-total'), why);
  }

  const literal = structuredClone(shipped);
  const run = shardRunStep(literal);
  assert.ok(run?.run !== undefined, 'the e2e job runs the e2e today');
  run.run = run.run.replace('--of ${{ strategy.job-total }}', '--of 4');
  assert.deepEqual(shardDrift(literal, pages), [
    "the e2e job's run of `npm run e2e` in .github/workflows/ci.yml does not pass --of ${{ strategy.job-total }}: write it " +
      '`npm run e2e -- --shard ${{ matrix.shard }} --of ${{ strategy.job-total }}`, or the shards visit the wrong pages — every leg the ' +
      'same one, or a count adrift from the legs, and the pages of a shard nobody runs are never visited',
  ]);

  const everyone = structuredClone(shipped);
  const same = shardRunStep(everyone);
  same!.run = same!.run!.replace('--shard ${{ matrix.shard }}', '--shard 1');
  assert.deepEqual(shardDrift(everyone, pages), [
    "the e2e job's run of `npm run e2e` in .github/workflows/ci.yml does not pass --shard ${{ matrix.shard }}: write it " +
      '`npm run e2e -- --shard ${{ matrix.shard }} --of ${{ strategy.job-total }}`, or the shards visit the wrong pages — every leg the ' +
      'same one, or a count adrift from the legs, and the pages of a shard nobody runs are never visited',
  ]);

  const unrun = structuredClone(shipped);
  unrun.jobs[E2E].steps = (unrun.jobs[E2E].steps ?? []).filter((step) => step.run?.includes(E2E_COMMAND) !== true);
  assert.deepEqual(shardDrift(unrun, pages), [
    'the e2e job in .github/workflows/ci.yml has no step that runs `npm run e2e`: give it one passing --shard ${{ matrix.shard }} ' +
      '--of ${{ strategy.job-total }}, or the job reports green having visited no page',
  ]);

  assert.deepEqual(shardDrift(shipped, ['factory', 'runs', 'say']), [
    "the e2e job's matrix.shard in .github/workflows/ci.yml names 4 shards and apps/web/test/e2e/pages/NAMES names 3 pages: " +
      'a shard of them would visit nothing, so cut the matrix to 3 shards at most',
  ]);
});

test("REFUSED: the e2e caching more than the browsers, keyed off the lockfile's hash, with restore-keys, and installing on a hit", () => {
  const shipped = readWorkflow();
  assert.deepEqual(browserDrift(shipped, E2E), [], 'the e2e restores its browsers from a cache keyed on the pinned Playwright today');
  const cacheOf = (workflow: Workflow) => {
    const step = (workflow.jobs[E2E].steps ?? []).find((each) => each.uses?.startsWith('actions/cache@') === true);
    assert.ok(step?.with !== undefined, 'the e2e job caches its browsers today');
    return step satisfies Step;
  };
  const refused = (drift: string[], token: string, why: string) => {
    assert.equal(drift.length, 1, `${why}: ${drift.join(' | ')}`);
    assert.ok(drift[0].includes(token), `${why}: the sentence names ${token}`);
  };

  const widened = structuredClone(shipped);
  cacheOf(widened).with = { ...cacheOf(widened).with, path: `${BROWSERS}\n.e2e` };
  refused(browserDrift(widened, E2E), 'alone', "the pages' results cached beside the browsers");

  const hashed = structuredClone(shipped);
  cacheOf(hashed).with = { ...cacheOf(hashed).with, key: "playwright-${{ runner.os }}-${{ hashFiles('package-lock.json') }}" };
  refused(browserDrift(hashed, E2E), PLAYWRIGHT_PIN, "the key the lockfile's whole hash");

  const near = structuredClone(shipped);
  cacheOf(near).with = { ...cacheOf(near).with, 'restore-keys': 'playwright-' };
  refused(browserDrift(near, E2E), 'restore-keys', 'a near miss restored');

  const always = structuredClone(shipped);
  const install = installStep(always.jobs[E2E].steps ?? []);
  assert.ok(install?.if !== undefined, 'the install is conditioned on a miss today');
  delete install.if;
  refused(browserDrift(always, E2E), 'cache miss alone', 'the install run on a hit');
});

test('REFUSED: no look job, one that runs other than the look alone, a shard that runs the look too, and a look job with no browsers cached', () => {
  const shipped = readWorkflow();
  assert.deepEqual(lookDrift(shipped), [], 'the look runs once, in its own job, and no shard runs it today');
  assert.deepEqual(browserDrift(shipped, LOOK), [], 'and restores its browsers as the shards do');
  const refused = (drift: string[], token: string, why: string) => {
    assert.equal(drift.length, 1, `${why}: ${drift.join(' | ')}`);
    assert.ok(drift[0].includes(token), `${why}: the sentence names ${token}`);
  };

  const gone = structuredClone(shipped);
  delete gone.jobs[LOOK];
  refused(lookDrift(gone), `no ${LOOK} job`, 'the job deleted');
  const unneeded = structuredClone(shipped);
  unneeded.jobs[GATE].needs = (unneeded.jobs[GATE].needs ?? []).filter((job) => job !== LOOK);
  refused(gateDrift(unneeded), LOOK, 'the look job dropped from the gate');

  const pages = structuredClone(shipped);
  const step = lookRunStep(pages);
  assert.ok(step?.run !== undefined, 'the look job runs the e2e today');
  step.run = `${step.run} --pages runs`;
  refused(lookDrift(pages), 'alone', 'the look job visiting pages beside the look');

  const shard = structuredClone(shipped);
  const run = shardRunStep(shard);
  assert.ok(run?.run !== undefined, 'the e2e job runs the e2e today');
  run.run = `${run.run} ${LOOK_FLAG}`;
  refused(lookDrift(shard), `passes ${LOOK_FLAG}`, 'every shard running the look again');

  const uncached = structuredClone(shipped);
  uncached.jobs[LOOK].steps = (uncached.jobs[LOOK].steps ?? []).filter((each) => each.uses?.startsWith('actions/cache@') !== true);
  refused(browserDrift(uncached, LOOK), 'alone', 'the look job installing Chromium on every push');
});

test('REFUSED: no stories job, one dropped from the gate, one that runs other than every story, and one with no browsers cached', () => {
  const shipped = readWorkflow();
  assert.deepEqual(storiesDrift(shipped), [], 'the stories run in their own job today');
  assert.deepEqual(browserDrift(shipped, STORIES), [], 'and restore their browsers as the shards do');
  const refused = (drift: string[], token: string, why: string) => {
    assert.equal(drift.length, 1, `${why}: ${drift.join(' | ')}`);
    assert.ok(drift[0].includes(token), `${why}: the sentence names ${token}`);
  };

  const gone = structuredClone(shipped);
  delete gone.jobs[STORIES];
  refused(storiesDrift(gone), `no ${STORIES} job`, 'the job deleted');
  const unneeded = structuredClone(shipped);
  unneeded.jobs[GATE].needs = (unneeded.jobs[GATE].needs ?? []).filter((job) => job !== STORIES);
  refused(gateDrift(unneeded), STORIES, 'the stories job dropped from the gate');

  for (const [tail, why] of [
    [' -- --update', 'the approved pictures written over rather than compared'],
    [' -- src/components/look/Tag.stories.tsx', 'one story file alone'],
  ] as const) {
    const changed = structuredClone(shipped);
    const step = storiesRunStep(changed);
    assert.ok(step?.run !== undefined, 'the stories job runs them today');
    step.run = `${step.run.trim()}${tail}`;
    refused(storiesDrift(changed), 'alone', why);
  }

  const uncached = structuredClone(shipped);
  uncached.jobs[STORIES].steps = (uncached.jobs[STORIES].steps ?? []).filter((each) => each.uses?.startsWith('actions/cache@') !== true);
  refused(browserDrift(uncached, STORIES), 'alone', 'the stories job installing Chromium on every push');
});

test('REFUSED: no build job, a generator not run, a staleness step that names one generated path, and a path this repository has not', () => {
  const shipped = readWorkflow();
  assert.deepEqual(buildDrift(shipped), [], 'the build job runs both generators and names both generated paths today');

  const unbuilt = structuredClone(shipped);
  delete unbuilt.jobs[BUILD];
  assert.deepEqual(buildDrift(unbuilt), [
    '.github/workflows/ci.yml has no build job: add the job that runs `npm run build` and `npm run theme:generate` and then refuses a ' +
      "diff of apps/web/src/routeTree.gen.ts and packages/ui/theme/, or a generated file committed stale passes CI and fails a person's check",
  ]);

  for (const [command, writes] of [
    ['npm run build', 'apps/web/src/routeTree.gen.ts'],
    ['npm run theme:generate', 'packages/ui/theme/'],
  ] as const) {
    const ungenerated = structuredClone(shipped);
    const steps = ungenerated.jobs[BUILD].steps ?? [];
    assert.ok(
      steps.some((step) => step.run?.includes(command) === true),
      `the build job runs \`${command}\` today`,
    );
    ungenerated.jobs[BUILD].steps = steps.filter((step) => step.id === STALE_STEP || step.run?.includes(command) !== true);
    assert.deepEqual(buildDrift(ungenerated), [
      `the build job in .github/workflows/ci.yml does not run \`${command}\`: it is what writes ${writes}, so without it the staleness ` +
        'step reads the committed bytes against themselves and refuses nothing',
    ]);
  }

  const half = structuredClone(shipped);
  const stale = staleStep(half);
  assert.ok(stale?.run !== undefined, `the build job has its ${STALE_STEP} step today`);
  stale.run = stale.run.replaceAll('packages/ui/theme/', '');
  const halved = buildDrift(half);
  assert.equal(halved.length, 1, halved.join('\n'));
  assert.match(halved[0], /^the build job's stale step in \.github\/workflows\/ci\.yml does not name packages\/ui\/theme\//);

  const unlisted = buildDrift(shipped, ['apps/web/src/routeTree.gen.ts', 'apps/web/no-such-generated-file.ts']);
  assert.equal(unlisted.length, 2, unlisted.join('\n'));
  assert.match(
    unlisted[0],
    /^GENERATED in ci-workflow\.ts names apps\/web\/no-such-generated-file\.ts, which this repository does not have/,
  );
  assert.match(unlisted[1], /^the build job's stale step in .* does not name apps\/web\/no-such-generated-file\.ts/);

  const unnamed = structuredClone(shipped);
  unnamed.jobs[BUILD].steps = (unnamed.jobs[BUILD].steps ?? []).filter((step) => step.id !== STALE_STEP);
  const dropped = buildDrift(unnamed);
  assert.equal(dropped.length, 1, dropped.join('\n'));
  assert.match(dropped[0], /^the build job in \.github\/workflows\/ci\.yml has no step with id: stale/);
});

test('REFUSED: a board stamped before it is built, handed on by nobody or without its stamp, taken by no shard or elsewhere, and a shard that may build its own', () => {
  const shipped = readWorkflow();
  assert.deepEqual(boardDrift(shipped), [], 'the build job hands the shards the board today');
  const refused = (token: string, why: string, plant: (build: Step[], shards: Step[]) => void) => {
    const planted = structuredClone(shipped);
    const build = planted.jobs[BUILD].steps;
    const shards = planted.jobs[E2E].steps;
    assert.ok(build !== undefined && shards !== undefined, 'both jobs have steps');
    plant(build, shards);
    const drift = boardDrift(planted);
    assert.equal(drift.length, 1, `${why}: ${drift.join(' | ')}`);
    assert.ok(drift[0].includes(token), `${why}: the sentence names ${token}`);
  };
  refused(STAMP_COMMAND, 'a stamp before the build', (build) => {
    const [stampStep] = build.splice(
      build.findIndex((step) => step.run?.trim() === STAMP_COMMAND),
      1,
    );
    build.splice(
      build.findIndex((step) => step.run?.trim() === BUILD_COMMAND),
      0,
      stampStep,
    );
  });
  refused(UPLOAD, 'no upload', (build) => build.splice(boardAt(build, UPLOAD), 1));
  refused('include-hidden-files', 'an upload that leaves the stamp behind', (build) => {
    delete build[boardAt(build, UPLOAD)].with?.['include-hidden-files'];
  });
  refused(DOWNLOAD, 'no download', (_, shards) => shards.splice(boardAt(shards, DOWNLOAD), 1));
  refused(BOARD.path, 'a board put where nobody serves it from', (_, shards) => {
    shards[boardAt(shards, DOWNLOAD)].with = { name: BOARD.name, path: 'dist' };
  });
  refused(BUILT_FLAG, 'a shard that may build its own', (_, shards) => {
    const step = shards.find((each) => each.run?.includes(E2E_COMMAND) === true);
    assert.ok(step?.run !== undefined, 'the shards run the e2e today');
    step.run = step.run.replace(` ${BUILT_FLAG}`, '');
  });
});

test('REFUSED: a ci.yml whose step a guard reads by its id has that id renamed, the step and its name left as they were', () => {
  const text = workflowText();
  for (const [id, drift] of [
    [STALE_STEP, (workflow: Workflow) => buildDrift(workflow)],
    [ALLOWLIST_STEP, (workflow: Workflow) => scanDrift(workflow, readConfig())],
    [SCAN_STEP, (workflow: Workflow) => scanDrift(workflow, readConfig())],
  ] as const) {
    assert.deepEqual(drift(readWorkflow(text)), [], `the step with id: ${id} is found today`);
    const renamed = text.replace(new RegExp(`^(\\s+)id: ${id}$`, 'm'), `$1id: ${id}-renamed`);
    assert.notEqual(renamed, text, `ci.yml has a step with id: ${id}`);
    const refused = drift(readWorkflow(renamed));
    assert.equal(refused.length, 1, refused.join('\n'));
    assert.match(refused[0], new RegExp(`has no step with id: ${id}\\b`));
  }
});

test('REFUSED: no scan job, a download unpinned or unchecked, a scan without its flags, a self-check dropped, and an allowlist global, unnested or adrift', () => {
  const shipped = readWorkflow();
  const config = readConfig();
  const stubs = stubSecrets();
  assert.deepEqual(scanDrift(shipped, config), [], 'the scan job is pinned, checked and flagged today');
  assert.deepEqual(allowDrift(config, stubs), [], "the allowlist matches each of the file's stub secrets today");

  const unscanned = structuredClone(shipped);
  delete unscanned.jobs[SCAN];
  assert.deepEqual(scanDrift(unscanned, config), [
    `.github/workflows/ci.yml has no gitleaks job: add the job that downloads gitleaks at a pinned version, checks it against that release's sha256 and scans the push's new commits with --config ${SCAN_CONFIG}, or a secret committed to a public repository is noticed by nobody`,
  ]);

  assert.deepEqual(scanDrift(shipped, ''), [
    `${SCAN_CONFIG} is not in this repository, so the gitleaks job scans with gitleaks' own rules alone: write it, allowing the stub secrets of ${STUBS} and nothing else, or every push is refused over them`,
  ]);

  const floating = structuredClone(shipped);
  const download = runSteps(floating, SCAN)[0];
  assert.ok(download?.run?.includes('releases/download/v${VERSION}/') === true, 'the download pins its version today');
  download.run = download.run.replace('download/v${VERSION}/', 'latest/download/');
  assert.deepEqual(scanDrift(floating, config), [
    'the gitleaks job in .github/workflows/ci.yml does not download gitleaks from a release pinned by ${VERSION}: write the URL ' +
      ".../releases/download/v${VERSION}/..., with the version in the step's env, or a release that moves under it moves what CI refuses",
  ]);

  for (const [why, mangle] of [
    ['the check taken out', (step: Step) => (step.run = step.run?.replace('sha256sum --check', 'cat'))],
    ['no hash to check against', (step: Step) => delete (step.env ?? {}).SHA256],
  ] as const) {
    const unchecked = structuredClone(shipped);
    mangle(runSteps(unchecked, SCAN)[0]);
    const drift = scanDrift(unchecked, config);
    assert.equal(drift.length, 1, why);
    assert.ok(drift[0].startsWith('the gitleaks job in .github/workflows/ci.yml'), why);
    assert.ok(drift[0].includes('does not check the download against a sha256'), why);
    assert.ok(drift[0].includes('env SHA256'), why);
    assert.ok(drift[0].includes('gitleaks_<version>_checksums.txt'), why);
    assert.ok(drift[0].includes('`sha256sum --check --strict -`'), why);
  }

  for (const flag of SCAN_FLAGS) {
    const unflagged = structuredClone(shipped);
    const scan = runSteps(unflagged, SCAN).find((step) => step.run?.includes(flag) === true);
    assert.ok(scan?.run !== undefined, `the scan passes ${flag} today`);
    scan.run = scan.run.replaceAll(flag, '');
    assert.deepEqual(scanDrift(unflagged, config), [
      `the gitleaks job's scan in .github/workflows/ci.yml does not pass ${flag}: add it to the gitleaks command, or the scan reads the ` +
        `whole history instead of this push's commits, allows what ${SCAN_CONFIG} says it allows, or prints a found secret into a ` +
        "public run's log",
    ]);
  }

  const wide = config.replace("paths = ['packages", "paths = ['packages/agent-runtime/test/', 'packages");
  assert.deepEqual(allowDrift(wide, stubs), [
    `the allowlist in ${SCAN_CONFIG} is scoped to ["packages/agent-runtime/test/","packages/agent-runtime/test/remote-agent\\\\.test\\\\.ts$"], ` +
      `not to ${STUBS} alone: it is the one file of this repository that may hold a stub secret, so scope the allowlist to it with ` +
      "paths = ['packages/agent-runtime/test/remote-agent\\.test\\.ts$'] and nothing wider",
  ]);

  const loose = config.replace('^key-[0-9a-f]{4}-SECRET$', 'key-[0-9a-f]{4}-SECRET');
  assert.deepEqual(allowDrift(loose, stubs), [
    `the allowlist in ${SCAN_CONFIG} holds key-[0-9a-f]{4}-SECRET, anchored at neither end: write it ^key-[0-9a-f]{4}-SECRET$, or a ` +
      "real secret that happens to hold a stub's shape is allowed along with it",
  ]);

  const renamed = config.replace('^tok-', '^tkn-');
  assert.deepEqual(allowDrift(renamed, stubs), [
    `${STUBS} writes the stub secret tok-3f9a-SECRET-7c21, which no regex in ${SCAN_CONFIG} matches: add its shape to the allowlist, ` +
      'anchored at both ends, or the gitleaks job refuses every push over a secret nobody can use',
  ]);

  const unproven = structuredClone(shipped);
  assert.ok(allowlistStep(unproven) !== undefined, 'the scan job proves its own allowlist today');
  unproven.jobs[SCAN].steps = (unproven.jobs[SCAN].steps ?? []).filter((step) => step.id !== ALLOWLIST_STEP);
  const unprovenDrift = scanDrift(unproven, config);
  assert.equal(unprovenDrift.length, 1, unprovenDrift.join('\n'));
  assert.match(unprovenDrift[0], /^the gitleaks job in \.github\/workflows\/ci\.yml has no step with id: allowlist:/);

  const global = [
    '[extend]',
    'useDefault = true',
    '',
    '[[allowlists]]',
    'condition = "AND"',
    "paths = ['packages/agent-runtime/test/remote-agent\\.test\\.ts$']",
    "regexes = ['^tok-[0-9a-f]{4}-SECRET-[0-9a-f]{4}$', '^key-[0-9a-f]{4}-SECRET$']",
    '',
  ].join('\n');
  assert.deepEqual(
    allowDrift(global, stubs),
    [
      `${SCAN_CONFIG} holds a top-level [[allowlists]]: a global allowlist's paths entry skips the whole file whatever its condition, so ` +
        `every secret in ${STUBS} is allowed and a real one pasted in beside the stubs goes through. Nest it instead as ` +
        '[[rules.allowlists]] under a [[rules]] block carrying id = "generic-api-key", which scopes it to that one rule',
    ],
    'the form the quick run’s draft of this card shipped, verbatim: the operator’s own run of it measured every finding in that file ' +
      'allowed, the two planted GitHub tokens included, where the scoped form leaves the planted ones and allows the stubs alone',
  );

  const unnested = config.replace('[[rules]]\nid = "generic-api-key"\n\n', '');
  assert.notEqual(unnested, config, 'the allowlist is nested under its rule today');
  assert.deepEqual(allowDrift(unnested, stubs), [
    `${SCAN_CONFIG} does not nest one [[rules.allowlists]] under one [[rules]] block carrying id = "generic-api-key": write it that ` +
      'way, or the allowlist is global and skips every secret in the file its paths names rather than the two shapes it lists',
  ]);

  const joined = config.replace('\ncondition = "AND"\n', '\n');
  assert.notEqual(joined, config, 'the allowlist joins its path and its shape with AND today');
  assert.deepEqual(allowDrift(joined, stubs), [
    `${SCAN_CONFIG}'s [[rules.allowlists]] does not carry condition = "AND": a rule allowlist joins its criteria with OR by default, ` +
      `so paths alone allows a finding and regexes alone allows one too — every generic key in ${STUBS} allowed, and a stub's shape ` +
      'allowed anywhere in the repository. Write condition = "AND", which allows a finding only where its path and its shape both match',
  ]);

  const replaced = config.replace('\nid = "generic-api-key"\n', '\nid = "generic-api-key"\nregex = \'(?i)api[_-]?key\'\n');
  assert.notEqual(
    replaced,
    config,
    'the rule block carries its id and nothing else today, and the key goes on the block itself rather than into the comment above it, ' +
      'which names the form in prose',
  );
  assert.deepEqual(allowDrift(replaced, stubs), [
    `${SCAN_CONFIG}'s [[rules]] block carries regex beside its id: gitleaks appends an allowlist array but replaces every other ` +
      'attribute of a rule, so the default generic-api-key rule becomes one that detects nothing and the scan goes blind to every ' +
      'generic key in the repository. Take regex out, leaving the id and the [[rules.allowlists]] block under it',
  ]);
});

test('REFUSED: the guards workspace with neither a leg nor a job of its own, a guards job outside the gate, its suite unconditioned, a workflow-level paths:, and its due step swapped', () => {
  const shipped = readWorkflow();
  const workspaces = readWorkspaces();
  assert.ok(
    workspaces.some((workspace) => workspace.folder === OWN_JOB.folder && workspace.suite),
    `${OWN_JOB.folder} is a workspace with a suite today`,
  );
  assert.deepEqual(guardsDrift(shipped), [], 'the guards job is whole today');
  const refused = (drift: string[], token: string, why: string) => {
    assert.equal(drift.length, 1, why);
    assert.ok(drift[0].includes(token), `${why}: the sentence names ${token}`);
  };

  const jobless = structuredClone(shipped);
  delete jobless.jobs[OWN_JOB.job];
  refused(legDrift(jobless, workspaces), `${OWN_JOB.name} has a test script and no leg`, 'neither a leg nor a job of its own');

  const unneeded = structuredClone(shipped);
  unneeded.jobs[GATE].needs = (unneeded.jobs[GATE].needs ?? []).filter((job) => job !== OWN_JOB.job);
  refused(gateDrift(unneeded), `does not need ${OWN_JOB.job}`, 'the guards job dropped from the gate');

  const suiteOf = (workflow: Workflow) => {
    const step = (workflow.jobs[OWN_JOB.job].steps ?? []).find((each) => each.run?.includes('turbo run test') === true);
    assert.ok(step !== undefined, 'the guards job runs its suite today');
    return step satisfies Step;
  };
  const always = structuredClone(shipped);
  delete suiteOf(always).if;
  refused(guardsDrift(always), DUE_IF, 'the suite step unconditioned');

  const filtered = structuredClone(shipped);
  filtered.on = { ...filtered.on, pull_request: { paths: ['tools/guards/**'] } };
  refused(guardsDrift(filtered), 'pull_request', 'a workflow-level paths:');

  const swapped = structuredClone(shipped);
  const due = (swapped.jobs[OWN_JOB.job].steps ?? []).find((step) => step.id === DUE_STEP);
  assert.equal(due?.run, dueCommand(OWN_JOB.job), 'the due step runs due.ts today');
  due.run = 'echo due=true >> "$GITHUB_OUTPUT"';
  refused(guardsDrift(swapped), dueCommand(OWN_JOB.job), 'the due step swapped');
});

test('REFUSED: a job that works without asking due.ts, asks it late, asks the wrong key, or lets a step run where it is not due', () => {
  const shipped = readWorkflow();
  const keys = Object.keys(claimsOf(ROOT));
  assert.deepEqual(dueDrift(shipped, keys), [], 'every job of work asks due.ts first today, and each key it asks is one due.ts holds');
  const refused = (drift: string[], token: string, why: string) => {
    assert.equal(drift.length, 1, `${why}: ${drift.join(' | ')}`);
    assert.ok(drift[0].includes(token), `${why}: the sentence names ${token}`);
  };
  const stepsOf = (workflow: Workflow, job: string) => {
    const steps = workflow.jobs[job]?.steps;
    assert.ok(steps !== undefined, `${FILE} has a ${job} job today`);
    return steps satisfies Step[];
  };
  const dueOf = (workflow: Workflow, job: string) => {
    const step = stepsOf(workflow, job).find((each) => each.id === DUE_STEP);
    assert.ok(step?.env !== undefined, `the ${job} job asks due.ts today`);
    return step satisfies Step;
  };
  const named = (workflow: Workflow, job: string, run: string) => {
    const step = stepsOf(workflow, job).find((each) => each.run?.startsWith(run) === true);
    assert.ok(step !== undefined, `the ${job} job runs ${run} today`);
    return step satisfies Step;
  };

  const undecided = structuredClone(shipped);
  undecided.jobs.check.steps = stepsOf(undecided, 'check').filter((step) => step.id !== DUE_STEP);
  refused(dueDrift(undecided, keys), dueCommand('check'), "the check job's due step removed");

  const unconditioned = structuredClone(shipped);
  delete named(unconditioned, 'check', 'npm run check').if;
  refused(dueDrift(unconditioned, keys), 'npm run check', 'a step after the due step unconditioned');

  const bypassed = structuredClone(shipped);
  named(bypassed, 'build', 'npm run build').if = `${DUE_IF} && github.event_name == 'push' || true`;
  refused(dueDrift(bypassed, keys), 'npm run build', 'an || that reaches past the due condition');

  const reopened = structuredClone(shipped);
  named(reopened, 'build', 'npm run build').if = `${DUE_IF} && (true) || (true)`;
  refused(dueDrift(reopened, keys), 'npm run build', 'a parenthesis that closes before the end');

  const late = structuredClone(shipped);
  const lintSteps = stepsOf(late, 'check');
  const install = lintSteps.findIndex((step) => step.run === 'npm ci');
  const at = lintSteps.findIndex((step) => step.id === DUE_STEP);
  assert.ok(install > at, 'the check job asks due.ts before npm ci today');
  [lintSteps[at], lintSteps[install]] = [lintSteps[install], lintSteps[at]];
  assert.ok(
    dueDrift(late, keys).some((sentence) => sentence.includes('before its due step')),
    'npm ci before the due step: a job that is not due pays for the install',
  );

  const legless = structuredClone(shipped);
  delete dueOf(legless, LEGS).env?.LEG;
  refused(dueDrift(legless, keys), 'LEG', 'the test job asking with no leg');

  const crossed = structuredClone(shipped);
  const crossedEnv = dueOf(crossed, 'contracts').env ?? {};
  crossedEnv.LEG = '${{ matrix.workspace }}';
  refused(dueDrift(crossed, keys), 'LEG', 'the contracts leg read off another axis');

  const unread = structuredClone(shipped);
  const unreadEnv = dueOf(unread, 'check').env ?? {};
  unreadEnv.BEFORE = '${{ github.sha }}';
  refused(dueDrift(unread, keys), 'BEFORE', 'a sha read from elsewhere');

  const extra = structuredClone(shipped);
  const contractLegs = extra.jobs.contracts.strategy?.matrix?.leg;
  assert.ok(contractLegs !== undefined, 'the contracts job has legs today');
  contractLegs.push('nowhere');
  refused(dueDrift(extra, keys), 'contracts nowhere', 'a leg asking a key due.ts holds not');

  refused(dueDrift(shipped, [...keys, 'contracts lost']), 'contracts lost', 'a key due.ts holds that no job asks');
});

test("REFUSED: setup-node's own cache on, an install not restored, near-missed or made on a hit, a clean leg that restores, and a save with no install before it, by two jobs or by none", () => {
  const folder = path.join(ROOT, path.dirname(FILE));
  const files = fs.readdirSync(folder).filter((name) => name.endsWith('.yml'));
  assert.ok(files.includes(path.basename(FILE)), `${folder} holds the workflows`);
  assert.deepEqual(
    files.flatMap((name) => setupCacheDrift(readWorkflow(fs.readFileSync(path.join(folder, name), 'utf8')), name)),
    [],
    'no workflow leaves the cache of setup-node on',
  );
  const shipped = readWorkflow();
  const tops = readTops();
  assert.deepEqual(installDrift(shipped, tops), [], 'every install is restored but the clean one today');

  const broken = (change: (steps: (job: string) => Step[]) => void) => {
    const workflow = structuredClone(shipped);
    change((job) => workflow.jobs[job].steps ?? []);
    return workflow satisfies Workflow;
  };
  const find = (steps: Step[], uses: string) => {
    const step = steps.find((each) => each.uses?.startsWith(uses) === true);
    assert.ok(step?.with !== undefined, `a step takes ${uses} today`);
    return step as Step & { with: Record<string, unknown> };
  };
  const installOf = (steps: Step[]) => {
    const step = steps.find((each) => each.run === INSTALL);
    assert.ok(step !== undefined, `a step runs ${INSTALL} today`);
    return step satisfies Step;
  };
  const auto = broken((steps) => delete find(steps(STAND), SETUP_NODE).with['package-manager-cache']);
  assert.equal(setupCacheDrift(auto).length, 1, 'a job that installs nothing and saves the empty download cache');

  const cases: [why: string, job: string, change: (steps: Step[]) => void][] = [
    ['an install with no restore', 'build', (steps) => steps.splice(steps.indexOf(find(steps, RESTORE)), 1)],
    ['a near miss restored', 'build', (steps) => (find(steps, RESTORE).with['restore-keys'] = 'install-')],
    ['an install made on a hit', 'build', (steps) => (installOf(steps).if = DUE_IF)],
    ['the clean leg restoring', CLEAN, (steps) => delete find(steps, RESTORE).with['lookup-only']],
    ['the clean leg installing only where it is due', CLEAN, (steps) => (installOf(steps).if = DUE_IF)],
    ['a save at the end of the job', CLEAN, (steps) => steps.push(...steps.splice(steps.indexOf(find(steps, SAVE)), 1))],
    ['a save on a push, where main keeps its own', CLEAN, (steps) => (find(steps, SAVE).if = installOf(steps).if)],
    [
      'an install with a flag and no restore',
      'build',
      (steps) => {
        installOf(steps).run = `${INSTALL} --no-audit`;
        steps.splice(steps.indexOf(find(steps, RESTORE)), 1);
      },
    ],
    [
      'the install kept as the job ends, by one that installs nothing',
      STAND,
      (steps) => {
        steps.push({ uses: `${CACHE}v6`, with: { path: 'node_modules', key: INSTALL_KEY } });
      },
    ],
    ['macOS saved by no job', 'wall-macos', (steps) => steps.splice(steps.indexOf(find(steps, SAVE)), 1)],
  ];
  for (const [why, job, change] of cases)
    assert.deepEqual(
      installDrift(
        broken((steps) => void change(steps(job))),
        tops,
      ).length,
      1,
      why,
    );

  const save = find(shipped.jobs[CLEAN].steps ?? [], SAVE);
  const empty = broken((steps) => steps(STAND).push(structuredClone(save)));
  assert.equal(installDrift(empty, tops).length, 1, 'a save in a job that installs nothing');
  const twice = broken((steps) => {
    const build = steps('build');
    const install = installOf(build);
    build.splice(build.indexOf(install) + 1, 0, {
      ...structuredClone(save),
      if: `${DUE_IF} && (${OFF_PUSH} && steps.install.outputs.cache-hit != 'true')`,
    });
  });
  assert.equal(installDrift(twice, tops).length, 1, 'two jobs of one system saving');
});

test("REFUSED: main's install kept on some pushes alone, on one system, for another Node, made on a hit, and saved under another key", () => {
  const text = fs.readFileSync(path.join(ROOT, KEEP_FILE), 'utf8');
  const ci = readWorkflow();
  const tops = readTops();
  const shipped = readWorkflow(text);
  assert.deepEqual(
    [
      ...keepDrift(shipped, ci, tops),
      ...stallDrift(shipped, KEEP_FILE),
      ...actionDrift(shipped, KEEP_FILE),
      ...targetDrift(text, KEEP_FILE),
    ],
    [],
    'every push to main keeps its install today',
  );
  assert.deepEqual(shipped.permissions, { contents: 'read' }, 'its token reads the code and no more');
  const cases: [why: string, change: (workflow: Workflow, job: Job, steps: Step[]) => void][] = [
    [
      'a push that moves another path keeps nothing',
      (workflow) => (workflow.on = { push: { branches: ['main'], paths: ['package-lock.json'] } }),
    ],
    ['macOS left out', (_, job) => (job.strategy = { matrix: { runner: ['ubuntu-latest'] } })],
    ['another Node', (_, __, steps) => (steps[1].with = { ...steps[1].with, 'node-version': '24.16.0' })],
    ['an install made on a hit', (_, __, steps) => delete steps[3].if],
    ['a key no job restores', (_, __, steps) => (steps[4].with = { ...steps[4].with, key: 'install' })],
  ];
  for (const [why, change] of cases) {
    const workflow = structuredClone(shipped);
    const [job] = Object.values(workflow.jobs);
    change(workflow, job, job.steps ?? []);
    assert.equal(keepDrift(workflow, ci, tops).length, 1, why);
  }
});

test('REFUSED: no stand job, one on every event or giving no answer, a job of work that does not wait on it as the others do, a scan that does, a gate not told, and actions read elsewhere', () => {
  const shipped = readWorkflow();
  assert.deepEqual(standDrift(shipped), [], 'every job of work waits on the stand job today');
  const refused = (token: string, why: string, plant: (jobs: Record<string, Job>, workflow: Workflow) => void) => {
    const planted = structuredClone(shipped);
    plant(planted.jobs, planted);
    const drift = standDrift(planted);
    assert.equal(drift.length, 1, `${why}: ${drift.join(' | ')}`);
    assert.ok(drift[0].includes(token), `${why}: the sentence names ${token}`);
  };
  const stepOf = (job: Job) => {
    const step = job.steps?.find((each) => each.id === STAND);
    assert.ok(step?.env !== undefined, 'the stand job has its step today');
    return step satisfies Step;
  };
  refused(`no ${STAND} job`, 'no stand job', (jobs) => delete jobs[STAND]);
  refused(STAND_ON, 'a stand job on every event', (jobs) => delete jobs[STAND].if);
  refused(STAND_ON, 'a stand job on any dispatch, so none runs every job', (jobs) => {
    jobs[STAND].if = "github.event_name == 'push' || github.event_name == 'workflow_dispatch'";
  });
  refused(STAND_COMMAND, 'a stand step that decides nothing', (jobs) => (stepOf(jobs[STAND]).run = 'echo stands=true'));
  refused('GH_TOKEN', 'a stand step with no token', (jobs) => delete stepOf(jobs[STAND]).env?.GH_TOKEN);
  refused(
    STAND_OUTPUTS.stands,
    'an answer not taken from the step',
    (jobs) => (jobs[STAND].outputs = { ...STAND_OUTPUTS, stands: 'true' }),
  );
  refused(STAND_OUTPUTS.runs, 'the job it names given to nobody', (jobs) => (jobs[STAND].outputs = { stands: STAND_OUTPUTS.stands }));
  refused('the check job', 'a job that does not need it', (jobs) => delete jobs.check.needs);
  refused(`the ${E2E} job`, 'shards that do not wait for the board', (jobs) => (jobs[E2E].needs = [STAND]));
  refused('the check job', 'another job that waits on the build', (jobs) => (jobs.check.needs = [STAND, BUILD]));
  refused('the check job', 'a job under no condition', (jobs) => delete jobs.check.if);
  refused('!cancelled()', 'a condition that skips the job on a pull request', (jobs) => {
    jobs[E2E].if = STAND_IF.replace('!cancelled() && ', '');
  });
  refused(`the ${REACHED} job`, "the version's job skipped where a release stands", (jobs) => (jobs[REACHED].if = STAND_IF));
  refused('the check job', "another job under that job's condition", (jobs) => (jobs.check.if = REACHED_IF));
  refused(`the ${SCAN} job`, 'a scan that waits on it', (jobs) => (jobs[SCAN].needs = [STAND]));
  refused(`the ${SCAN} job`, 'a scan skipped on a push that stands', (jobs) => (jobs[SCAN].if = STAND_IF));
  for (const [name, answer] of Object.entries(STAND_ANSWERS))
    refused(answer, `a gate not told ${name}`, (jobs) => {
      for (const step of jobs[GATE].steps ?? []) delete step.env?.[name];
    });
  refused(`the ${STAND} job`, 'a stand job that may not list runs', (jobs) => (jobs[STAND].permissions = { contents: 'read' }));
  refused('the check job', 'another job that may', (jobs) => (jobs.check.permissions = { actions: 'read' }));
  refused('top-level', 'every job that may', (_, workflow) => (workflow.permissions = { contents: 'read', actions: 'read' }));
});

test('REFUSED: a checkout that is shallow, fetches every branch or the old files a job never reads, or is not tried a second time', () => {
  const shipped = readWorkflow();
  assert.deepEqual(checkoutDrift(shipped), [], 'every job fetches what it reads and tries twice today');
  const cases: [why: string, job: string, change: (steps: Step[], job: Job) => void][] = [
    ['the first checkout at the shallow default', 'contracts', (steps) => delete steps[0].with],
    ['every branch and tag', 'guards', (steps) => (steps[0].with = { ...steps[0].with, 'fetch-depth': 0 })],
    ['old files a job never reads', 'check', (steps) => delete steps[0].with?.filter],
    ['the scan without the files it scans', SCAN, (steps) => (steps[0].with = { ...steps[0].with, filter: 'blob:none' })],
    ['a second try that fetches otherwise', 'build', (steps) => delete steps[1].with],
    ['no second try', E2E, (steps) => steps.splice(1, 1)],
    ['a second try that always runs', E2E, (steps) => delete steps[1].if],
    ['a second try that may fail', E2E, (steps) => (steps[1]['continue-on-error'] = true)],
    ['a first try that fails the job', E2E, (steps) => delete steps[0]['continue-on-error']],
    ['a first try the second cannot read', E2E, (steps) => delete steps[0].id],
    ['no room in the job for both', E2E, (_, job) => (job['timeout-minutes'] = 10)],
  ];
  for (const [why, name, change] of cases) {
    const planted = structuredClone(shipped);
    const job = planted.jobs[name];
    assert.ok(job.steps !== undefined, `the ${name} job has steps today`);
    change(job.steps, job);
    const drift = checkoutDrift(planted);
    assert.equal(drift.length, 1, `${why}: ${drift.join(' | ')}`);
    assert.ok(drift[0].startsWith(`the ${name} job's`), why);
  }
});

test("REFUSED: a job with no bound, a step that reaches the network with none, and a step bounded at its job's bound", () => {
  const shipped = readWorkflow();
  assert.deepEqual(stallDrift(shipped), [], 'every job and every network step is bounded today');
  const install = (workflow: Workflow) => {
    const step = (workflow.jobs[E2E].steps ?? []).find((each) => each.run?.includes('playwright install') === true);
    assert.ok(step !== undefined, 'the e2e job installs Chromium today');
    return step satisfies Step;
  };
  const refused = (drift: string[], token: string, why: string) => {
    assert.equal(drift.length, 1, why);
    assert.ok(drift[0].includes(token), `${why}: the sentence names ${token}`);
  };

  const unbounded = structuredClone(shipped);
  delete unbounded.jobs[E2E]['timeout-minutes'];
  refused(stallDrift(unbounded), `the ${E2E} job`, 'a job with no bound');

  const stalling = structuredClone(shipped);
  delete install(stalling)['timeout-minutes'];
  refused(stallDrift(stalling), 'Install Chromium', 'the Chromium install with no bound');

  const outlived = structuredClone(shipped);
  install(outlived)['timeout-minutes'] = outlived.jobs[E2E]['timeout-minutes'];
  refused(stallDrift(outlived), 'Install Chromium', "the install bounded at its job's bound");
});

test('REFUSED: the ci status posted on every event, under another name, granted to another job, and its result not the verdict', () => {
  const text = workflowText();
  assert.deepEqual(statusDrift(readWorkflow(text), GATE, GATE, VERDICT), [], 'a dispatched run posts the ci status today');
  const refused = (from: string, to: string, token: string, why: string) => {
    assert.ok(text.includes(from), `${FILE} holds ${JSON.stringify(from)} today`);
    const drift = statusDrift(readWorkflow(text.replace(from, to)), GATE, GATE, VERDICT);
    assert.equal(drift.length, 1, `${why}: ${drift.join(' | ')}`);
    assert.ok(drift[0].includes(token), `${why}: the sentence names ${token}`);
  };
  refused(
    "      - name: Post the ci status pending\n        if: github.event_name == 'workflow_dispatch'\n",
    '      - name: Post the ci status pending\n',
    'every event',
    'the pending status posted on a push and a pull request too',
  );
  refused('          CONTEXT: ci\n', '          CONTEXT: ci-dispatched\n', 'the context ci', 'the status under another name');
  refused('  check:\n', '  check:\n    permissions:\n      statuses: write\n', 'the check job', 'statuses granted to another job');
  refused('        id: verdict\n', '', `steps.${VERDICT}.outcome`, 'the result read off no step');
});
