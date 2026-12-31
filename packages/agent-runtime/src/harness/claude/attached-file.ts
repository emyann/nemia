/**
 * An attached session's face to every other process: its run file under `<root>/runs/attached/`, written by the process that holds the
 * session alone, and the files another process writes beside it, each its own: a stop (`<name>.stop`), the words said to the session
 * (`<name>.say.jsonl`, appended, which its holder hands it as it looks), the person's answers to the questions it holds open
 * (`<name>.answers.jsonl`, appended by the answer verb), and the holder's drain (`core/engine/drain.ts`), kept in the same folder.
 * The questions it asked, each opened and closed, are its own (`<name>.asks.jsonl`), written by its holder alone and composed on read
 * (`openAsks`, `asksTaken`). What the session said is its capture (`<name>.out.jsonl`), the SDK's
 * messages a reader reads (`claudeStreamKept`), appended as they come.
 *
 * The run file is one machine (`attached-machine.ts`): `writeRun` is its one writer, and asks `attachedMove` from the word the file
 * says now before it writes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Option, Schema } from 'effect';
import type { AskQuestion, PermissionFacts, SessionAsk } from '../../core/index.ts';
import { BridgeFactsSchema } from './session-bridge.ts';
import { CarriedSchema } from '../detached/run-file.ts';
import { ownFolderOf } from '../detached/own-folder.ts';
import type { SpawnRequest } from '../seam.ts';
import type { RecordFolders } from '../transcript.ts';
import { IMAGE } from '../image.ts';
import { alive, processStart } from '../../process/alive.ts';
import { leftRecordOf } from '../taken.ts';
import { ATTACHED_STATES, attachedMove, OPEN, SIGHTED_AS, type AttachedEvent } from './attached-machine.ts';
import { DRAIN_FILE, drainFolder, holderDrainOf, putHolderDrain, writeWhole, type HolderDrain } from '../../core/engine/drain.ts';

const runFields = {
  name: Schema.String,
  /** The pid of the process that holds the session, and so writes this file. */
  owner: Schema.Finite,
  /** When that process started (`processStart`), so a pid another process has taken since is not read as the holder. */
  ownerStart: Schema.optionalKey(Schema.String),
  /**
   * The code that holder runs (`IMAGE`), written with `owner` by each holder that takes the session up: the session's
   * `Sighting.image`. Absent from a run file a holder wrote before it was recorded.
   */
  image: Schema.optionalKey(Schema.String),
  startedAt: Schema.String,
  /** Claude Code's own id of the session, once its first message named it: what a resume continues. */
  sessionId: Schema.optionalKey(Schema.String),
  /** The process group the session's Claude Code runs in, killed whole before a new holder resumes it. */
  childPid: Schema.optionalKey(Schema.Finite),
  /** When that process started (`processStart`), so a pid another process has taken since is never killed or waited for. */
  childStart: Schema.optionalKey(Schema.String),
  /**
   * The call the session is in, the earliest of those in flight: its tool, and since when, ISO. Kept on a `parked` session whose
   * holder cut the call rather than wait longer for it, which is what tells the next holder to resume with `crashNote`.
   */
  calling: Schema.optionalKey(Schema.Struct({ tool: Schema.String, since: Schema.String })),
  /** How many new calls wait at their hook now, held back by a drain; absent when none waits. */
  heldBack: Schema.optionalKey(Schema.Finite),
  /**
   * Since when a new call of the main thread waits at its hook, held back by a drain, and the main-thread call that ended last before
   * it (`after`), where one did: the session's `Sighting.heldBack`. Absent when none waits.
   */
  hold: Schema.optionalKey(Schema.Struct({ since: Schema.String, after: Schema.optionalKey(Schema.Struct({ tool: Schema.String })) })),
  /**
   * The call the sessions' drain cut, its turn interrupted past the drain's grace, and since when (ISO): kept until the drain is
   * lifted, when the session is told the cut (`cutWords`), or the next holder resumes it told so. Its sighting says `heldBack` meanwhile.
   */
  cut: Schema.optionalKey(Schema.Struct({ tool: Schema.String, since: Schema.String })),
  /** What the session resumed from had spent, which its own results print on in theirs: taken off what it reports. */
  carried: Schema.optionalKey(CarriedSchema),
  /** How far into its say file the words were handed to the session, in bytes. */
  heard: Schema.optionalKey(Schema.Finite),
  /**
   * The limit the session was ended at without being resumed: `budget`, where a holder taking it up found its attempt had already
   * spent its whole cap (`capSpent`, `src/core/cap.ts`). Carried onto its sighting as the harness's own end at its cap would be.
   */
  limit: Schema.optionalKey(Schema.Literal('budget')),
  /**
   * For a session run under a memory limit (`resources.limits.memory`): what its scope said of its memory, read by its holder off
   * Claude Code's cgroup where it rewrites this file and once before it ends the session, the last read kept: the session's
   * `Sighting.memory`. Best-effort: a scope that emptied with Claude Code killed in it reads nothing more. Absent with no limit.
   */
  memory: Schema.optionalKey(
    Schema.Struct({
      limitBytes: Schema.Finite,
      peakBytes: Schema.optionalKey(Schema.Finite),
      oomKills: Schema.Finite,
      oom: Schema.optionalKey(Schema.Finite),
      inUsePeakBytes: Schema.optionalKey(Schema.Finite),
    }),
  ),
  /**
   * The scope the session's Claude Code runs in, its folder under the cgroup mount, read off Claude Code on the first message it sent
   * (`cgroupNow`): what its end, a let-go and a take-up end whole, once `scopeToEnd` allows it, and what `release` asks again while it
   * holds a process. Absent where it runs in no scope, or sent no message.
   */
  cgroup: Schema.optionalKey(Schema.String),
  /** Why a session with no limit runs bare on a host that passed the probe: its scope's program refused (`scopedOrBare`). */
  unscoped: Schema.optionalKey(Schema.String),
  /** Why a session that asked for Code Mode was ended: Claude Code refused it, in its own words and with the fix (`codeModeWatch`). */
  codeModeRefusal: Schema.optionalKey(Schema.String),
  /**
   * Why a holder taking the session up ended it without resuming it: a secret its task names was not given (`secretsGiven`), naming the
   * variable. The session's `Sighting.error`.
   */
  error: Schema.optionalKey(Schema.String),
  /** What its claude.ai bridge came to, where one was asked for: its facts, or why there is none. */
  bridge: Schema.optionalKey(BridgeFactsSchema),
  /**
   * The spawn, its brief and its secrets' values left out: what a holder resumes the session with, the secrets asked for anew by the names
   * in `config.secretEnv`. A file written before the values were left out still holds them (`secretEnv`), until its next write.
   */
  request: Schema.Record(Schema.String, Schema.Unknown),
};

