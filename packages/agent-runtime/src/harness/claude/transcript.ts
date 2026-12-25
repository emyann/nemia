/**
 * A Claude Code session's transcript, read: where it is, the closeout it gave, its lines as events, and what it
 * consumed. Read by the runners that run Claude Code — a job (`harness/claude/code.ts`) and a held session (`attached.ts`) — and
 * `renderTranscript` by the Agent SDK's (`harness/sdk.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { originOf, type TranscriptEvent, type TranscriptOriginKind } from '../seam.ts';
import { ownOpened } from '../../core/own-bytes.ts';
import { isoTime, type RecordFolders } from '../transcript.ts';
import { claudeFolderOf } from './folder.ts';
import { Attachments, Blocks, type ContentBlock, decodeLine, type Line, lineOf, ResultTexts, writtenAt } from './lines.ts';

/**
 * The folders of the host Claude Code's transcripts of a task are under, each one folder per project (`projects` in a config folder): the
 * task's harness folder first, then the engine's own, where a session filed before the folders was written.
 */
const projectsOf = (folder: string | undefined) =>
  [...new Set([claudeFolderOf(folder), claudeFolderOf(undefined)])].map((f) => path.join(f, 'projects'));

/** Whether a Claude Code session's id is one to name a file by: it is read off what the session printed, so no other names a path. */
const isPlainId = (sessionId: string) => /^[A-Za-z0-9_-]+$/.test(sessionId);

/** What is at `at` itself, no link followed: undefined where nothing is, and where a session took the modes off a folder on the way. */
const itself = (at: string) => {
  try {
    return fs.lstatSync(at, { throwIfNoEntry: false });
  } catch {
    return undefined;
  }
};

/**
 * Whether `dir` is a folder itself, a link to one being none, and so is one that cannot be asked about.
 * @param dir The path asked about.
 */
export const isFolder = (dir: string) => itself(dir)?.isDirectory() === true;

/** The projects of a session's config folder `folder`: none where it, the run's own around it or its `projects` is no real folder. */
const ownProjects = (folder: string) => {
  const projects = path.join(folder, 'projects');
  if (![path.dirname(folder), folder, projects].every(isFolder)) return [];
  return listed(projects)
    .map((d) => path.join(projects, d))
    .filter(isFolder);
};

/**
 * The transcript of the session `sessionId` in its own config folder `folder`, which the session writes and may have replaced: each folder
 * on the way is a folder and no link, the run's own around it included, and the transcript a regular file. Undefined where it is not so.
 * @param folder The session's own config folder (`SpawnRequest.sessionFolder`).
 * @param sessionId The Claude Code session's id, its transcript's file name.
 */
export const claudeOwnTranscript = (folder: string, sessionId: string) => {
  if (!isPlainId(sessionId)) return undefined;
  return ownProjects(folder)
    .map((project) => path.join(project, `${sessionId}.jsonl`))
    .find((file) => itself(file)?.isFile() === true);
};

const transcripts = new Map<string, string>();

/**
 * Where the host keeps a Claude Code session's transcript, or `undefined` while none does. Each folder is asked in its order, and what was
 * found in one is remembered for that one alone: a conversation begun in the engine's folder is taken back into the harness folder.
 */
const keptTranscript = (sessionId: string, folder: string | undefined) => {
  for (const projects of projectsOf(folder)) {
    const key = JSON.stringify([projects, sessionId]);
    const known = transcripts.get(key);
    if (known && fs.existsSync(known)) return known;
    for (const d of listed(projects)) {
      const f = path.join(projects, d, `${sessionId}.jsonl`);
      if (fs.existsSync(f)) {
        transcripts.set(key, f);
        return f;
      }
    }
  }
  return undefined;
};

/** Where a Claude Code session's transcript is: in its own folder while it is there, else where the host keeps it. */
const transcriptFile = (sessionId: string, { sessionFolder, harnessFolder }: RecordFolders = {}) => {
  if (!isPlainId(sessionId)) return undefined;
  const own = sessionFolder === undefined ? undefined : claudeOwnTranscript(sessionFolder, sessionId);
  return own ?? keptTranscript(sessionId, harnessFolder);
};

