/**
 * A command node (`run:`) filed as a command task under the id its node would get (`stepTaskId`): its shell line run with `sh -c` in its
 * first parent's workspace, told what a check is told (`CheckEnv`), its first parent's closeout (`WF_CLOSEOUT`) and files folder
 * (`WF_PARENT_ARTIFACTS`), its own `env:`, never over what Nemia sets, each key of a Secret by its name alone, the file it answers in
 * (`WF_ANSWER`, read by the runtime once at exit) and a token minted for its task under
 * the agent it names (`WF_SESSION_TOKEN`), so the `nemia` it calls acts as that agent while it runs, asking the memory its `memory:` and
 * `memoryRequest:` name (`resourcesOf`), and mounted what a check is mounted (`checkMountsOf`) with its first parent's files folder to
 * read. Its line says which script is missing where one it names is not in its folders (`lineSaid`). What
 * it said is read off its attempt on every pass (`commandCloseout`). A verb, reaching the runtime through the client
 * (`runtime-client.ts`).
 */
import type { Refusal } from '../refusal/refusal.ts';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { asked, type Engine } from '../runtime-client.ts';
import { attemptVerdict, CHECK_DEADLINE_SECONDS, CHECK_NICENESS, checkEnvOf, lastLines } from '../check/index.ts';
import { checkMountsOf } from '../check/check-mounts/check-mounts.ts';
import type { CommandPrinted } from '../../contracts/command-said.contract.ts';
import type { Views } from '../summary/reads.verb.ts';
import { stepTaskId, tryOf, type Run } from '../record/record.ts';
import { resourcesOf, type StepSpec } from '../step/step.ts';
import { MOMENTUM } from '../status/status.ts';
import type { Closeout } from '../closeout/index.ts';
import { artifactsDir } from '../store-files/paths.store.ts';
import { stepFilesAt } from '../record/places.store.ts';
import { lineSaid } from '../script-gone/script-gone.store.ts';
import { checkCloseout, writeCheckCloseout } from '../check/check.store.ts';
import { SESSION_SECRET, SESSION_TOKEN } from '../filed/filed.ts';
import { sessionTokenFor } from '../token/token.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { besideHeard } from '../workspace/beside.store.ts';
import type { Beside } from '../../contracts/beside-mounts.contract.ts';
import { COMMAND_ANSWER_FILE, isCommandNode } from './command-node.ts';
import { secretEnvOf } from '../secret/reference.ts';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';

/** How much of the end of a stream is asked of the engine to find its last line. */
const COMMAND_LINE_BYTES = 4096;

/** What each ended command try of a run printed last, by its task: a line on each stream. None for a task whose streams were unread. */
export type CommandPrintedRead = ReadonlyMap<string, CommandPrinted>;

/**
 * The last line each ended command try of the run printed on each stream, through the engine's `output`, which observes no harness. A try
 * that has not ended with an exit code has none read, and nor has one whose stream the engine refuses: its line is then its exit alone.
 * @param e The engine the streams are read through.
 * @param run The run whose command tries are read, the current and each its record keeps.
 * @param steps The run's steps, of which the command nodes are read.
 * @param views The engine's views of the run's tasks, by task id.
 */
export async function commandPrinted(e: Engine, run: Run, steps: readonly StepSpec[], views: Views) {
  const ids = new Set(
    steps
      .filter(isCommandNode)
      .flatMap((step) => [run.steps[step.name]?.taskId, ...(run.steps[step.name]?.tries ?? []).map((t) => t.taskId)])
      .filter((id): id is string => typeof id === 'string' && typeof attemptVerdict(views.get(id)?.state.attempts.at(-1)) === 'number'),
  );
  const lastOf = async (id: string, stream: 'stdout' | 'stderr') => {
    const text = (await Effect.runPromise(asked('output', e.output(id, stream, COMMAND_LINE_BYTES)))) ?? '';
    return lastLines(text, 1).trim() || undefined;
  };
  const read = await Promise.all(
    [...ids].map(async (id) => {
      try {
        const [stdout, stderr] = await Promise.all([lastOf(id, 'stdout'), lastOf(id, 'stderr')]);
        const printed: [string, CommandPrinted] = [id, { stdout, stderr }];
        return printed;
      } catch {
        return undefined;
      }
    }),
  );
  return new Map(read.filter((entry) => entry !== undefined)) satisfies CommandPrintedRead;
}