const looseKeys = [Schema.Record(Schema.String, Schema.Unknown)] as const;

const RunFileSchema = Schema.StructWithRest(Schema.Struct({ ...runFields, state: Schema.Literals(ATTACHED_STATES) }), looseKeys);

/** An attached session's run file, as its holder wrote it. */
export type AttachedRun = typeof RunFileSchema.Type;

/** An attached session's run file but for its word, which `writeRun` gives it by the move it asks. */
export type AttachedFacts = typeof RunFactsSchema.Type;

const RunFactsSchema = Schema.StructWithRest(Schema.Struct(runFields), looseKeys);

const RequestHarnessFolder = Schema.Struct({ config: Schema.Struct({ harnessFolder: Schema.String }) });
const RequestSessionFolder = Schema.Struct({ sessionFolder: Schema.String });

/**
 * The folders a session's record is kept in, read off the spawn its run file keeps: its own (`sessionFolder`), absent for a session of no
 * wall and for one started before it had one, and the host's (`config.harnessFolder`), absent where the task had none.
 * @param run The session's run file.
 */
export const foldersOfRun = (run: AttachedRun | undefined) => {
  const request = run?.request;
  return {
    sessionFolder: Schema.is(RequestSessionFolder)(request) ? request.sessionFolder : undefined,
    harnessFolder: Schema.is(RequestHarnessFolder)(request) ? request.config.harnessFolder : undefined,
  } satisfies RecordFolders;
};