/**
 * Carries a session started before its task had a harness folder into that folder, for a session of no wall, which runs under it: Claude
 * Code, which looks for a session it resumes under the config folder it runs in, finds it: the session's transcript and the folder beside
 * it, copied from the engine's own projects to the same project folder of `folder` where it has none there. Never throws.
 * @param folder The task's harness folder, or undefined for the engine's own, which needs nothing carried.
 * @param sessionId The Claude Code session to resume.
 */
export const claudeTranscriptCarried = (folder: string | undefined, sessionId: string) => {
  if (folder === undefined || !isPlainId(sessionId)) return;
  const [own, engines] = [path.join(claudeFolderOf(folder), 'projects'), path.join(claudeFolderOf(undefined), 'projects')];
  if (own === engines) return;
  for (const d of listed(engines)) {
    for (const name of [`${sessionId}.jsonl`, sessionId]) {
      const from = path.join(engines, d, name);
      const to = path.join(own, d, name);
      if (!fs.existsSync(from) || fs.existsSync(to)) continue;
      try {
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.cpSync(from, to, { recursive: true, force: false });
      } catch {
        continue;
      }
    }
  }
};

/** The names in `dir`, none where it cannot be listed. */
const listed = (dir: string) => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};

/**
 * Claude Code's record of each session of `sessionIds`, by id: its transcript, and the folder beside it named by the same id
 * where it keeps one. Found in one pass over the project folders, each listed once, whatever the count of ids; an id no folder
 * holds has no key, and a record under an id not asked is never named.
 */
const transcriptRecords = (sessionIds: readonly string[], folders: readonly RecordFolders[] = []) => {
  const asked = new Set(sessionIds);
  const found = new Map<string, string[]>();
  if (!asked.size) return found;
  const own = folders.flatMap(({ sessionFolder }) => (sessionFolder === undefined ? [] : ownProjects(sessionFolder)));
  const hosts = folders.flatMap(({ harnessFolder }) => (harnessFolder === undefined ? [] : [path.join(harnessFolder, 'projects')]));
  const kept = [...new Set([...hosts, ...projectsOf(undefined)])].flatMap((projects) =>
    listed(projects).map((d) => path.join(projects, d)),
  );
  for (const project of new Set([...own, ...kept])) {
    for (const name of listed(project)) {
      const id = name.endsWith('.jsonl') ? name.slice(0, -6) : name;
      if (asked.has(id)) found.set(id, [...(found.get(id) ?? []), path.join(project, name)]);
    }
  }
  return found;
};

/**
 * When a Claude Code session's transcript was last written: its file's mtime in whole milliseconds, as the Agent SDK's
 * getSessionInfo gives it, read by a stat that reads none of its bytes; `undefined` while no project folder holds it, or when the
 * stat fails.
 * Exported only for the tests that import it.
 * @param sessionId The Claude Code session's id, its transcript's file name.
 * @param folder The task's harness folder, or undefined for the engine's own.
 */
export const transcriptWrittenAt = async (sessionId: string, folder?: string) => {
  const file = transcriptFile(sessionId, { harnessFolder: folder });
  if (!file) return undefined;
  try {
    return Math.trunc((await fs.promises.stat(file)).mtimeMs);
  } catch {
    return undefined;
  }
};