/** What a pass hands the filing of its command nodes: a part of its `Filing` (file.verb.ts). */
export type CommandFiling = {
  e: Engine;
  run: Run;
  reads: { steps: StepSpec[]; signedOff: (step: string) => Closeout | undefined };
  mayFile: Effect.Effect<boolean, Refusal>;
  notes: string[];
};

/** The workspace a command node runs in: its first parent's, else the run's. */
const workspaceOf = (run: Run, step: StepSpec) => {
  const parent = step.after[0];
  return (parent === undefined ? undefined : run.steps[parent]?.workspace) ?? run.workspace;
};

/**
 * File each ready command node the engine does not hold, until the pass may file no more, but one whose workspace's place did
 * not say what it needs besides itself (`besideHeard`), left for the next pass: answers with the nodes on the record.
 * @param f The pass's filing: the engine, the run, the steps and their closeouts, and its notes.
 * @param ready The nodes ready on this pass, in order.
 */
export const fileCommands = Effect.fn('fileCommands')(function* (f: CommandFiling, ready: readonly string[]) {
  const filed: string[] = [];
  for (const name of ready) {
    const step = f.reads.steps.find((s) => s.name === name);
    if (!isCommandNode(step)) continue;
    if (!(yield* f.mayFile)) break;
    const beside = yield* besideHeard(f, { name: step.name }, workspaceOf(f.run, step));
    if (!beside) continue;
    yield* fileCommand(f, step, stepTaskId(f.run, step.name, tryOf(f.run, step.name)), beside);
    filed.push(name);
  }
  return filed;
});

/**
 * File one command node's try as the task `taskId`, or adopt the task a pass before this one filed under it, and put it on the record.
 * What a retry of a command node files too (`sendTry`): a command has no session to continue, so every try runs its line afresh.
 * @param f The pass's filing.
 * @param step The command node.
 * @param taskId The task its try is filed as.
 * @param beside What the run's place says its workspace needs besides itself (`besideHeard`).
 */
export const fileCommand = Effect.fn('fileCommand')(function* (
  f: Pick<CommandFiling, 'e' | 'run' | 'reads'>,
  step: StepSpec & { run: string },
  taskId: string,
  beside: readonly Beside[],
) {
  const home = yield* StoreRoot;
  const { e, run } = f;
  if (!(yield* asked('view', e.view(taskId))).state.brief) {
    const files = path.resolve(artifactsDir(home, run, step.name));
    fs.mkdirSync(files, { recursive: true });
    const answer = path.join(files, COMMAND_ANSWER_FILE);
    fs.rmSync(answer, { force: true });
    fs.mkdirSync(path.dirname(checkCloseout(home, taskId)), { recursive: true });
    const parent = step.after[0];
    const workspace = workspaceOf(run, step);
    const parentFiles = parent === undefined ? undefined : path.resolve(artifactsDir(home, run, parent));
    const closeout = parent === undefined ? undefined : f.reads.signedOff(parent);
    const folders = stepFilesAt(home, run, step.name);
    const env = {
      ...checkEnvOf(run, step, {
        workspace,
        files,
        closeout: closeout && writeCheckCloseout(home, taskId, closeout),
        ...folders,
      }),
      ...(parentFiles === undefined ? {} : { WF_PARENT_ARTIFACTS: parentFiles }),
      WF_ANSWER: answer,
    };
    const named = secretEnvOf(run.factory ?? DEFAULT_NAMESPACE, step.env);
    yield* sessionTokenFor(run, step, taskId, tryOf(run, step.name));
    yield* asked(
      'file',
      e.file({
        id: taskId,
        harness: 'command',
        priority: MOMENTUM,
        brief: step.run,
        cwd: workspace,
        deadlineSeconds: step.deadlineSeconds ?? CHECK_DEADLINE_SECONDS,
        config: {
          command: ['sh', '-c', yield* lineSaid(run, step.name, step.run, folders)],
          env: { ...named.env, ...env },
          secretEnv: { ...named.secretEnv, [SESSION_TOKEN]: SESSION_SECRET },
          niceness: CHECK_NICENESS,
          terminationMessagePath: answer,
          mounts: checkMountsOf(run, step, env, {
            beside,
            reads: parentFiles !== undefined && fs.existsSync(parentFiles) ? [parentFiles] : [],
          }),
        },
        ...resourcesOf(step),
      }),
    );
  }
  run.steps[step.name] = { ...run.steps[step.name], taskId };
});