/**
 * What an attached session that has ended left for the host to take back (`leftRecordOf`).
 * @param run The session's run file.
 */
export const attachedRecordOf = (run: AttachedRun) => leftRecordOf(foldersOfRun(run), run.sessionId, run.request.resumeFrom);

/** The folder of an engine's attached sessions: the holder's drain's folder too (`drainFolder`), kept beside them. */
const attachedDir = (root: string) => drainFolder(root);

/** A session's name as a file name: the engine's `ae/<task>/<n>`, its slashes taken out. */
const safe = (name: string) => name.replace(/[^A-Za-z0-9._-]/g, '_');

/**
 * The files of the session under `name`: its run file, its stop, the interrupt another process asks its turn's end with, the words said
 * to it, its capture, its own folder, the one place of the store it writes (`own`), and its MCP config — which nothing writes any more, an
 * attached session's servers riding `Options.mcpServers` (`session-options.ts`), and which the spawn clears so a session started by an
 * older runtime leaves none behind unread.
 * @param root The engine's store root, under which the attached sessions' folder is.
 * @param name The session's name, the engine's `ae/<task>/<n>`.
 */
export const filesOf = (root: string, name: string) => {
  const base = path.join(attachedDir(root), safe(name));
  return {
    run: `${base}.json`,
    stop: `${base}.stop`,
    interrupt: `${base}.interrupt`,
    say: `${base}.say.jsonl`,
    asks: `${base}.asks.jsonl`,
    answers: `${base}.answers.jsonl`,
    out: `${base}.out.jsonl`,
    mcp: `${base}.mcp.json`,
    own: ownFolderOf(base),
  };
};

/**
 * One line of a session's asks file: the call that asked a person opened, with its questions, or the same call closed once its answer
 * reached it. Appended by the session's holder alone, and read by any process, which composes the two on read (`openAsks`). A
 * permission's line says `kind: 'permission'` and carries its facts; a line with no `kind` is a question, as every line was before
 * a permission was held.
 *
 * The writer's type (`appendAsk`), kept by hand on purpose: a writer hands a permission's facts typed (`PermissionFacts`), where the
 * reader keeps them unknown and decodes them apart (`askOf`), so that a line whose facts do not decode is unread alone. What a reader
 * holds is `AskLineRead`, the schema's own.
 */
export type AskLine = {
  id: string;
  at: string;
  questions?: AskQuestion[];
  kind?: 'permission';
  permission?: PermissionFacts;
  closed?: string;
  how?: 'taken' | 'cut';
};

/** The facts a permission's line carries, as `PermissionFacts` declares them: what is read of a line written by another process. */
const PermissionFactsSchema = Schema.Struct({
  tool: Schema.String,
  command: Schema.optionalKey(Schema.String),
  title: Schema.optionalKey(Schema.String),
  displayName: Schema.optionalKey(Schema.String),
  description: Schema.optionalKey(Schema.String),
  decisionReason: Schema.optionalKey(Schema.String),
  blockedPath: Schema.optionalKey(Schema.String),
  always: Schema.Boolean,
  defaultToNo: Schema.Boolean,
  saves: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
});

const decodePermission = Schema.decodeUnknownOption(PermissionFactsSchema);

/** The ask an opening line says: a question, or a permission whose facts decode; nothing where they do not, which is unread. */
const askOf = (l: AskLineRead & { questions: AskQuestion[] }) => {
  if (l.kind === undefined) return [{ id: l.id, at: l.at, kind: 'question', questions: l.questions }] satisfies SessionAsk[];
  if (l.kind !== 'permission') return [] satisfies SessionAsk[];
  const facts = decodePermission(l.permission);
  return (
    facts._tag === 'Some' ? [{ id: l.id, at: l.at, kind: 'permission', questions: l.questions, permission: facts.value }] : []
  ) satisfies SessionAsk[];
};

