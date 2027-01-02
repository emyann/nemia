/**
 * A condition whose eval is a script (`route: { script: <path> }`): filed as a command task under the id its step would get
 * (`stepTaskId`), run from the run's frozen copy of its workflow folder in the workspace a command there would run in
 * (`commandPlaceFor`), told what a check is told (`CheckEnv`) and mounted what a check is mounted (`checkMountsOf`), with the request
 * it reads (`WF_REQUEST`) and the file it answers in (`WF_ANSWER`), which the runtime reads once at exit and keeps on the attempt. What it
 * answered is read off that attempt on every pass (`scriptCloseouts`), and its route copied onto its record once per try (`fileScripts`).
 * A verb, reaching the runtime through the client (`runtime-client.ts`).
 */
import path from 'node:path';
import { Effect } from 'effect';
import { asked } from '../runtime-client.ts';
import { CHECK_DEADLINE_SECONDS, CHECK_NICENESS, checkEnvOf } from '../check/index.ts';
import { checkMountsOf } from '../check/check-mounts/check-mounts.ts';
import { stepTaskId, tryOf, type StepRecord } from '../record/record.ts';
import { routeWords, type StepSpec } from '../step/step.ts';
import { MOMENTUM, stepStatus } from '../status/status.ts';
import { answeredRoute, routeSettled } from '../route/routed/index.ts';
import { stepFilesAt } from '../store-files/paths.store.ts';
import { answerCleared, requestWritten, stepFilesMade } from '../store-files/step-files.store.ts';
import { WORKFLOW_FILES } from '../filed/filed.ts';
import { failingWith } from '../script-gone/script-gone.ts';
import { scriptGone } from '../script-gone/script-gone.store.ts';
import { attemptIn, isScript, scriptRead } from './script.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { commandPlaceFor, type Setting } from '../setup/setup.verb.ts';
import { homeOf } from '../workspace/index.ts';

/** The files a script condition is handed in its artifacts folder: the request it reads, and the answer it writes. */
const REQUEST_FILE = 'route-request.json';
const ANSWER_FILE = 'route-answer.json';

/**
 * Copy each table condition's route onto its record, once for the try it is on (`StepRecord.route`, `by: 'table'`), where its table
 * answers one and nothing is there for the try: a person's (`routeAsk`) or one copied before. Answers with the conditions written. The
 * pass reads the route afresh either way (`answeredRoute`); the copy, written with the record when the pass writes it — as it does on the
 * pass that files the route's first node — keeps what the run took after the producer's closeout is pruned.
 * @param f The pass's filing: the run, whose records are written, and its reads of each step's word and closeout.
 */
export function answerTables(f: Pick<Setting, 'run' | 'reads'>) {
  const { run, reads } = f;
  const wordOf = (name: string) => {
    const step = reads.steps.find((s) => s.name === name);
    return step
      ? stepStatus(step, run, reads.phaseOf, reads.signedOff, reads.asked, reads.steps, reads.spendOf, reads.verdictOf)
      : 'pending';
  };
  const written: string[] = [];
  for (const step of reads.steps) {
    const record = run.steps[step.name];
    if (step.route?.kind !== 'table' || !record || record.taskId) continue;
    const n = tryOf(run, step.name);
    if (record.route?.try === n && (record.route.by !== 'table' || routeSettled(step, run, reads.steps))) continue;
    const answer = answeredRoute(step, run, reads.signedOff, wordOf, reads.steps);
    if (answer?.kind !== 'route' || (record.route?.try === n && record.route.route === answer.route)) continue;
    run.steps[step.name] = { ...record, route: { route: answer.route, try: n, by: 'table' } };
    written.push(step.name);
  }
  return written;
}

/**
 * Copy each script condition's route onto its record once for the try it is on (`StepRecord.route`, `by: 'script'`), then file each ready
 * script condition the engine does not hold, until the pass may file no more. Answers with the conditions filed: one left out, its
 * workspace not ready or no script of it frozen, is filed by nobody on this pass, and the next asks again.
 */