/** Where line `i` of a transcript is, in a refusal's words: in `file` when it is given. */
const lineAt = (i: number, file?: string) => `line ${i + 1} of ${file ? `the transcript \`${file}\`` : 'the transcript'}`;

type BlockOf<T extends string> = Extract<ContentBlock, { type: T }>;

/**
 * A Claude Code session's transcript file, for the runners that read one by a spec (`claudeJobSpec`).
 * @param sessionId The Claude Code session's id, its transcript's file name.
 * @param folders The folders its run file names, looked in before the engine's own; absent, the engine's own alone.
 */
export const claudeTranscriptFile = (sessionId: string, folders?: RecordFolders) => transcriptFile(sessionId, folders);

/**
 * A detached spec's `transcript.records` for Claude Code: `transcriptRecords`.
 * @param sessionIds The Claude Code sessions' ids whose transcript files are looked for.
 * @param folders The folders their run files name, searched beside the engine's own.
 */
export const claudeTranscriptRecords = (sessionIds: readonly string[], folders?: readonly RecordFolders[]) =>
  transcriptRecords(sessionIds, folders);

/** A tool result's content as text: a string as it is, a list of blocks as their text, naming any that is not text. */
const resultText = (content: BlockOf<'tool_result'>['content']) =>
  typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content.map((b) => (ResultTexts.guards.text(b) && b.text !== undefined ? b.text : `[${b.type}]`)).join('\n')
      : '';

/**
 * One content block of a conversation line said by `role` at `at` as events, its id the line's `id` and its place `i` when it has none.
 * `origin` is where the line said its words came from, carried onto the text events of a `user` line and no other.
 */
const blockEvents = (
  block: ContentBlock,
  i: number,
  id: string,
  at: string,
  role: TranscriptEvent['role'],
  origin?: { kind: TranscriptOriginKind },
) => {
  const said = (text: string) =>
    ({
      id: `${id}:${i}`,
      at,
      role,
      kind: role === 'system' ? 'system' : 'text',
      text,
      ...(origin ? { origin } : {}),
    }) satisfies TranscriptEvent;
  if (Blocks.guards.text(block)) return [said(block.text ?? '')] satisfies TranscriptEvent[] as TranscriptEvent[];
  if (Blocks.guards.thinking(block) || Blocks.guards.redacted_thinking(block)) {
    return [
      { id: `${id}:${i}`, at, role, kind: 'thinking', ...(block.thinking ? { text: block.thinking } : {}) },
    ] satisfies TranscriptEvent[] as TranscriptEvent[];
  }
  if (Blocks.guards.tool_use(block)) {
    return [
      { id: block.id ?? `${id}:${i}`, at, role, kind: 'tool_use', tool: { name: String(block.name), input: block.input } },
    ] satisfies TranscriptEvent[] as TranscriptEvent[];
  }
  if (Blocks.guards.tool_result(block)) {
    return [
      {
        id: block.tool_use_id ?? `${id}:${i}`,
        at,
        role,
        kind: 'tool_result',
        result: { text: resultText(block.content), isError: block.is_error === true },
      },
    ] satisfies TranscriptEvent[] as TranscriptEvent[];
  }
  return [said(`[${block.type}]`)] satisfies TranscriptEvent[] as TranscriptEvent[];
};

/** A `queued_command` attachment as events: words sent in by a peer as `system`, the session's own user's as `user`, anything else none. */
const queuedEvents = (line: Line<'attachment'>, id: string, at: string) => {
  const a = line.attachment;
  if (a === undefined || !Attachments.guards.queued_command(a) || typeof a.prompt !== 'string')
    return [] satisfies TranscriptEvent[] as TranscriptEvent[];
  const from = a.origin?.kind;
  if (from === 'peer') return [{ id, at, role: 'system', kind: 'system', text: a.prompt }] satisfies TranscriptEvent[] as TranscriptEvent[];
  return (a.commandMode === 'prompt' && (from === 'human' || from === undefined)
    ? [{ id, at, role: 'user', kind: 'text', text: a.prompt }]
    : []) satisfies TranscriptEvent[] as TranscriptEvent[];
};

/**
 * One line of a Claude Code transcript as events. A `user` or `assistant` line gives one per content
 * block, a `system` line one of its own, a message another process sent while the session was working
 * one `system` event, and any other line — a title, another attachment, a file-history snapshot — none.
 * Pure, so both runners that read Claude Code's transcripts share it.
 *
 * Read as Claude Code writes them: every conversation line carries a `uuid` and a `timestamp`; a line nearly always holds one
 * block, so a block's id is the line's `uuid` and its place in it; a `tool_result` sits in a `user`
 * line and names its call by `tool_use_id`; and thinking is often written with its text empty, which
 * gives a thinking event with no `text` rather than an invented one. A line the harness itself put into
 * the conversation (`isMeta`, like "Continue from where you left off.") is `system`. A subagent's line
 * (`isSidechain`) is left out, as the SDK's reading leaves it. A block of a type not read here is a
 * `text` event naming it, as `renderTranscript` names one. A line with no time gives nothing: a time
 * made up for one would be a lie about when it was said.
 *
 * Words another process put into the session — a peer's `SendMessage`, or `say` to a `--bg` session's
 * inbox — are written two ways. Arriving while it works, as an `attachment`
 * line whose `queued_command` carries the words as `prompt` and a `peer` origin: read here as a `system`
 * event with those words, since the model is handed them as a reminder, not as its user's. Arriving while it
 * is idle, as the `isMeta` user line that starts its next turn, wrapped in Claude Code's own sentence about
 * where it came from: read as any `isMeta` line is.
 *
 * A `user` line's own `origin` is carried onto its text events (`kind: 'human'` for a person writing into the session itself, a
 * claude.ai bridge among them), and onto no other line's: words the host pushed on the session's input carry none, so a caller that
 * pushed them knows which words are the session's own user's.
 *
 * Words the session's own user said while it worked are the same attachment with the user's origin: `human` for a person
 * typing into it, and none at all for a job's next message on its stdin (`-p --input-format stream-json`, which Claude
 * Code renders to the model as "The user sent a new message while you were working"). Read as a `user`
 * text event, as the words that started the turn are. A queued command that is not a prompt — Claude Code's notice that
 * a task it ran in the background ended (`task-notification`) — gives nothing.
 *
 * A line of those four types is decoded (`lines.ts`) before anything is read of it, a subagent's included, and one that does not
 * decode throws an `Error` naming the line by its offset, in `file` when it is given, its field and the fix: the transcript is refused,
 * never read as saying nothing. Any other value — another type, no object — gives nothing, unread.
 * @param entry The transcript line, parsed from its JSON.
 * @param offset The line's offset in the transcript, in bytes.
 * @param file The transcript's path, named in a refusal; absent, the refusal says only the transcript.
 */
export const claudeTranscriptEvents = (entry: unknown, offset: number, file?: string) => {
  const where = `the line at byte ${offset} of ${file ? `the transcript \`${file}\`` : 'the transcript'}`;
  const read = decodeLine(entry, ['user', 'assistant', 'system', 'attachment'], where);
  if (read === undefined) return [] satisfies TranscriptEvent[] as TranscriptEvent[];
  if ('wrong' in read) throw new Error(read.wrong);
  const { line } = read;
  const at = isoTime(line.timestamp);
  if (!at || line.isSidechain === true) return [] satisfies TranscriptEvent[] as TranscriptEvent[];
  const id = line.uuid || `@${offset}`;
  if (line.type === 'system')
    return [
      { id, at, role: 'system', kind: 'system', text: line.content ?? line.subtype ?? 'system' },
    ] satisfies TranscriptEvent[] as TranscriptEvent[];
  if (line.type === 'attachment') return queuedEvents(line, id, at) satisfies TranscriptEvent[];
  const role = line.isMeta === true ? 'system' : line.type;
  const from =
    line.type === 'user' && role === 'user' && typeof line.origin?.kind === 'string' ? { kind: originOf(line.origin.kind) } : undefined;
  const content = line.message.content;
  if (typeof content === 'string')
    return [
      { id: `${id}:0`, at, role, kind: role === 'system' ? 'system' : 'text', text: content, ...(from ? { origin: from } : {}) },
    ] satisfies TranscriptEvent[] as TranscriptEvent[];
  return (content ?? []).flatMap<TranscriptEvent>((block, i) => blockEvents(block, i, id, at, role, from)) satisfies TranscriptEvent[];
};

/**
 * One `cost-state` line: the session's totals as its process exited, and when that count began. Its tokens are every model's
 * in `modelUsage` together, input as a response's are counted (`transcriptUsage`): uncached, cache writes and cache reads.
 */
type CostState = {
  costUsd?: number;
  apiMs?: number;
  toolMs?: number;
  startTime?: number;
  unpriced: boolean;
} & Tokens;

/** An attempt's tokens: its input in three classes and in their sum, and its output. */
type Tokens = { inputTokens?: number; uncachedTokens?: number; cacheWriteTokens?: number; cacheReadTokens?: number; outputTokens?: number };

/** The tokens of a `cost-state`'s `modelUsage`, every model's together — or none, when any model's count is not all there. */
const tokensOf = (modelUsage: Line<'cost-state'>['modelUsage']) => {
  if (modelUsage === undefined) return {};
  const sum = { uncachedTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 };
  for (const m of Object.values(modelUsage)) {
    if (m.inputTokens === undefined || m.cacheReadInputTokens === undefined) return {};
    if (m.cacheCreationInputTokens === undefined || m.outputTokens === undefined) return {};
    sum.uncachedTokens += m.inputTokens;
    sum.cacheReadTokens += m.cacheReadInputTokens;
    sum.cacheWriteTokens += m.cacheCreationInputTokens;
    sum.outputTokens += m.outputTokens;
  }
  return { inputTokens: sum.uncachedTokens + sum.cacheReadTokens + sum.cacheWriteTokens, ...sum };
};

/** A decoded `cost-state` line as what it says the session cost. */
const costStateOf = (line: Line<'cost-state'>) => ({
  costUsd: line.totalCostUSD,
  apiMs: line.totalAPIDuration,
  toolMs: line.totalToolDuration,
  ...tokensOf(line.modelUsage),
  startTime: line.startTime,
  unpriced: line.hasUnknownModelCost === true,
});

/**
 * How far a `cost-state`'s `startTime` may be before the attempt's start, or after its first line, and still be the count this
 * attempt began. Claude Code starts counting a moment before or after it registers the session, and before its first line —
 * however late the process started — a count carried on from an earlier process of the session began minutes before, and a
 * process Claude Code respawned a long-lived attempt in starts a count of its own, ten seconds or more after that first line.
 */
const COST_START_SLACK_MS = 5_000;

/**
 * An attempt's cost, from the `cost-state` lines around it: the last written after its first line, less the one the
 * session had written before that, when its count was carried on from it.
 *
 * Claude Code writes the line twice as a session's process exits — `claude stop` returns once it has — never per turn,
 * and with no time of its own, so a line belongs to the attempt whose lines it follows. And `--resume` carries the count
 * on: every continuation of a session writes its running total under its first process's `startTime`. So
 * a continuation's own cost is its total less its session's total when it began — the difference is recorded, not the
 * session's total, so an attempt's cost is its own, as its tokens are, and as a resumed `claude -p` reports its own.
 *
 * Absent, never 0: while no line has been written since the attempt began (its process has not exited); when the count
 * was carried on from a total this transcript does not show; when the count began after the attempt's first line — a process Claude
 * Code respawned the attempt in counts its own turns alone, and its predecessor, killed, wrote none — so a cost too low is
 * never read as the attempt's; and, for `costUsd`, when the harness could not price a
 * model the session used — a total too low reads as the whole cost, so none is given, and `unpricedModel` says why.
 *
 * `since` is when the attempt began, `begunAt` when its first line was written; `tokens`: its tokens too, the same way — for an
 * attempt whose transcript cannot count them (`transcriptUsage`).
 */
const costOf = ({ before, after, begunAt }: Pick<Attempt, 'before' | 'after' | 'begunAt'>, since: number, tokens = false) => {
  if (after?.startTime === undefined || !(after.startTime <= begunAt + COST_START_SLACK_MS)) return {};
  const carried = after.startTime < since - COST_START_SLACK_MS;
  const base = carried && before?.startTime === after.startTime ? before : undefined;
  if (carried && !base) return {};
  const own = (key: 'costUsd' | 'apiMs' | 'toolMs' | keyof Tokens) => {
    const total = after[key];
    const was = base ? base[key] : 0;
    if (total === undefined || was === undefined || total < was) return undefined;
    return base ? Number((total - was).toFixed(6)) : total;
  };
  const unpriced = after.unpriced || base?.unpriced === true;
  const [costUsd, apiMs, toolMs] = [own('costUsd'), own('apiMs'), own('toolMs')];
  const counts = tokens
    ? {
        inputTokens: own('inputTokens'),
        uncachedTokens: own('uncachedTokens'),
        cacheWriteTokens: own('cacheWriteTokens'),
        cacheReadTokens: own('cacheReadTokens'),
        outputTokens: own('outputTokens'),
      }
    : undefined;
  return {
    ...(counts && Object.values(counts).every((c) => c !== undefined) ? counts : {}),
    ...(costUsd !== undefined && !unpriced ? { costUsd } : {}),
    ...(apiMs !== undefined ? { apiMs } : {}),
    ...(toolMs !== undefined ? { toolMs } : {}),
    ...(unpriced ? { unpricedModel: true as const } : {}),
  };
};

/**
 * What a session consumed, read from its transcript: the responses made at or after `since`, and what Claude Code said
 * the attempt cost (`costOf`).
 *
 * `since` is the session's own start, from the harness's registry, or a long-lived attempt's, as its journal gives it: the
 * responses of every process Claude Code respawned it in are its own. A resumed transcript holds its
 * parent's whole conversation under the child's id, with the parent's timestamps, so counted whole
 * a continuation would report its parent's work as its own. A response is written as one line per
 * content block, each repeating its `message.id` and `usage`, so responses are counted once, by id. Tokens are given only when every
 * counted response carried them.
 *
 * The attempt's lines begin at the first line whose own time is at or after `since`, and end where the session was
 * continued under another name (an `agent-name` line naming another): a session its registry still lists after it
 * ended can have been resumed by a later task since, and what that task spent is not this attempt's.
 *
 * An attempt that compacted its conversation — a `compact_boundary` among its lines — made a call for each summary that
 * writes no `assistant` line, so its responses undercount it. Its tokens are the
 * `cost-state`'s instead, its own share as its cost is, and none until one is written.
 *
 * The input is counted in its three classes — `input_tokens` uncached, `cache_creation_input_tokens` written to the
 * cache, `cache_read_input_tokens` read from it — and `inputTokens` is their sum. The peak is the largest of the three
 * together on any one of the attempt's responses, or on the summary call of any of its compactions, whose context Claude
 * Code writes on the boundary (`compactMetadata.preTokens`: at or a few thousand past the last response before it). A
 * resumed attempt's first response reads its parent's conversation, and its peak keeps that. Only a boundary after the
 * attempt began counts: a resumed transcript carries its parent's last boundary, and that summary is not this attempt's.
 *
 * `compactions` counts the attempt's own boundaries: a session compacts well short of its window, so its peak never
 * says it reached it. And the attempt's first response is kept apart — its context and its cache write — since that is
 * where a continuation either reads its parent's conversation from the cache or writes it there again.
 *
 * A line that is not JSON is skipped. Each line read here of a kind `lines.ts` decodes — a `cost-state`, an `agent-name`, a
 * `compact_boundary`, an attempt's `assistant` line, and the `timestamp` of a line before the attempt begins — is decoded, and one
 * that does not decode throws an `Error` naming the line, in `file` when it is given, its field and the fix: never read as nothing.
 * Exported only for the tests that import it.
 * @param jsonl The transcript's text, one JSON line each.
 * @param since When the attempt began, in ms since the epoch.
 * @param file The transcript's path, named in a refusal; absent, the refusal says only the transcript.
 */
export const transcriptUsage = (jsonl: string, since: number, file?: string) => {
  const attempt = attemptIn(jsonl, since, file);
  const { responses, toolCalls, compactions, summarised } = attempt;
  const counted = [...responses.values()];
  const measured = counted.filter((c) => c !== null);
  const all = measured.length === counted.length;
  const total = (key: 'uncached' | 'write' | 'read' | 'output') => measured.reduce((t, c) => t + c[key], 0);
  const peak = measured.reduce((most, c) => Math.max(most, c.uncached + c.write + c.read), summarised);
  const compacted = compactions > 0;
  const first = counted[0];
  return {
    responses: responses.size,
    toolCalls: toolCalls.size,
    ...(all && !compacted
      ? {
          inputTokens: total('uncached') + total('write') + total('read'),
          uncachedTokens: total('uncached'),
          cacheWriteTokens: total('write'),
          cacheReadTokens: total('read'),
          outputTokens: total('output'),
        }
      : {}),
    ...(all && peak > 0 ? { peakContextTokens: peak } : {}),
    ...(first ? { firstContextTokens: first.uncached + first.write + first.read, firstCacheWriteTokens: first.write } : {}),
    ...(compacted ? { compactions } : {}),
    ...costOf(attempt, since, compacted),
  };
};

/** One response's counts, or `null` when it was written without its input and output tokens. */
type Response = { uncached: number; write: number; read: number; output: number } | null;

/** The counts of a decoded `assistant` line's response (`Response`). */
const responseOf = ({ message: { usage: u } }: Line<'assistant'>) =>
  u?.input_tokens !== undefined && u.output_tokens !== undefined
    ? { uncached: u.input_tokens, write: u.cache_creation_input_tokens ?? 0, read: u.cache_read_input_tokens ?? 0, output: u.output_tokens }
    : null;

/**
 * What `transcriptUsage` reads of an attempt: its responses by id and its tool calls by id, the `cost-state` lines before and after
 * it began, whether it has begun and when its first line was written (`NaN` until one is), its compactions with the largest context
 * one of them summarised, and the name it runs under.
 */
type Attempt = {
  responses: Map<string, Response>;
  toolCalls: Set<string>;
  before?: CostState;
  after?: CostState;
  begun: boolean;
  begunAt: number;
  compactions: number;
  summarised: number;
  name?: string;
};

/** What `transcriptUsage` reads of an attempt (`Attempt`), in one pass over its transcript, from its first line to its last. */
const attemptIn = (jsonl: string, since: number, file?: string) => {
  const attempt: Attempt = { responses: new Map(), toolCalls: new Set(), begun: false, begunAt: NaN, compactions: 0, summarised: 0 };
  for (const [i, text] of jsonl.split('\n').entries()) if (!took(attempt, text, since, () => lineAt(i, file))) break;
  return attempt;
};

/**
 * One transcript line taken into `a`, `where` it is: `false` when it says the session was continued under another name, which
 * ends the attempt, and `true` otherwise.
 */
const took = (a: Attempt, text: string, since: number, where: () => string) => {
  const state = text.includes('"cost-state"') ? lineOf(text, ['cost-state'], where()) : undefined;
  if (state) {
    if (a.begun) a.after = costStateOf(state);
    else a.before = costStateOf(state);
    return true;
  }
  const named = text.includes('"agent-name"') ? lineOf(text, ['agent-name'], where())?.agentName : undefined;
  if (named !== undefined) {
    if (a.begun && a.name !== undefined && named !== a.name) return false;
    a.name = named;
    return true;
  }
  if (!a.begun && text.includes('"timestamp"')) {
    a.begunAt = writtenAt(text, where()) ?? NaN;
    a.begun = a.begunAt >= since;
  }
  if (a.begun) tookSaid(a, text, since, where);
  return true;
};

/** A line of a begun attempt taken into `a`, `where` it is: a `compact_boundary`, or a response made at or after `since`. */
const tookSaid = (a: Attempt, text: string, since: number, where: () => string) => {
  const boundary = text.includes('"compact_boundary"') ? lineOf(text, ['system'], where()) : undefined;
  if (boundary?.subtype === 'compact_boundary') {
    a.compactions += 1;
    a.summarised = Math.max(a.summarised, boundary.compactMetadata?.preTokens ?? 0);
  }
  const response = text.includes('"assistant"') ? lineOf(text, ['assistant'], where()) : undefined;
  if (!response?.message.id || !(Date.parse(response.timestamp ?? '') >= since)) return;
  a.responses.set(response.message.id, responseOf(response));
  const content = response.message.content;
  for (const call of Array.isArray(content) ? content.filter(Blocks.guards.tool_use) : []) if (call.id) a.toolCalls.add(call.id);
};

/**
 * What the latest `budget_usd` line of `text` says, read from its last line back: the spend it says, when it was written at or after
 * `since`; `'before'` when the latest was written before it, a line a resumed transcript carries from its parent; `undefined` when
 * `text` holds none. A line that does not decode throws, as `lineOf` does.
 */
const latestSpent = (text: string, since: number, file?: string) => {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (line === undefined || !line.includes('"budget_usd"')) continue;
    const read = lineOf(line, ['attachment'], `a line of ${file ? `the transcript \`${file}\`` : 'the transcript'}`);
    const said = read?.attachment;
    const at = isoTime(read?.timestamp);
    if (said?.type !== 'budget_usd' || !('used' in said) || at === undefined) continue;
    return Date.parse(at) >= since ? { usd: said.used, capUsd: said.total, at } : 'before';
  }
  return undefined;
};

/** How much of a transcript's end `claudeTranscriptSpent` reads at most: a `budget_usd` line is written before every request. */
const SPENT_SCAN_BYTES = 8 * 1024 * 1024;
/** How much of a transcript's end it reads first, doubled while no `budget_usd` line is found. */
const SPENT_FIRST_BYTES = 256 * 1024;

/**
 * What an attempt of a Claude Code session has spent so far, read from the end of its transcript `file`: its last
 * 256 KiB first, then twice as much each time no `budget_usd` line is found, up to 8 MiB, the line torn at the cut left out. Undefined
 * where none is found there, or the file cannot be read.
 * @param file The transcript's path.
 * @param since When the attempt began, in ms since the epoch.
 */
export const claudeTranscriptSpent = (file: string, since: number) => {
  for (let want = SPENT_FIRST_BYTES; ; want *= 2) {
    const end = transcriptEnd(file, Math.min(want, SPENT_SCAN_BYTES));
    if (end === undefined) return undefined;
    const said = latestSpent(end.whole ? end.text : end.text.slice(end.text.indexOf('\n') + 1), since, file);
    if (said !== undefined) return said === 'before' ? undefined : said;
    if (end.whole || want >= SPENT_SCAN_BYTES) return undefined;
  }
};

/** The last `bytes` of `file` as text, and whether that is the whole of it; undefined where it cannot be read. */
const transcriptEnd = (file: string, bytes: number) => {
  let fd: number | undefined;
  try {
    fd = ownOpened(file);
    if (fd === undefined) return undefined;
    const size = fs.fstatSync(fd).size;
    const take = Math.min(size, bytes);
    const buf = Buffer.alloc(take);
    fs.readSync(fd, buf, 0, take, size - take);
    return { text: buf.toString('utf8'), whole: take === size };
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
};

/**
 * One line per message of the Agent SDK's. Its messages vary in shape, so every field is read as one that may be absent.
 * @param messages The SDK's messages, unchecked.
 */
export const renderTranscript = (messages: readonly unknown[]) =>
  messages
    .map((m) => {
      const msg = m as { type?: string; message?: { content?: unknown } };
      const content = msg.message?.content;
      const text = Array.isArray(content)
        ? content
            .map((b) => {
              const block = b as { type?: string; text?: string; name?: string };
              return block.type === 'text' ? block.text : block.type === 'tool_use' ? `[${block.name}]` : `[${block.type}]`;
            })
            .join(' ')
        : typeof content === 'string'
          ? content
          : '';
      return `${(msg.type ?? '?').padEnd(9)} ${text.replace(/\s+/g, ' ').slice(0, 160)}`;
    })
    .join('\n');