/** A question as an asks file holds it (`AskQuestion`). */
const AskQuestionSchema = Schema.Struct({
  question: Schema.String,
  header: Schema.String,
  options: Schema.mutable(
    Schema.Array(Schema.Struct({ label: Schema.String, description: Schema.String, preview: Schema.optionalKey(Schema.String) })),
  ),
  multiSelect: Schema.Boolean,
});

/** A line of an asks file (`AskLine`): a permission's facts decoded apart (`askOf`), so a line whose facts do not is unread alone. */
const AskLineSchema = Schema.Struct({
  id: Schema.String,
  at: Schema.String,
  questions: Schema.optionalKey(Schema.mutable(Schema.Array(AskQuestionSchema))),
  kind: Schema.optionalKey(Schema.Literal('permission')),
  permission: Schema.optionalKey(Schema.Unknown),
  closed: Schema.optionalKey(Schema.String),
  how: Schema.optionalKey(Schema.Literals(['taken', 'cut'])),
});

/** A line of an asks file as a reader holds it: its permission's facts unknown until `askOf` decodes them. */
type AskLineRead = typeof AskLineSchema.Type;

/** One line of a session's answers file: a person's answer to the ask `id`, each question's by the question's own text. */
const AnswerLineSchema = Schema.Struct({ id: Schema.String, at: Schema.String, answers: Schema.Record(Schema.String, Schema.String) });
type AnswerLine = typeof AnswerLineSchema.Type;

/**
 * The lines of the JSONL file `file`, each decoded by `schema`, and how many did not decode; none, and none unread, where there is no
 * file.
 */
const jsonLines = <A>(file: string, schema: Schema.Decoder<A>) => {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return { lines: [], unread: 0 };
  }
  const decode = Schema.decodeUnknownOption(schema);
  const lines: A[] = [];
  let unread = 0;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    const json = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(line);
    if (Option.isNone(json)) {
      unread++;
      continue;
    }
    const parsed = json.value;
    const decoded = decode(parsed);
    if (decoded._tag === 'Some') lines.push(decoded.value);
    else unread++;
  }
  return { lines, unread };
};

/**
 * The lines of the asks file of the session `name`, decoded (`AskLineSchema`), and how many did not decode.
 * Exported only for the tests that import it.
 * @param root The engine's store root.
 * @param name The session's name.
 */
export const askLinesOf = (root: string, name: string) => jsonLines(filesOf(root, name).asks, AskLineSchema);

