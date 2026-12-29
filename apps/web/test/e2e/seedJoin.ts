/**
 * A run of the example workflow `join` (`packages/agent-orchestrator/wf-examples/join`), its files read as they are, as a page writes it
 * and takes it back: `plan` signed off with five parts, `split` started a run of `join-part` for each, and `join` waits for them, as
 * `stage` says. Its sessions are stand-ins, journals as a harness leaves them; the api judges and serves the rest.
 */
import fs from 'node:fs';
import path from 'node:path';
import { FOLDER } from './seed.ts';
import { dropStoredRun, keptStepsAt, storeRecord, taskJournalDropped, taskJournalWritten } from './world.ts';

const EXAMPLES = path.resolve(import.meta.dirname, '../../../../packages/agent-orchestrator/wf-examples');

/** The run, its parts, and the one that comes to wait on the person. */
export const JOIN = {
  id: 'say-the-tides-e2e34',
  title: 'Say the tides on the harbour page',
  parts: ['read', 'store', 'chart', 'words', 'print'],
  asks: 'words',
} as const;

/** Where the run stands: just split, three parts done and one asking the person, or joined with every part done. */
export type JoinStage = 'split' | 'asks' | 'joined';

/** The run each part is. */
export const partRunOf = (part: string) => `${JOIN.id}-${part}`;

/** The file `name` of the example `workflow` as a run freezes it: its keys, and its body. */
const nodeOf = (workflow: string, name: string) => {
  const [, head = '', body = ''] =
    /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(fs.readFileSync(path.join(EXAMPLES, workflow, `${name}.md`), 'utf8')) ?? [];
  const keys = Object.fromEntries(
    head.split('\n').map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim()]),
  );
  const { after, output, place: _place, ...rest } = keys;
  const session = keys.kind === 'step' ? { workspace: 'folder' as const, permissionMode: 'dontAsk' } : {};
  const schema =
    output === undefined
      ? {}
      : { output: { file: output, schema: JSON.parse(fs.readFileSync(path.join(EXAMPLES, workflow, output), 'utf8')) } };
  return {
    ...rest,
    name,
    after: [after ?? keys.forEach?.split('.')[0]].filter((one) => one !== undefined),
    body: body.trim(),
    ...session,
    ...schema,
  };
};

/** Where each part's run is at `stage` (`phase`), and what the join last read of it (`read`). */
const standingAt = (stage: JoinStage, part: string, i: number) => {
  if (stage === 'joined' || (stage === 'asks' && i < 3))
    return { phase: 'succeeded', read: { standing: { kind: 'released', by: 'succeeded' }, state: 'finished' } };
  if (stage === 'asks' && part === JOIN.asks)
    return { phase: 'waiting', read: { standing: { kind: 'waiting', on: 'waiting' }, state: 'waiting', needs: 'answer build' } };
  const read = { standing: { kind: 'waiting', on: 'running' }, state: 'inFlight' };
  return i < 2 || stage === 'asks' ? { phase: 'running', read: { ...read, on: 'work' } } : { phase: 'pending', read };
};

/**
 * Write the run and its parts into the store at `root` as they stand at `stage`, over what an earlier stage wrote. Answers what takes
 * them all back.
 * @param root The store's root.
 * @param stage Where the run stands.
 * @param now The time its times are minutes before.
 */
export function seedJoin(root: string, stage: JoinStage, now = Date.now()) {
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const work = (run: string) => path.join(root, 'runs', run, 'work');
  const journal = (task: string, cwd: string, closeout: object | null) => {
    const events = [
      { kind: 'filed', at: ago(28), brief: task, cwd, maxAttempts: 1, harness: 'claude', permissionMode: 'dontAsk' },
      { kind: 'starting', at: ago(27), attempt: 1 },
      { kind: 'spawned', at: ago(27), attempt: 1 },
      ...(closeout === null
        ? []
        : [
            { kind: 'ended', at: ago(9), attempt: 1, sessionId: `ae/${task}/1`, observed: 'done', reason: 'harness', closeout },
            { kind: 'settled', at: ago(9), outcome: 'succeeded' },
          ]),
    ];
    taskJournalWritten(root, task, events.map((event) => `${JSON.stringify(event)}\n`).join(''));
  };
  const signed = (summary: string, more: object = {}) => ({ outcome: 'done', summary, needs: null, artifacts: [], ...more });
  const base = { place: { kind: 'folder' }, factory: FOLDER.factory };
  const parts = JOIN.parts.map((part, i) => ({ part, run: partRunOf(part), ...standingAt(stage, part, i) }));
  const plan = `${JOIN.id}-plan`;
  journal(
    plan,
    work(JOIN.id),
    signed('Five parts.', { parts: JOIN.parts.map((name) => ({ name, title: `Tides: ${name}`, brief: `Build ${name}.`, after: [] })) }),
  );
  for (const { part, run, phase } of parts) {
    const task = `${run}-build`;
    if (phase !== 'pending')
      journal(
        task,
        work(run),
        phase === 'succeeded'
          ? signed(`The part ${part} is built.`)
          : phase === 'waiting'
            ? { outcome: 'blocked', summary: 'One word is missing.', needs: 'Is it high water or high tide?', artifacts: [] }
            : null,
      );
    storeRecord(
      run,
      JSON.stringify({
        ...base,
        id: run,
        workspace: work(run),
        brief: `Tides: ${part}\n\nBuild ${part}.`,
        workflowDir: path.join(EXAMPLES, 'join-part'),
        stepsFiles: keptStepsAt(root, [nodeOf('join-part', 'build')]),
        createdAt: ago(28),
        startedBy: { run: JOIN.id, node: 'split', part },
        steps: { build: { taskId: phase === 'pending' ? null : task } },
      }),
    );
  }
  storeRecord(
    JOIN.id,
    JSON.stringify({
      ...base,
      id: JOIN.id,
      workspace: work(JOIN.id),
      brief: `${JOIN.title}\n\nA run that split and joins, written by a page of npm run e2e, which takes it back.`,
      workflowDir: path.join(EXAMPLES, 'join'),
      stepsFiles: keptStepsAt(
        root,
        ['plan', 'split', 'join', 'judge'].map((name) => nodeOf('join', name)),
      ),
      createdAt: ago(30),
      steps: {
        plan: { taskId: plan, workspace: work(JOIN.id) },
        split: { taskId: null, sent: { runs: parts.map(({ part, run }) => ({ part, run, at: ago(28) })) } },
        join: {
          taskId: null,
          join: {
            split: 'split',
            parts: parts.map(({ part, run, read }) => ({ part, run, ...read })),
            since: ago(28),
            ...(stage === 'joined' ? { passedAt: ago(8) } : {}),
          },
        },
        judge: { taskId: null },
      },
    }),
  );
  return (() => {
    for (const run of [JOIN.id, ...JOIN.parts.map(partRunOf)]) {
      dropStoredRun(run);
      fs.rmSync(path.join(root, 'runs', run), { recursive: true, force: true });
      taskJournalDropped(root, `${run}-build`);
    }
    taskJournalDropped(root, plan);
  }) satisfies () => void;
}