export const fileScripts = Effect.fn('fileScripts')(function* (f: Setting, ready: readonly string[]) {
  const { run, reads } = f;
  for (const step of reads.steps) {
    const record = run.steps[step.name];
    const n = tryOf(run, step.name);
    if (!record || record.route?.try === n) continue;
    const read = scriptRead(step, run, attemptIn(reads.views));
    if (read?.kind === 'route') run.steps[step.name] = { ...record, route: { route: read.route, try: n, by: 'script' } };
  }
  const filed: string[] = [];
  for (const name of ready) {
    const step = reads.steps.find((s) => s.name === name);
    if (!isScript(step)) continue;
    if (!(yield* f.mayFile)) break;
    const taskId = stepTaskId(run, name, tryOf(run, name));
    const stands = yield* fileScript(f, step, taskId);
    if (!stands) continue;
    run.steps[name] = { ...run.steps[name], taskId, ...stands };
    filed.push(name);
  }
  return filed;
});

/**
 * File one script condition's try as the task `taskId`, or adopt the task a pass before this one filed under it: answers with what its
 * record keeps of where it runs, the workspace cut for it and its branch where no step before it stood in one (`homeOf`), so the step it
 * starts continues there, and nothing where it runs in a step's. Undefined where it is not filed: the run froze no workflow folder, its
 * workspace is not ready (`commandPlaceFor`), or the pass may file no more. One whose script is not in that folder is filed as a line that
 * says so and fails.
 * @param f The pass's filing, as the setup takes it.
 * @param step The script condition.
 * @param taskId The task its try is filed as.
 * @param tried The record of the try behind it, for a try; absent for a condition filed for the first time.
 */
export const fileScript = Effect.fn('fileScript')(function* (
  f: Setting,
  step: StepSpec & { routes: Record<string, string[]> },
  taskId: string,
  tried?: StepRecord,
) {
  const home = yield* StoreRoot;
  const { e, run } = f;
  const script = step.route?.kind === 'script' ? step.route.script : '';
  const folders = stepFilesAt(home, run, step.name);
  if (folders.workflowFiles === undefined) {
    f.notes.push(
      `${step.name}: the run keeps no copy of its workflow folder to run \`${script}\` from: start the run again (\`nemia start\`), which freezes one`,
    );
    return undefined;
  }
  const own = homeOf(run, f.reads.steps, step) === undefined;
  const at = yield* commandPlaceFor(f, step, tried);
  if (!at || !(yield* f.mayFile)) return undefined;
  const { workspace, branch } = at.place;
  if (!(yield* asked('view', e.view(taskId))).state.brief) {
    const files = path.resolve(stepFilesMade(home, run, step.name));
    const request = path.join(files, REQUEST_FILE);
    const answer = path.join(files, ANSWER_FILE);
    const closeouts = Object.fromEntries(step.after.map((p) => [p, f.reads.signedOff(p)?.output ?? {}]));
    const asks = { v: 1, step: step.name, routes: routeWords(step), closeouts };
    requestWritten(home, run, step.name, REQUEST_FILE, `${JSON.stringify(asks, null, 2)}\n`);
    answerCleared(home, run, step.name, ANSWER_FILE);
    const command = ['node', path.join(folders.workflowFiles, script)];
    const gone = yield* scriptGone(run, step.name, [{ variable: WORKFLOW_FILES, file: script }], folders);
    const env = {
      ...checkEnvOf(run, step, {
        workspace,
        files,
        closeout: undefined,
        ...folders,
      }),
      WF_REQUEST: request,
      WF_ANSWER: answer,
    };
    yield* asked(
      'file',
      e.file({
        id: taskId,
        harness: 'command',
        priority: MOMENTUM,
        brief: command.join(' '),
        cwd: workspace,
        deadlineSeconds: step.deadlineSeconds ?? CHECK_DEADLINE_SECONDS,
        config: {
          command: gone === undefined ? command : ['sh', '-c', failingWith(gone)],
          env,
          niceness: CHECK_NICENESS,
          terminationMessagePath: answer,
          mounts: checkMountsOf(run, step, env, { beside: at.beside }),
        },
      }),
    );
  }
  return own ? { workspace, ...(branch === undefined ? {} : { branch }) } : {};
});