/** Appends `line` to `file`, its folder made first. */
const append = (file: string, line: unknown) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${JSON.stringify(line)}\n`);
};

/**
 * Appends `line` to the asks file of the session `name`. Its holder is the one writer.
 * @param root The engine's store root.
 * @param name The session's name.
 * @param line The ask opened or closed.
 */
export const appendAsk = (root: string, name: string, line: AskLine) => append(filesOf(root, name).asks, line);

/**
 * Appends `line` to the answers file of the session `name`. The answer verb is the one writer.
 * @param root The engine's store root.
 * @param name The session's name.
 * @param line The person's answer to one ask.
 */
export const appendAnswer = (root: string, name: string, line: AnswerLine) => append(filesOf(root, name).answers, line);

/**
 * Every answer written for the session `name`, oldest first.
 * @param root The engine's store root.
 * @param name The session's name.
 */
export const readAnswers = (root: string, name: string) => jsonLines(filesOf(root, name).answers, AnswerLineSchema).lines;

/**
 * The asks of the session `name` still waiting on a person: each opened and not closed, oldest first, in the order they were asked.
 * Composed on read, so a holder that was cut before it could write a close leaves the ask open, which is what tells the layer above
 * the answer is owed as words rather than through the call.
 * @param root The engine's store root.
 * @param name The session's name.
 */
export const openAsks = (root: string, name: string) => {
  const { lines } = askLinesOf(root, name);
  const closed = new Set(lines.filter((l) => l.closed !== undefined).map((l) => l.id));
  return lines.flatMap<SessionAsk>((l) => (l.questions === undefined || closed.has(l.id) ? [] : askOf({ ...l, questions: l.questions })));
};

/**
 * The asks of the session `name` whose held call took the person's answer, by their ids: what tells an answer that reached the session
 * through its own call from one whose call was cut, which is owed to the session as words instead.
 * @param root The engine's store root.
 * @param name The session's name.
 */
export const asksTaken = (root: string, name: string) =>
  askLinesOf(root, name)
    .lines.filter((l) => l.how === 'taken')
    .map((l) => l.id);

/**
 * Every ask of the session `name` still open closed as cut: no answer reached its call, and the layer above owes the answer as words.
 * Written where a call can no longer be waiting — a turn that ended, a session parked, a session taken up by a new holder.
 * @param root The engine's store root.
 * @param name The session's name.
 */
export const cutAsks = (root: string, name: string) => {
  for (const ask of openAsks(root, name)) {
    const at = new Date().toISOString();
    appendAsk(root, name, { id: ask.id, at, closed: at, how: 'cut' });
  }
};

/**
 * The run file at `file`, or undefined when there is none, or it is not one a holder writes (a holder caught mid-write is not).
 * @param file The path of the session's run file (`filesOf`).
 */
export const readRun = (file: string) => {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
  return Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(RunFileSchema))(text));
};

/**
 * Writes `run` whole (`writeWhole`, `replaceFile`), so no reader sees half of it, at the word `attachedMove` gives the event from the
 * word the file says now: on an edge the word it lands on, on `stays` the file's own, and nothing where the move is refused. The run
 * file's one writer, so it is where a secret's value (`SpawnRequest.secretEnv`, `mcpSecretEnv`) is left out of the request, whoever wrote
 * it there.
 * @param root The engine's store root.
 * @param run The run file to write, under its session's name; its `state` is the move's, never its own.
 * @param event What is asked of the file (`AttachedEvent`).
 * @returns the run written, or undefined where the move was refused and nothing was written
 */
export const writeRun = (root: string, run: AttachedFacts, event: AttachedEvent) => {
  const file = filesOf(root, run.name).run;
  const from = readRun(file)?.state ?? 'none';
  const move = attachedMove(from, event);
  if (move.kind === 'refused') return undefined;
  const state = move.kind === 'edge' ? move.to : from;
  if (state === 'none') return undefined;
  const { secretEnv: _, mcpSecretEnv: __, ...request } = run.request;
  const written: AttachedRun = { ...run, request, state };
  writeWhole(file, written);
  return written;
};

/**
 * Every attached run file under `root`, by its session's name: the holder's drain (`DRAIN_FILE`) is none.
 * @param root The engine's store root.
 */
export const everyRun = (root: string) => {
  const dir = attachedDir(root);
  let names: string[];
  try {
    names = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('.mcp.json') && f !== DRAIN_FILE);
  } catch {
    return new Map() satisfies Map<string, AttachedRun> as Map<string, AttachedRun>;
  }
  return new Map(names.flatMap((f) => [readRun(path.join(dir, f)) ?? []].flat().map((run) => [run.name, run] as const))) satisfies Map<
    string,
    AttachedRun
  >;
};

/**
 * The spawn as a run file keeps it: everything but the brief, which a resume does not say again. The token files are kept, paths and
 * not secrets, so a session taken up again connects with the held token. The secrets' values are left out as the file is written
 * (`writeRun`).
 */
export const keptRequest = ({ brief: _, ...kept }: SpawnRequest) => kept;

/** This process, as a run file names its holder: its pid, when it started, and the code it runs (`IMAGE`). */
export const thisHolder = () => {
  const start = processStart(process.pid);
  return { owner: process.pid, ...(start ? { ownerStart: start } : {}), image: IMAGE };
};

/**
 * Whether the process that holds `run` is gone: no process has its pid, or the one that has it started at another time than its
 * holder did, its pid taken since.
 * @param run The session's run file, read for its holder's pid and start.
 */
export const holderGone = (run: AttachedRun) =>
  !alive(run.owner) || (run.ownerStart !== undefined && processStart(run.owner) !== run.ownerStart);

/**
 * Whether `run` is held by this very process: its pid, started when this one did.
 * @param run The session's run file, read for its holder's pid and start.
 */
export const heldHere = (run: AttachedRun) => run.owner === process.pid && !holderGone(run);

/**
 * A run file's state as a sighting says it, the harness's word translated to A2A's at this edge. A session nobody holds now, its holder
 * gone or its holder let it go (`parked`), is `working`: a holder resumes it on its next look. A long-lived session between two turns
 * (`idle`) is `input-required`, the word a session waiting on a person already has, so `decide` reads it as idle (`idleOf`) with no
 * branch of its own.
 * @param run The session's run file, read for its state.
 */
export const attachedStateOf = (run: AttachedRun) => SIGHTED_AS[run.state];

/**
 * Whether `state` is one a holder still runs the session in (`OPEN`).
 * @param state The state a run file says.
 */
export const isOpen = (state: AttachedRun['state']) => OPEN[state];

/**
 * The drain put for the holder `pid`: its new calls wait until it is lifted, or until the process that put it ends. Written by that
 * process, with when `pid` started, so a later process given the same pid is not held, and with who put it (`by`: its pid and start),
 * so a drain whose putter was killed before it lifted it holds nothing.
 * @param root The engine's store root, where the drain's file is.
 * @param pid The pid of the holder whose new calls are to wait.
 */
export const putDrain = (root: string, pid: number) => {
  const start = processStart(pid);
  const byStart = processStart(process.pid);
  putHolderDrain(root, { pid, ...(start ? { start } : {}), by: { pid: process.pid, ...(byStart ? { start: byStart } : {}) } });
};

/** Whether the process that put a drain (`by`) is gone: its pid dead, or another process's now, where the drain says when it started. */
const putterGone = (by: HolderDrain['by']) =>
  by !== undefined && (!alive(by.pid) || (by.start !== undefined && processStart(by.pid) !== by.start));

/**
 * Whether the drain put names this very process: its pid, and, where the drain says it, when it started; and its putter still runs
 * (`putterGone`), so a take-over killed before it lifted its drain leaves nothing held. A drain that names no putter, written before it
 * did, is never read as one whose putter is gone; one whose file does not decode drains nothing.
 * @param root The engine's store root, where the drain's file is.
 */
export const drainsThis = (root: string) => {
  const drain = holderDrainOf(root);
  return (
    drain !== null &&
    drain.pid === process.pid &&
    (drain.start === undefined || drain.start === processStart(process.pid)) &&
    !putterGone(drain.by)
  );
};

/**
 * The process group `run`'s Claude Code led, to kill and wait for, unless its pid is another process's now: alive, and started at
 * another time than the recorded one. A leader gone leaves its group's number to its members, never to a new process, so a group
 * whose leader died is still the session's.
 * @param run The session's run file, read for its Claude Code's pid and start.
 */
export const childOf = (run: AttachedRun) => {
  const pid = run.childPid;
  if (pid === undefined) return undefined;
  const taken = run.childStart !== undefined && alive(pid) && processStart(pid) !== run.childStart;
  return taken ? undefined : pid;
};

/**
 * `pid` as a run file names a session's Claude Code: the pid, and when it started.
 * @param pid The pid of the session's Claude Code.
 */
export const childFacts = (pid: number) => {
  const start = processStart(pid);
  return { childPid: pid, ...(start ? { childStart: start } : {}) };
};

/** What a resumed session is told first, when it was let go between two calls. */
export const CARRY_ON = 'The session was paused between two tool calls and is resumed now. Carry on with the work where you left it.';

/**
 * What a resumed session is told first, when its call to `tool` did not finish: its holder ended during it, or let go and cut it
 * rather than wait longer for it.
 * @param tool The name of the tool whose call did not finish.
 */
export const crashNote = (tool: string) => `the daemon stopped during its call to ${tool} and the call did not finish`;
