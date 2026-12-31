/**
 * A Codex thread's rollout, read: where it is, and its records as events — the counterpart of
 * `harness/claude/transcript.ts`, for the `codex` spec (`harness/codex/codex.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { isFolder, isOwnFile, namesIn } from '../../core/own-bytes.ts';
import type { TranscriptEvent } from '../seam.ts';
import type { RecordsLayout } from '../records.ts';
import { isoTime, type RecordFolders } from '../transcript.ts';
import { codexHome, codexUsersHome } from './folder.ts';
import { Items, type RolloutItem, rolloutRecordOf } from './rollout.ts';

/** What a rollout Codex has compressed ends with, after its name. */
export const COMPRESSED = '.zst';

/** The rollouts found in the host's homes, by the home and the thread. */
const rollouts = new Map<string, string>();

/** The folders in `dir` named by a part of a date, the latest first; in a home a session wrote (`own`), none that is a link. */
const datedIn = (dir: string, own: boolean) =>
  namesIn(dir)
    .filter((name) => /^\d{2,4}$/.test(name))
    .sort()
    .reverse()
    .map((name) => path.join(dir, name))
    .filter((folder) => !own || isFolder(folder));

/**
 * The rollout of the thread `threadId` in the home `home`, its name ending in `end` after the id, the newest day first. An id, not a path:
 * an id with anything but what a thread id is made of (hex digits and `-`) finds none, so nothing else goes into a file name.
 */
const rolloutIn = (home: string, threadId: string, end = '', own = false) => {
  if (!/^[0-9a-f-]+$/.test(threadId)) return undefined;
  for (const year of datedIn(path.join(home, 'sessions'), own))
    for (const day of datedIn(year, own).flatMap((month) => datedIn(month, own))) {
      const name = namesIn(day)
        .sort()
        .reverse()
        .find((f) => f.startsWith('rollout-') && f.endsWith(`-${threadId}.jsonl${end}`));
      if (name !== undefined && (!own || isOwnFile(path.join(day, name)))) return path.join(day, name);
    }
  return undefined;
};

/** The rollout of `threadId` in the host's home `home`, remembered for that home once found. */
const hostRollout = (home: string, threadId: string) => {
  const key = JSON.stringify([home, threadId]);
  const known = rollouts.get(key);
  if (known !== undefined && fs.existsSync(known)) return known;
  const found = rolloutIn(home, threadId);
  if (found !== undefined) rollouts.set(key, found);
  return found;
};

/**
 * The rollout of the thread `threadId` in the home a session ran under, which it writes and may have replaced: each folder on the way is a
 * folder and no link, the run's own around it included, and the rollout a regular file. Undefined where it is not so.
 * @param home The session's own home (`SpawnRequest.sessionFolder`).
 * @param threadId The thread's id, as the session printed it.
 */
export const codexOwnRollout = (home: string, threadId: string) =>
  [path.dirname(home), home, path.join(home, 'sessions')].every(isFolder) ? rolloutIn(home, threadId, '', true) : undefined;

/**
 * What the host keeps of the thread `threadId` in its home `home`: its rollout, else the one Codex has compressed.
 * @param threadId The thread's id.
 * @param home The host's Codex home.
 */
export const codexKeptRollout = (threadId: string, home: string) => hostRollout(home, threadId) ?? rolloutIn(home, threadId, COMPRESSED);

/**
 * A Codex thread's rollout, where Codex keeps its own record of the conversation:
 * `<home>/sessions/YYYY/MM/DD/rollout-<local time>-<thread id>.jsonl`. Found by the thread
 * id — the `thread_id` of `exec --json`'s first event, which the worker keeps as the run's `nativeId` — in the session's own home while it
 * is there, then the host's its run file names, then the host's now, where a run that names none wrote it.
 * @param threadId The thread's id, as `exec --json` gave it.
 */
export const codexRolloutFile = (threadId: string, { sessionFolder, harnessFolder }: RecordFolders = {}) => {
  const own = sessionFolder === undefined ? undefined : codexOwnRollout(sessionFolder, threadId);
  if (own !== undefined) return own;
  const named = harnessFolder === undefined ? undefined : hostRollout(harnessFolder, threadId);
  return named ?? hostRollout(codexHome(), threadId);
};

/**
 * The rollout of a thread that Codex has compressed, which is there though no event is read of it: in the host's home the run file names,
 * then the host's now.
 * @param threadId The thread's id.
 * @param folders The folders the run file names, or undefined for none.
 */
export const codexCompressedRollout = (threadId: string, folders?: RecordFolders) =>
  [folders?.harnessFolder ?? codexHome(), codexHome()]
    .map((home) => rolloutIn(home, threadId, COMPRESSED))
    .find((file) => file !== undefined);

/** The records of the threads `ids`, each where `find` finds it. */
const foundBy = (ids: ReadonlySet<string> | undefined, find: (id: string) => string | undefined) =>
  [...(ids ?? [])].flatMap((sessionId) => {
    const file = find(sessionId);
    return file === undefined ? [] : [{ sessionId, path: file }];
  });

/**
 * Where Codex keeps its records of its threads: a rollout for each, or the one it has compressed, in the host's own home, and in a walled
 * session's own until the host has taken it back. One is found by its thread's id alone, so a folder asked for every record names none.
 */
