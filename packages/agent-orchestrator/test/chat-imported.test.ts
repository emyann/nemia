/**
 * The chat of an earlier release under the keeper, after the upgrade made it rows (`src/keyspace/chat-tables.store.ts`): where the files of
 * its marks were cut mid-line, nothing already carried is said to Nemia again, and no rule the person took back is kept again. The same
 * chat whose marks read whole is the control: what no mark names is carried. Each on a store of its own, opened by the release before.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Scope } from 'effect';
import type { TaskView } from 'agent-runtime';
import { PERMISSION_ALWAYS } from 'agent-runtime/vocabulary';
import { heldDate } from 'test-kit/checkpoints';
import { scratch } from 'test-kit/scratch';
import { staged } from './story.ts';
import { typed } from './typed.ts';
import { NO_CHAT } from './daemon-state-before.ts';
import { chatPlanted } from '../testing.ts';
import { framedFor } from '../src/chat/chat.ts';
import type { Env } from '../src/config/config.store.ts';
import { DEFAULT_HARNESS } from '../src/harness/harness.ts';
import { keyspaceFile, keyspaceIn } from '../src/keyspace/keyspace.store.ts';
import { keepOnce } from '../src/nemia/keep.verb.ts';
import { herTasks, nemiaDir, readAllows, writeAllows } from '../src/nemia/nemia.store.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import { stateLeftSaid } from '../src/store-files/imported-folder.store.ts';

const CONFIG = scratch('wf-chat-imported-config-');
process.env.CLAUDE_CONFIG_DIR = CONFIG;

const AT = '2026-10-15T12:00:00.000Z';
const KEPT = 'Bash(git status *)';
const REMOVED = 'Bash(nemia cancel:*)';
const line = (one: unknown) => `${JSON.stringify(one)}\n`;

/** Her chat's files as the release before left them: an old word and an old Always allow, both carried, with `marks` as their marks. */
const filesWith = (marks: Readonly<Record<string, string>>) => ({
  'outbox.jsonl': line({ id: 'o1', at: AT, text: 'Delete the old branches.' }),
  'asks.jsonl': line({
    id: 'toolu-1',
    at: AT,
    kind: 'permission',
    questions: [
      {
        question: 'Run command',
        header: 'Permission',
        options: [{ label: PERMISSION_ALWAYS, description: 'it runs', recommended: false }],
        multiSelect: false,
      },
    ],
    permission: { tool: 'Bash', always: true, defaultToNo: false, saves: [REMOVED] },
  }),
  'answers.jsonl': line({ id: 'toolu-1', at: AT, answers: { 'Run command': PERMISSION_ALWAYS } }),
  ...marks,
});

/** A store of a test's own at `home`, and the keeper's stage over it. */
const stageAt = (home: string) => {
  const env: Env = { ...process.env, WF_ROOT: home, WF_VERIFY_REST: '1' };
  return { home, stage: staged({ runWith, main: typed, engineOf, env }) };
};
const CUT = stageAt(scratch('wf-chat-imported-cut-'));
const WHOLE = stageAt(scratch('wf-chat-imported-whole-'));

/** The store `home` as the release before left it, with `files` as her chat, where the person since took the rule `REMOVED` back. */
const before = async (home: string, files: Readonly<Record<string, string>>) => {
  const scope = Scope.makeUnsafe();
  await Effect.runPromise(keyspaceIn(keyspaceFile(home), scope));
  await Effect.runPromise(Scope.close(scope, Exit.void));
  const db = new DatabaseSync(keyspaceFile(home));
  db.exec(`${NO_CHAT} DELETE FROM effect_sql_migrations WHERE migration_id >= 39`);
  db.close();
  fs.mkdirSync(path.join(nemiaDir(home), 'chat'), { recursive: true });
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(nemiaDir(home), 'chat', name), text);
  writeAllows(home, [KEPT]);
};

/** The store of `at` opened by this release, a new word written, and her keeper's beats run until it owes nothing: what she was told. */
const kept = async ({ home, stage }: ReturnType<typeof stageAt>) => {
  fs.writeFileSync(
    path.join(CONFIG, `.${DEFAULT_HARNESS}.json`),
    JSON.stringify({ projects: { [nemiaDir(home)]: { hasTrustDialogAccepted: true } } }),
  );
  const b = stage.board();
  const e = {
    ...b.e,
    view: (id: string) =>
      Effect.sync(() => {
        const task = b.tasks.get(id);
        const state = { ...(task ? { filedAt: AT, said: task.said } : {}), settled: null, attempts: [], stopRequested: false };
        return { id, phase: task?.phase ?? 'pending', sessionId: null, state } as unknown as TaskView;
      }),
  };
  chatPlanted(home, { outbox: [{ id: 'o2', at: new Date().toISOString(), text: 'Hello again.' }] });
  for (let i = 0; i < 6; i++) {
    await stage.runWith(e, keepOnce());
    const task = herTasks(home).at(-1);
    if (i === 0 && task !== undefined) b.settle(task, 'working');
  }
  return b.said.map((one) => one.text);
};

const person = (text: string) => framedFor({ kind: 'person' }, text);

describe("her keeper over an earlier release's chat", () => {
  heldDate(Date.parse('2027-01-02T08:00:00.000Z'));
  test('marks cut mid-line: the old word is not said again, the rule taken back is not kept again, and the feed counts each', async () => {
    const { home } = CUT;
    await before(home, filesWith({ 'delivered.jsonl': '{"id":"o1","sa', 'answers-done.jsonl': '{"id":"toolu-1","ho' }));
    assert.deepEqual(await kept(CUT), [person('Hello again.')]);
    assert.deepEqual(readAllows(home), [KEPT]);
    const [said = ''] = Effect.runSync(stateLeftSaid(home))?.lines.map((one) => one.note) ?? [];
    for (const [file, count] of [
      ['nemia/chat/delivered.jsonl', '; 1 message'],
      ['nemia/chat/answers-done.jsonl', '; 1 answer'],
    ] as const)
      assert.ok(said.slice(said.indexOf(file)).includes(count), said);
  });

  test('no mark at all, read whole: the old word and the old answer were never carried, and are now', async () => {
    const { home } = WHOLE;
    await before(home, filesWith({}));
    const told = await kept(WHOLE);
    assert.deepEqual([told.includes(person('Delete the old branches.')), told.includes(person('Hello again.'))], [true, true]);
    assert.deepEqual(readAllows(home), [KEPT, REMOVED]);
  });
});
