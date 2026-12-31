/**
 * What a detached runner keeps of its sessions, and the harness's own records of them: its `forget`, `kept`, `recordsIn` and
 * `removeRecords`, which the runner's file wires.
 */
import { Effect } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { forgetFiles, keptOf, removeWhole } from '../forget.ts';
import { isUsersOwn, recordsJudge, type RecordsLayout } from '../records.ts';
import { RunnerError, type RunnerOps, type SessionAsked, type SessionRecord } from '../seam.ts';
import { sessionTempOf } from '../session-temp.ts';
import type { RecordFolders } from '../transcript.ts';
import { isOutputFile } from './kept-output.ts';

/** The harness whose sessions they are: its name, and where it keeps its records, absent for one that keeps none. */
type Keeper = { name: string; records: RecordsLayout | undefined };

/** What the runner's file reads of a run: its name as a file's, and the folders its run file names. */
type Runs = { fileName: (name: string) => string; folders: (name: string) => RecordFolders | undefined };

/** Where records are looked for: the sessions asked, the harness folders beside theirs, and the ids of the records. */
type Look = { sessions: readonly SessionAsked[]; folders?: readonly string[]; ids: readonly string[] };

/** The ids of a session's records: its own and those of the sessions its task continued. */
const idsOf = (session: SessionAsked) => [...new Set([...(session.nativeId ? [session.nativeId] : []), ...(session.continued ?? [])])];

/** Each of `records` once by its path, a transcript reached by two folders being one. */
const onceEach = <R extends SessionRecord>(records: readonly R[]) => [...new Map(records.map((r) => [r.path, r])).values()];

/** The words of a throw. */
const wordsOf = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

/**
 * A finder of the records of `look`: in each session's own folder, the harness folder its task was handed, those beside them, the
 * runtime's own, the one its run file names and the harness's home, each listed once. A folder only the run file names was handed by no
 * caller: a record in it is left.
 */
const recordsOf = (keeper: Keeper, root: string, runs: Runs, look: Look) => {
  const layout = keeper.records;
  const ids = new Set(look.ids);
  if (!layout || !ids.size) return [];
  const asked = look.sessions.filter((s) => idsOf(s).length).map((s) => ({ name: s.name, ran: runs.folders(s.name) }));
  const own = asked.flatMap(({ name, ran }) => ran?.sessionFolder ?? layout.heldFolder?.(name) ?? []);
  const named = asked.flatMap(({ ran }) => ran?.harnessFolder ?? []);
  const handed = [
    ...look.sessions.flatMap((s) => s.harnessFolder ?? []),
    ...(look.folders ?? []),
    ...(layout.ours ? [layout.ours(root)] : []),
  ];
  const found = [
    ...[...new Set(own)].flatMap((folder) => layout.own?.(folder, ids) ?? []),
    ...[...new Set([...handed, ...named, layout.home()])].flatMap((folder) => layout.in(folder, ids)),
  ];
  return onceEach(found.map(recordsJudge(layout.users(), [...handed, ...own])));
};

/**
 * What a detached runner keeps of a session, off one listing of its run folder: the session's run file and every file beside it, each
 * named by the run's name and an end after a dot, a name with no dot being no session's, and its temp folder's path (`session-temp.ts`),
 * there or not.
 */
const sessionFiles = (keeper: Keeper, root: string, runs: Runs) => {
  const dir = path.join(root, 'runs', keeper.name);
  const listed = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  const byRun = new Map<string, string[]>();
  for (const f of listed) {
    const dot = f.indexOf('.');
    if (dot < 0) continue;
    byRun.set(f.slice(0, dot), [...(byRun.get(f.slice(0, dot)) ?? []), path.join(dir, f)]);
  }
  return (name: string) => [...(byRun.get(runs.fileName(name)) ?? []), sessionTempOf(root, name)];
};

/** A session's `files`, beside its run file, split into its log and streams (`output`, `isOutputFile`) and the rest (`files`). */
const outputApart = (files: readonly string[]) => ({
  files: files.filter((file) => !isOutputFile(file)),
  output: files.filter(isOutputFile),
});

/** The `recordsIn` and `removeRecords` of a harness that keeps records by `layout`. */
const recordVerbs = (keeper: Keeper, layout: RecordsLayout, root: string, runs: Runs) =>
  ({
    recordsIn: (folders) =>
      Effect.try({
        try: () => {
          const users = layout.users();
          const handed = [...new Set([...folders, ...(layout.ours ? [layout.ours(root)] : [])])];
          const [left, walked] = [handed.filter((f) => isUsersOwn(f, users)), handed.filter((f) => !isUsersOwn(f, users))];
          const judge = recordsJudge(users, handed);
          const records = walked.flatMap((folder) =>
            layout.in(folder).flatMap((found) => {
              const record = judge(found);
              const stat = fs.lstatSync(record.path, { throwIfNoEntry: false });
              return stat ? [{ ...record, folder, writtenAt: stat.mtimeMs }] : [];
            }),
          );
          return { records: onceEach(records), left };
        },
        catch: (cause) => new RunnerError({ verb: 'recordsIn', message: `${keeper.name}: ${wordsOf(cause)}` }),
      }),
    removeRecords: ({ ids, sessions, folders }) =>
      Effect.try({
        try: () => {
          const found = recordsOf(keeper, root, runs, { ids, sessions, folders });
          const removed = found.filter((r) => r.place === 'Handed');
          for (const record of removed) removeWhole(record.path);
          return { removed, left: found.filter((r) => r.place !== 'Handed') };
        },
        catch: (cause) => new RunnerError({ verb: 'removeRecords', message: `${keeper.name}: ${wordsOf(cause)}` }),
      }),
  }) satisfies Pick<RunnerOps, 'recordsIn' | 'removeRecords'>;

/**
 * A detached runner's verbs over what is kept of its sessions. `forget` removes a session's run file and every file beside it, its own
 * folder whole among them, and its temp folder, and leaves and names the harness's records; `kept` says the same files, its log and
 * streams apart, and the records; `recordsIn` and `removeRecords` are there for a harness that keeps records.
 * @param keeper The harness whose sessions they are.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs.
 * @param runs What the runner's file reads of a run.
 */
export const recordOps = (keeper: Keeper, root: string, runs: Runs) =>
  ({
    forget: (session, { dry }) =>
      Effect.suspend(() => {
        const files = sessionFiles(keeper, root, runs)(session.name);
        const left = recordsOf(keeper, root, runs, { sessions: [session], ids: idsOf(session) });
        const stays = () => left.filter((r) => fs.existsSync(r.path)).map((r) => r.path);
        return forgetFiles(keeper.name, files, stays, dry);
      }),
    kept: (sessions) =>
      Effect.suspend(() => {
        const files = sessionFiles(keeper, root, runs);
        const records = new Map<string, SessionRecord[]>();
        for (const record of recordsOf(keeper, root, runs, { sessions, ids: sessions.flatMap(idsOf) }))
          records.set(record.sessionId, [...(records.get(record.sessionId) ?? []), record]);
        return keptOf(keeper.name, sessions, (session) => ({
          ...outputApart(files(session.name)),
          records: idsOf(session).flatMap((id) => records.get(id) ?? []),
        }));
      }),
    ...(keeper.records ? recordVerbs(keeper, keeper.records, root, runs) : {}),
  }) satisfies Pick<RunnerOps, 'forget' | 'kept' | 'recordsIn' | 'removeRecords'>;