export const codexRecords = {
  in: (folder, ids) => foundBy(ids, (id) => codexKeptRollout(id, folder)),
  own: (sessionFolder, ids) => foundBy(ids, (id) => codexOwnRollout(sessionFolder, id)),
  home: codexHome,
  users: () => [codexUsersHome(), codexHome()].flatMap((folder) => [folder, path.join(folder, 'sessions')]),
} satisfies RecordsLayout;

/** The text of a list of content blocks, as far as each has any. */
const textsOf = (blocks: readonly (string | { readonly text?: string })[] | undefined) =>
  (blocks ?? []).map((b) => (typeof b === 'string' ? b : b.text)).filter((t): t is string => t !== undefined);

/** A completed thread item as events, under `id` and at `at`. */
const itemEvents = (item: RolloutItem, id: string, at: string) => {
  if (Items.guards.UserMessage(item))
    return [
      { id, at, role: 'user', kind: 'text', text: textsOf(item.content).join('\n') },
    ] satisfies TranscriptEvent[] as TranscriptEvent[];
  if (Items.guards.AgentMessage(item))
    return [
      { id, at, role: 'assistant', kind: 'text', text: textsOf(item.content).join('\n') },
    ] satisfies TranscriptEvent[] as TranscriptEvent[];
  if (Items.guards.Reasoning(item)) {
    const text = [...textsOf(item.summary_text), ...textsOf(item.raw_content)].join('\n');
    return [{ id, at, role: 'assistant', kind: 'thinking', ...(text ? { text } : {}) }] satisfies TranscriptEvent[] as TranscriptEvent[];
  }
  if (Items.guards.CommandExecution(item)) {
    return [
      { id, at, role: 'assistant', kind: 'tool_use', tool: { name: 'CommandExecution', input: { command: item.command, cwd: item.cwd } } },
      {
        id,
        at,
        role: 'user',
        kind: 'tool_result',
        result: { text: item.aggregated_output ?? '', isError: !(item.status === 'completed' && item.exit_code === 0) },
      },
    ] satisfies TranscriptEvent[] as TranscriptEvent[];
  }
  if (Items.guards.FileChange(item)) {
    return [
      { id, at, role: 'assistant', kind: 'tool_use', tool: { name: 'FileChange', input: { changes: item.changes } } },
      {
        id,
        at,
        role: 'user',
        kind: 'tool_result',
        result: {
          text: [item.stdout, item.stderr].filter((s) => s !== undefined && s !== '').join('\n'),
          isError: item.status !== 'completed',
        },
      },
    ] satisfies TranscriptEvent[] as TranscriptEvent[];
  }
  return [{ id, at, role: 'system', kind: 'system', text: `[${String(item.type)}]` }] satisfies TranscriptEvent[] as TranscriptEvent[];
};

/**
 * One record of a Codex rollout as events.
 *
 * A rollout says most things twice: once as the model was given them (`response_item`) and once as the
 * thread items Codex itself shows (`event_msg` / `item_completed`). The items are read, because they are
 * what a person would be shown:
 *
 * - `UserMessage` is the prompt alone. As the model is given it, it comes among instructions and context
 *   Codex injects — developer messages, plugin lists — which are no more the conversation than Claude
 *   Code's system prompt, which its transcript does not hold either.
 * - `CommandExecution` is the command that ran, with its exit code and status. The model's own call is an
 *   `exec` tool whose input is a script that runs commands, and its output says "Script completed" when a
 *   command in it exited 2 — so it could not say whether a result was an error.
 * - `FileChange` is the files a patch changed, with its status.
 *
 * What the records do not allow, and so is not given: the text of any thinking (reasoning is written
 * encrypted, and its summaries are empty), and when a command or a change began — an item is written once
 * it has completed, so its call and its result carry that one time, and one still running is not there.
 * `task_complete` is a system event, its error's message when it has one. An item of a type not read here
 * is a system event naming it, rather than nothing. A record with no time gives nothing.
 *
 * A record of those two kinds is decoded (`rollout.ts`) before anything is read of it, and one that does not decode throws an
 * `Error` naming the line by its offset, in `file` when it is given, its kind, its field and the fix: the rollout is refused, never
 * read as saying nothing. Any other value — another kind, no object — gives nothing, unread.
 * @param entry A record of the rollout, parsed from its JSON line, of any shape.
 * @param offset Where the record's line starts in the rollout, in bytes: its events' fallback id, and where a refusal says it is.
 * @param file The rollout's path, named in a refusal; undefined to say only the rollout.
 */
export const codexRolloutEvents = (entry: unknown, offset: number, file?: string) => {
  const where = `the line at byte ${offset} of ${file ? `the rollout \`${file}\`` : 'the rollout'}`;
  const read = rolloutRecordOf(entry, where);
  if (read === undefined) return [] satisfies TranscriptEvent[] as TranscriptEvent[];
  if ('wrong' in read) throw new Error(read.wrong);
  const at = isoTime(read.record.timestamp);
  if (!at) return [] satisfies TranscriptEvent[] as TranscriptEvent[];
  if (read.kind === 'event_msg task_complete') {
    const { turn_id: turn, error } = read.record.payload;
    return [
      {
        id: turn === undefined ? `@${offset}` : `${turn}:complete`,
        at,
        role: 'system',
        kind: 'system',
        text: error?.message ?? 'task_complete',
      },
    ] satisfies TranscriptEvent[] as TranscriptEvent[];
  }
  const { item } = read.record.payload;
  return (item ? itemEvents(item, item.id || `@${offset}`, at) : []) satisfies TranscriptEvent[];
};
