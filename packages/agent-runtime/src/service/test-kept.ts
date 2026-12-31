/** The stand-in's `kept`, `removeRecords` and `strayRecords` (`testEngine`), in a file of their own: `test-engine.ts` is at its length. */
import { Effect } from 'effect';
import { JournalError } from '../core/engine/index.ts';
import { strayAskRefusal, type SessionRecords, type StrayReport } from './records.ts';
import { KeptRefused, type SessionSize } from './kept.ts';
import { recordFate } from './record-fate.ts';
/** What `kept` reads of a task the stand-in holds: the harness it was filed on. */
type Held = ReadonlyMap<string, { readonly spec: { readonly harness?: string } }>;

/** What a test plants of a task for `kept` to answer, in bytes: a part left out is 0, and `records` left out is no record kept. */
export type TestKeeps = {
  readonly journal?: number;
  readonly bodies?: number;
  readonly output?: number;
  readonly files?: number;
  readonly records?: number;
  /** Its sessions' records by session and place, whose total `kept` says as `records`, and which `removeRecords` removes from. */
  readonly sessions?: readonly SessionSize[];
};

/**
 * `kept` over the tasks a stand-in holds and the sizes planted: refuses an argument as the engine does, fails while `failures` has
 * any left, as the engine fails over a store that does not list, then names each task held once, in the order filed, with what was
 * planted of it, 0 where nothing was, and no `records` where none was.
 * @param tasks The tasks the stand-in holds, by id, in the order filed.
 * @param sizes What a test planted of each task, by its id.
 * @param failures How many calls are left to fail; each failure takes one.
 */
export const keptVerbOf = (tasks: Held, sizes: Map<string, TestKeeps>, failures: { left: number }) =>
  function () {
    if (arguments.length > 0) {
      return Effect.fail(
        new KeptRefused({
          reason: 'BadArgument',
          message: `takes nothing, and measures every task the store lists; it was handed ${[...arguments].map((a) => JSON.stringify(a)).join(', ')}: nothing was measured.`,
        }),
      );
    }
    if (failures.left > 0) {
      failures.left -= 1;
      return Effect.fail(new JournalError({ taskId: '*', message: 'the test engine was told to fail this kept: its store does not list' }));
    }
    const of = (taskId: string) => {
      const { journal = 0, bodies = 0, output = 0, files = 0, sessions, ...planted } = sizes.get(taskId) ?? {};
      const records = sessions?.length ? sessions.reduce((n, s) => n + s.bytes, 0) : planted.records;
      return {
        taskId,
        harness: tasks.get(taskId)?.spec.harness ?? 'test',
        journal,
        bodies,
        output,
        files,
        ...(records === undefined ? {} : { records }),
        ...(sessions?.length ? { sessions: [...sessions] } : {}),
      };
    };
    return Effect.sync(() => ({ tasks: [...tasks.keys()].map(of) }));
  };

/** What became of one session's records, under the name it is said by. */
type Gone = { name: string } & SessionRecords;

/**
 * What became of the records planted of the tasks `ids`, in `removeRecords`' words: each session judged by its place and by whether a task
 * not asked names it, and with `yes` those that go are no longer planted. A record's path is made up from its place and its session.
 * @param ids The settled tasks asked.
 * @param sizes What a test planted of each task, by its id.
 * @param yes Whether they go.
 */
export const recordsGone = (ids: readonly string[], sizes: Map<string, TestKeeps>, yes: boolean) => {
  const namers = (sessionId: string) =>
    [...sizes].filter(([id, kept]) => !ids.includes(id) && kept.sessions?.some((s) => s.sessionId === sessionId)).map(([id]) => id);
  const tasks = ids.map((taskId) => ({
    taskId,
    sessions: (sizes.get(taskId)?.sessions ?? []).map(({ name, sessionId, place, bytes }) => {
      const [tasks, path] = [namers(sessionId), `/${place}/${sessionId}.jsonl`];
      const fate = recordFate(place, tasks.length > 0, false);
      if (fate === 'Remove') return { name, sessionId, bytes, removed: [path], left: [] } satisfies Gone;
      return {
        name,
        sessionId,
        bytes: 0,
        removed: [],
        left: [{ path, reason: fate, ...(fate === 'Named' ? { tasks } : {}) }],
      } satisfies Gone;
    }),
    left: [],
  }));
  if (yes)
    for (const { taskId, sessions } of tasks) {
      const { sessions: planted = [], ...sizesLeft } = sizes.get(taskId) ?? {};
      const stays = planted.filter((_, i) => !sessions[i]?.removed.length);
      sizes.set(taskId, { ...sizesLeft, sessions: stays });
    }
  return tasks;
};

/**
 * A record as a test plants it for `strayRecords`: whose, where, its size and when it was last written. `left` says why it stays, the tasks
 * that name it where any do, which is told only of a session asked for; `unlisted` that its folder is not looked in.
 */
export type TestStray = {
  readonly harness: string;
  readonly folder: string;
  readonly sessionId: string;
  readonly bytes: number;
  readonly writtenAt: string;
  readonly left?: Omit<SessionRecords['left'][number], 'path'>;
  readonly unlisted?: boolean;
};

/**
 * `strayRecords` over the records `strays`, which a test plants and takes away by hand: refused as the engine refuses it, else those under
 * the folders asked, of the sessions asked where any are, and with `yes` they are no longer planted. A record's path is made up from its
 * folder and its session.
 * @param strays The records planted, which a removal takes from.
 */
export const strayRecordsVerbOf = (strays: TestStray[]) =>
  function (folders: readonly string[], options?: { readonly sessions?: readonly string[]; readonly yes?: boolean }) {
    const refused = strayAskRefusal([...arguments]);
    if (refused) return Effect.fail(refused);
    return Effect.sync(() => {
      const under = strays.filter((s) => folders.includes(s.folder));
      const met = under.filter((s) => !s.unlisted && (options?.sessions?.includes(s.sessionId) ?? s.left?.tasks === undefined));
      if (options?.yes) for (const s of met) if (s.left === undefined) strays.splice(strays.indexOf(s), 1);
      const records = met.map(({ left, unlisted: _, ...s }) => {
        const path = `${s.folder}/${s.sessionId}.jsonl`;
        return left === undefined ? { ...s, removed: [path], left: [] } : { ...s, bytes: 0, removed: [], left: [{ ...left, path }] };
      });
      const unread = [...new Set(under.filter((s) => s.unlisted).map((s) => s.folder))];
      return { removed: options?.yes === true, records, left: unread } satisfies StrayReport;
    });
  };
