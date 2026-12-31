/**
 * A runner for any harness that runs a prompt to completion and exits.
 *
 * A harness that runs a prompt in the foreground and exits — Codex's `codex exec`, a Claude Code job's own process — has no
 * registry somebody else maintains. So for those we detach a worker per session and maintain the registry ourselves, as a
 * directory of run files (`bin/ae-worker.ts` writes them).
 *
 * **What this costs, said plainly**: a heartbeat. A worker that is killed leaves a run file that
 * says `working` forever, and nothing on disk distinguishes that from a session thinking hard. So
 * the worker beats every 5s, and `observe` calls a stale beat dead once the worker the spawn launched
 * is gone too (`.launched`, `wordOf`): a slow worker is not a dead one. That is a lease, in the only
 * form a lease has ever taken. It is the price of not having somebody else's registry to read,
 * and therefore the price of running more than one harness.
 *
 * What it buys: this file has no idea what a harness is. It needs a command, a working directory
 * and an exit code — so a new harness is a `HarnessSpec` value, not new code. The three shipped are
 * `codex` (`harness/codex/codex.ts`), a Claude Code job (`claudeJobSpec`, `harness/claude/code.ts`) and `commandHarness`
 * (`harness/command/command.ts`).
 */
import { Effect, Option, Schema } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { nameParts, type Denial, type Sighting, type SpentSoFar, type Usage } from '../../core/index.ts';
import type { OutputBounds } from '../../core/output-part.ts';
import { RunnerError, type RunnerOps, type SpawnRequest, type TranscriptEvent } from '../seam.ts';
import { forgetFiles, keptOf } from '../forget.ts';
import { readTranscript, type RecordFolders } from '../transcript.ts';
import { countRead, readText } from '../../core/engine/tally.ts';
import { instantNow } from '../../core/engine/now.ts';
import { elapsedMs, type Instant } from '../../core/clock.ts';
import { ownBytesOf } from '../../core/own-bytes.ts';
import { quote } from '../../core/quote.ts';
import { outputIn, saidFilesAt, saidWhen, type SaidMemo } from './said.ts';
import { compactOps } from './compact.ts';
import { lookedFor } from './looked.ts';
import { firstRunFile, leased, runFileIn, stateOfWord, type Run, type RunFile, type WorkerSeen } from './run-file.ts';
import { workerSeen, writeLaunched } from './launched.ts';
import { firstAsked, groupLeft, leftSignal } from './left.ts';
import { endScopeIn, inUseIn, scopeLeft, type ScopeLeft } from '../cgroup.ts';
import type { LeftSignal } from '../../../contracts/left.contract.ts';
import { carriedOf, lessCarried } from './carried.ts';
import { sightedOf } from './sighted.ts';
import { workerBoundsOf, type DetachedOptions } from './detached-options.ts';
import { startable, startWorker } from './start-worker.ts';
import { hostBackend } from '../host.ts';
import type { Backend, Wrap, WrapFile } from '../backend.ts';
import { ownFolderOf, writtenFile } from './own-folder.ts';
import type { OwnHome } from './own-home.ts';
import { sessionTempGone, sessionTempOf } from '../session-temp.ts';
import { spawnFiles, spawnInput } from './spawn-files.ts';
import { outputPageOf } from './output-page.ts';
import { isOutputFile, outputCleared, streamIn, type KeptAt } from './kept-output.ts';
import { outputFilesAt, type StreamName } from './kept-once.ts';
import type { HarnessIO } from './harness-io.ts';
import type { Capability } from '../declaration.ts';

export { detachedStateOf, STALE_MS } from './run-file.ts';
export { WORKER_BEAT_MS, WORKER_STOP_GRACE_MS } from './worker-bounds.ts';
export type { DetachedOptions } from './detached-options.ts';
export type { HarnessIO } from './harness-io.ts';
import { followOf, type PartialMark } from './follow.ts';
import { wakeSocketOf } from './wake.ts';

/** Everything this engine needs to know about a harness. Add one by writing one of these. */
export type HarnessSpec = {
  name: string;
  /**
   * Each walled session of this harness runs under a home of its own, in its run's own folder, and the harness's own home is the host's
   * alone: what the runner that hands it needs of it (`ownHomeOps`, `own-home.ts`). Its `prepare` makes the home ready. Absent: none.
   */
  home?: OwnHome;
  /**
   * The files and folders a task has this harness read outside the session's folder (an agent's prompt, a plugin), absolute, which a
   * backend that walls its sessions gives back to read alone, read at each spawn. Absent: none.
   */
  reads?: (r: SpawnRequest) => string[];
  /**
   * The variables by which this harness's program is told to keep its own temp files in `folder`, the temp folder the session's wall made
   * for it (`Wrap`), for a program that does not follow `TMPDIR`: laid over the wall's own. Absent: none.
   */
  tempEnv?: (folder: string, r: SpawnRequest) => Record<string, string>;
  /**
   * The command that runs a brief to completion. Exit 0 is success; anything else is failure. `env`, when given, is laid over
   * the worker's own environment for this process alone: the engine's, less its telemetry (`withoutTelemetry`). `ranIn`, when
   * given, is the permission mode or sandbox the command runs the session in, for a harness whose output does not say it (Codex's
   * `-s`): written into the run file at the spawn, and the run's `Sighting.ranIn` where its output says none.
   */
  command: (r: SpawnRequest, io?: HarnessIO) => { cmd: string; args: string[]; env?: Record<string, string>; ranIn?: string };
  /**
   * What this harness needs to know about the machine before it runs — read from disk, from git —
   * kept out of `command` so that stays a pure function of what it is given. Merged into the `io`
   * the command receives. A throw refuses the spawn: nothing has run, and the attempt ends
   * `unstartable` in its words. `own` gives the path of a file by its name in the run's own folder
   * (`own-folder.ts`), made empty before this is called and the one place under the runtime's store a walled harness writes: for a
   * harness whose process writes a file of its own there (a job's bridge, `bridgeFile`), read back by `writtenBy`.
   */
  prepare?: (r: SpawnRequest, own: (file: string) => string) => Partial<HarnessIO>;
  /**
   * This spec with its program looked for first in `harnessBin` (`EngineOptions.harnessBin`), at every spawn: what the engine runs in
   * its place where it is given one. Absent: the spec runs as it is, its `cmd` found as it names it.
   */
  inHarnessBin?: (harnessBin: string) => HarnessSpec;
  /**
   * The harness is a process of ours that reads the spawn request itself, and the runner writes it one: `<name>.request.json`,
   * holding `{ request, io }` — the request whole and the `io` the runner computed — whose path `command` is given as
   * `io.requestFile`. For a spec whose command is not a third party's CLI but a bin of this package (`claudeJobSpec`,
   * `bin/ae-claude-job.ts`), which needs everything a runner knows and cannot be handed it on an argv. Absent: no file is written
   * and `io.requestFile` is undefined, so the seam reaches no other harness.
   */
  needsRequest?: true;
  /**
   * How the harness's start event decodes, the one place its own session id is read from: what a later task resumes, and what
   * `transcript.file` is given (`StartEvent`). Absent, a run keeps no id: the name is the key, the id just a handle.
   */
  start?: StartEvent;
  /**
   * What this harness cannot be asked for, as a sentence that names what to write instead — or
   * `undefined` when it can do what the task says. Permission modes and efforts are its own words,
   * so the check lives on the spec, and `file()` asks it before anything is journalled. A spec
   * without one is asked nothing.
   */
  refuses?: (task: Omit<SpawnRequest, 'name'>) => string | undefined;
  /** Whether a task asked this harness to bridge its session (`RunnerOps.bridgeAsked`), in its flag. A spec without one bridges none. */
  bridgeAsked?: (task: { readonly config?: SpawnRequest['config'] }) => boolean;
  /**
   * What the harness says in its own output, for one that prints its final answer rather than
   * writing it where the runner chose. Handed the worker's capture of the harness's stdout and
   * stderr whenever it has changed, and returns what it found there — nothing it did not. A pure
   * function of the text, as `command` is of the request. A throw refuses the output, that run's alone: it is unread while its
   * process runs, and read as failed once it has ended, with why said in its words on every look (`outputRefusalOf`).
   */
  readOutput?: (output: string) => HarnessOutput;
  /**
   * Where the harness keeps its own record of a session's conversation, and what one line of it says —
   * for a harness that keeps one. `file` is given the harness's own session id, the run's `nativeId`,
   * and may read the disk to find it, as `prepare` does; `events` is pure, given the line parsed, the
   * byte offset it starts at, and the file, for a refusal to name. Absent, the runner has no `transcript`, and `logs` is what it gives.
   * `records`, optional, finds the record of many sessions in one pass, each id's paths, where `file` asked once an id would
   * list the harness's folders once an id. `file` and `records` are given the folders the runs' own files
   * name (`RecordFolders`), where their records are looked for before the harness's own.
   * `spent`, optional, is what the session at work has spent so far by its record `file`, as the harness wrote it there at or after
   * `since`, the run's start in ms (`Sighting.spent`); a throw is a line of it that does not decode.
   */
  transcript?: {
    file: (nativeId: string, folders?: RecordFolders) => string | undefined;
    events: (entry: unknown, offset: number, file: string) => TranscriptEvent[];
    records?: (nativeIds: readonly string[], folders?: readonly RecordFolders[]) => Map<string, string[]>;
    spent?: (file: string, since: number) => SpentSoFar | undefined;
  };
  /**
   * Why a session of this harness cannot be told anything while it runs, in its own words and saying what to
   * do instead. A spec without `input` has no `say` — a harness that runs a prompt and exits takes nothing in the
   * meantime — so `say` refuses every task of it with this sentence, and a spec without one with the engine's.
   */
  noChannel?: string;
  /**
   * A harness that reads its messages as lines on its stdin, and so can be told something while it runs: `claudeJob`
   * (`bin/ae-claude-job.ts`, the SDK's streaming input). Set, `command` leaves the brief out, and the worker writes it as the first
   * line on the harness's stdin; each word a person says after it is appended by `say` to the run's inbox — a file of
   * lines beside its run file, the person's, which the worker only reads — and the worker writes it on. At the first line
   * of the harness's output that closes (`closesOn`) the worker ends stdin: a harness that reads its stdin for more waits
   * for its end before it exits, and words said after it are refused.
   */
  input?: {
    /** The one line a message is written as — the brief, then each word said. Pure, and holds no newline. */
    line: (text: string) => string;
    /**
     * The line of the harness's output after which it takes no more words: one that parses as a JSON object whose own
     * `key` is `value`. Read as data, never as a prefix: Claude Code prints its result's `type` far down the line.
     */
    closesOn: { key: string; value: string };
  };
  /**
   * What this harness takes and does, as its declaration's words (`Capability`): the keys of a task's config it reads, the sessions it
   * keeps and the Engine verbs it answers. `file()` refuses a task that asks for a word the list leaves out, rather than start a session
   * without it (`harnessRefusalOf`), and names the harnesses that list it. The shipped specs take their harness's declaration's
   * (`CLAUDE_DECLARATION`, `CODEX_DECLARATION`, `COMMAND_DECLARATION`). The booleans this list replaced (`claudeFlags`, `codexArgs`,
   * `commandArgs`, `env`, `enabledSkills`, `mounts`, `callAdmission`) are refused at `Engine.layer`, naming it.
   */
  can: readonly Capability[];
  /**
   * The context windows this harness can be given, in tokens, both ends included, where `can` lists `contextTokens`: a task's
   * `contextTokens` is handed to `command`, and `file()` refuses one outside the range. Refused at `Engine.layer` without that word,
   * and that word without it.
   */
  contextTokens?: { least: number; most: number };
  /**
   * The harness prints a resumed session's cost and API time as totals that carry its parent's on, not as its own:
   * a resumed Claude Code job does. Set, the run file keeps, beside the id it resumed, read once at its spawn, the parent's printed
   * totals (`carried`) — the latest run started before it under that id, as its own output read them — which a look takes
   * off. Where there is no such run, or it printed no total, the attempt carries no cost rather than its parent's too.
   */
  resumeCostCarried?: true;
  /**
   * The worker keeps the harness's stdout and its stderr each whole, in a file of its own beside the log (`.stdout`, `.stderr`),
   * and the runner reads them (`output`), until its session has ended: then the log alone, stdout in it as `keepOutput` keeps it where
   * the spec has one, and the order of the two in it (`.order`, `kept-once.ts`), out of which each stream reads as it did.
   * Of a long-lived run (`restartPolicy: 'Always'`) of a spec with no `readOutput`, the log and each stream keep their latest part alone
   * (`DetachedOptions.keep`), and those of the task's attempts before its last five are removed. Absent: the log alone, both streams in
   * one, and the runner has no `output`.
   */
  streams?: true;
  /**
   * What a capture of this harness keeps once its session has ended, as text: the log, and stdout where it is kept whole (`streams`),
   * each rewritten so at the read that keeps what was read (`outputIn`, `keepCapture`), and only when `readOutput` reads the kept
   * text as it read the whole. Pure, and keeping what it keeps of a kept capture. A capture is cut before its run's output is kept once,
   * never after. Absent: a capture is kept whole.
   */
  keepOutput?: (output: string) => string;
  /**
   * What the harness's stdout says of the text it is writing, before the text is whole (`PartialMark`), read from its whole lines
   * after `before` lines: set, with `streams` and `transcript`, the runner follows a session live (`follow`, `followOf`).
   */
  partials?: (output: string, before: number) => { marks: PartialMark[] } | { wrong: string };
};

/**
 * A harness's start event, as data the worker reads (`bin/ae-worker.ts`): the first whole line of its stdout that is a JSON object
 * whose own keys hold each of `event`'s values. Its `id` field must be a string of hex and dashes, 16 or more, the session's own id;
 * anything else there, or nothing, refuses the start (`RunFile.startRefused`): the session is unread while its process runs, and
 * read as failed, with no id, once it has ended.
 */
export type StartEvent = { event: Readonly<Record<string, string>>; id: string };

/** What a harness's output said, as its spec's `readOutput` found it. Each part absent when it does not say. */
export type HarnessOutput = {
  /** The final answer, wrapped so that an answer is told apart from none by presence, not by value. */
  closeout?: { payload: unknown };
  /** What the session consumed, as far as the output says: every field a measurement, absent when not. */
  usage?: Usage;
  /**
   * The process's own token counts, `{}` when it counted none, where `usage`'s are the whole session's, which a resumed one carries
   * its parent's on in (`claudeResultOutput`): what a resume reads when its parent's cannot be taken off. Never a sighting's.
   */
  ownTokens?: Usage;
  /** A limit its configuration set that the harness says it ended the session at — `budget`, its spend cap. */
  limit?: string;
  /** The tool calls the harness denied the session, in the order it first did: `[]` when it denied none. Absent when it does not say. */
  denials?: Denial[];
  /** Each skill the session loaded, one per call: `[]` when it loaded none. Absent when the harness cannot say. */
  skills?: string[];
  /**
   * Each file the session read or wrote, once, relative to its folder, one outside it by its absolute path: `[]` when it touched none.
   * Absent when the harness cannot say.
   */
  files?: string[];
  /**
   * What the session really ran on, as its own start line resolved the alias it was asked for — `config.model` is what was asked,
   * this is what happened, and the two are different facts. Absent when the harness does not say.
   */
  ranOn?: string;
  /**
   * The version of the harness the session runs, as its own start line said it — Claude Code's `claude_code_version`. Absent when it
   * does not say.
   */
  harnessVersion?: string;
  /**
   * The permission mode the session ran in, as its own start line said it (the mode Claude Code's last `init` line names), or as the
   * runtime's spawn gave it (`HarnessSpec.command`'s `ranIn`). Absent when neither says.
   */
  ranIn?: string;
};

export { WORKER } from './start-worker.ts';
const safe = (name: string) => name.replace(/[^a-zA-Z0-9]+/g, '_');

/**
 * A run's sighting, field for field: its state, `failed` where it is read as failed (`lookOf`); its closeout the file its harness wrote
 * (`statement`), else what its output says, with no time: the spawn cleared both before it launched the run, so either was written by
 * the run's own process, and the engine keeps it whatever the clock says; its exit code once it has one, never the worker's -1; and
 * what its output says it used, reached and was denied, and the skills it loaded and the files it touched: an empty list kept, since it
 * says they were counted; why its session never started, where its worker said (`startError`); the harness's version its output says, and
 * the code its spawn wrote it runs (`image`); the mode it ran in, its output's, else the one its spawn wrote (`ranIn`).
 */
const sightingOf = (
  name: string,
  run: RunFile,
  word: string,
  statement: Sighting['closeout'],
  output: { read: HarnessOutput } | undefined,
  usage: Usage | undefined,
  failed: boolean,
) => ({
  sessionId: name,
  state: failed ? 'failed' : stateOfWord(word),
  nativeId: run.nativeId,
  closeout: statement ?? (output?.read.closeout && { payload: output.read.closeout.payload }),
  ...(typeof run.exitCode === 'number' && run.exitCode >= 0 ? { exitCode: run.exitCode } : {}),
  ...(run.terminationMessage !== undefined ? { terminationMessage: run.terminationMessage } : {}),
  ...(run.memory !== undefined ? { memory: run.memory } : {}),
  ...(run.startError !== undefined ? { error: run.startError } : {}),
  ...(usage ? { usage } : {}),
  ...(output ? sightedOf(output.read) : {}),
  ...(run.image ? { image: run.image } : {}),
  ...(!output?.read.ranIn && run.ranIn ? { ranIn: run.ranIn } : {}),
});

/**
 * What a run at work has spent so far, by its harness's own record (`transcript.spent`), read afresh on every look: `{ wrong }` where a
 * line of it does not decode, and undefined for a spec that reads none, a run with no session id yet, or a record that says none.
 * A run spawned with no spend cap (`capUsd`) has its record left unread: its harness writes no such line, and a look at work would
 * read the most of the record's end for nothing.
 */
const spentOf = (spec: HarnessSpec, run: RunFile) => {
  const read = spec.transcript?.spent;
  const file = read && run.nativeId && run.capUsd !== undefined ? spec.transcript?.file(run.nativeId, run) : undefined;
  if (!read || file === undefined) return undefined;
  try {
    const spent = read(file, startOf(run));
    return spent ? { spent } : undefined;
  } catch (cause) {
    return { wrong: cause instanceof Error ? cause.message : String(cause) };
  }
};

/**
 * A run's sighting with what it has spent so far (`spentOf`) while it is at work with no measured cost, and the look's `warning` with why
 * a line of that record did not decode, where one did not.
 */
const withSpent = (spec: HarnessSpec, run: RunFile, sighting: Sighting, warning?: string) => {
  const live = sighting.state === 'working' && sighting.usage?.costUsd === undefined ? spentOf(spec, run) : undefined;
  if (live && 'wrong' in live) return { sighting, warning: [warning, live.wrong].filter(Boolean).join('; ') };
  return { sighting: live ? { ...sighting, spent: live.spent } : sighting, ...(warning === undefined ? {} : { warning }) };
};

/** The spend cap a request asked for, as its run file keeps it (`RunFile.capUsd`): none where it asked none. */
const capOf = (r: SpawnRequest) => (r.config?.budgetUsd !== undefined ? { capUsd: r.config.budgetUsd } : {});

/** The folders a request's session leaves its record in, as its run file keeps them (`RecordFolders`): none where it asked none. */
const folderOf = (r: SpawnRequest) => ({
  ...(r.config?.harnessFolder !== undefined ? { harnessFolder: r.config.harnessFolder } : {}),
  ...(r.sessionFolder !== undefined ? { sessionFolder: r.sessionFolder } : {}),
});

/** The file a command's worker reads once at its exit, for a spec that runs a task's command and a task that names one. */
const terminationOf = (spec: HarnessSpec, r: SpawnRequest) =>
  spec.can.includes('commandArgs') && r.config?.terminationMessagePath ? { terminationMessagePath: r.config.terminationMessagePath } : {};

/** What a spec's reader said of a run's output (`outputIn`): what it read, why it refused it, or nothing, with no output yet. */
type Told = { read: HarnessOutput } | { wrong: string } | undefined;

/**
 * How a run is read on one look, each run alone: `read`, with what its output says (`output`); `unread` while its process runs
 * where its start (`startRefused`) or its output was refused; `failed` once such a run has ended. `warning` says why a refused
 * start or output is not read, on every look its run file lasts.
 */
type RunLook = { as: 'read' | 'unread' | 'failed'; output?: { read: HarnessOutput }; warning?: string };

/**
 * How the run under `name` is read (`RunLook`), its word as of now `word` (`wordOf`), its output read through `told` and named by
 * `log`. A run whose start was refused is unread at work, its output not read, and once ended failed with what its output says,
 * whose refusal, often of that same start event, is read as nothing said (`startRefusalOf`). Any other run whose output is refused
 * is unread at work, and once ended failed with nothing its output says (`outputRefusalOf`). The harness's other runs are read either way.
 */
const lookOf = (spec: HarnessSpec, name: string, run: RunFile, word: string, told: () => Told, log: string) => {
  const atWork = word === 'working';
  if (run.startRefused) {
    const warning = startRefusalOf(spec, name, run.startRefused);
    if (atWork) return { as: 'unread', warning } satisfies RunLook;
    const said = told();
    return { as: 'failed', output: said && 'read' in said ? said : undefined, warning } satisfies RunLook;
  }
  const said = told();
  if (!said || 'read' in said) return { as: 'read', output: said } satisfies RunLook;
  const warning = outputRefusalOf(spec, name, log, said.wrong);
  return (atWork ? { as: 'unread', warning } : { as: 'failed', warning }) satisfies RunLook;
};

/**
 * Why the run under `name` is not read: its spec refused its output, `log`, in its reader's words (`wrong`). Names the run, the
 * file, the reader's words, what the run is read as, and what to do.
 */
const outputRefusalOf = (spec: HarnessSpec, name: string, log: string, wrong: string) =>
  `${spec.name}: \`${name}\`'s output, ${log}, cannot be read: ${wrong.replace(/\.?\s*$/, '.')} It is unread while its process runs,` +
  ` and read as failed once it has ended; the other sessions of ${spec.name} are read. Once its task has settled, \`ae forget\`` +
  ` lets this session go.`;

/**
 * Why the run under `name` has no session id: its harness printed its start event with no id this runtime reads (`startRefused`).
 * Names the run, the line of its stdout, the event, the field and what was there, quoted, what the run is read as, and what to do.
 */
const startRefusalOf = (spec: HarnessSpec, name: string, refused: NonNullable<RunFile['startRefused']>) => {
  const event = Object.values(spec.start?.event ?? {}).join('`/`');
  return (
    `${spec.name}: \`${name}\` has no session id: line ${refused.line} of its stdout is its \`${event}\` start event, and its \`${refused.field}\`` +
    ` holds ${quote(refused.found)}, where this runtime reads its session's id, a string of hex and dashes, 16 or more. It is unread` +
    ` while its process runs, and read as failed once it has ended; the other sessions of ${spec.name} are read. File the task again` +
    ` on a ${spec.name} whose start event this runtime reads, or under a runtime whose \`start\` on the \`${spec.name}\` spec reads` +
    ` this one; once the task has settled, \`ae forget\` lets this session go.`
  );
};

/** What `look` answers, once each of its `warnings`, why a run is not read (`RunLook`), is said as a warning. */
const sayingUnread = <A, E>(look: Effect.Effect<{ value: A; warnings: readonly string[] }, E>) =>
  look.pipe(
    Effect.tap(({ warnings }) => Effect.forEach(warnings, (w) => Effect.logWarning(w), { discard: true })),
    Effect.map(({ value }) => value),
  );

/** The closing statement's file, in a run's own folder. */
const ANSWER_FILE = 'closeout.json';

/**
 * The ends of the JSON files beside a run's that are not run files: its schema, its MCP config, its spawn request, and the closing
 * statement a kept run of a former runtime left there, which nothing reads and a forget of the run removes.
 */
const NO_RUN_FILES = [`.${ANSWER_FILE}`, '.schema.json', '.mcp.json', '.request.json'];

/**
 * The path of the run of `spec` under `name` in its harness's folder, with no end: what each of its files is named from.
 * @param spec The harness, by its name.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs.
 * @param name The run's name.
 */
export const runPathOf = (spec: Pick<HarnessSpec, 'name'>, root: string, name: string) => path.join(root, 'runs', spec.name, safe(name));

/**
 * Where the session of the run of `spec` under `name` wrote `file` (`writtenFile`), for its runner to read as what a session wrote.
 * Undefined where no folder stands at its folder's path.
 * @param spec The harness, by its name.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs.
 * @param name The run's name.
 * @param file The file's name, as `prepare` was given it to name (`HarnessSpec.prepare`).
 */
export const writtenBy = (spec: Pick<HarnessSpec, 'name'>, root: string, name: string, file: string) =>
  writtenFile(runPathOf(spec, root, name), file);

const runFileOf = (spec: HarnessSpec, root: string, name: string) => path.join(root, 'runs', spec.name, `${safe(name)}.json`);

/**
 * A file the runner keeps beside the run of `spec` under `name`, `<name>.<end>`, which no session writes. An end of `json` would be
 * listed as a run file, and is refused.
 * @param spec The harness, by its name.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs.
 * @param name The run's name.
 * @param end The file's end, a lowercase word other than `json`.
 */
const besideRun = (spec: Pick<HarnessSpec, 'name'>, root: string, name: string, end: string) => {
  if (end === 'json' || end.endsWith('.json') || !/^[a-z][a-z.-]*$/.test(end))
    throw new Error(`\`${end}\` is no end for a file beside a run: give a lowercase word other than \`json\`, as \`stop\` is`);
  return path.join(root, 'runs', spec.name, `${safe(name)}.${end}`);
};
const inboxFileOf = (spec: HarnessSpec, root: string, name: string) => path.join(root, 'runs', spec.name, `${safe(name)}.inbox.jsonl`);

/**
 * The run under `name`, from its own run file alone: no other file is read. No file there, or a file whose name is
 * another — `safe` folds two names into one path — is no run (`undefined`). A file that is there and cannot be read, or
 * is in no shape a worker writes, is `unread`, in words saying why: it may be a worker's half-written file.
 */
const runAt = (spec: HarnessSpec, root: string, name: string) => {
  let text: string;
  try {
    text = readText(runFileOf(spec, root, name));
  } catch (e) {
    return ((e as NodeJS.ErrnoException).code === 'ENOENT' ? undefined : { unread: e instanceof Error ? e.message : String(e) }) satisfies
      | { run: RunFile }
      | { unread: string }
      | undefined as { run: RunFile } | { unread: string } | undefined;
  }
  const run = runFileIn(text);
  if (typeof run === 'string')
    return { unread: run } satisfies { run: RunFile } | { unread: string } | undefined as { run: RunFile } | { unread: string } | undefined;
  return (run.name === name ? { run } : undefined) satisfies { run: RunFile } | { unread: string } | undefined as
    | { run: RunFile }
    | { unread: string }
    | undefined;
};

/**
 * A run found by its name, from its own run file alone: no other run is read, and no output. A detached run's handle
 * is its name, so that is the id found. A file whose name is not this one — `safe` folds two names into one path — is
 * not this run, and a file that cannot be read yet is not found.
 * @param spec The harness whose runs are looked in.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs.
 */
export const detachedFind = (spec: HarnessSpec, root: string) => (name: string) =>
  Effect.sync(() => {
    const at = runAt(spec, root, name);
    return at && 'run' in at ? { sessionId: name } : undefined;
  });

/** The end of the file beside a run that names its worker (`launched.ts`), written by the spawn. */
const LAUNCHED_END = 'launched';

/**
 * The word the run of `spec` under `name` is read as now (`leased`): its worker looked for by the identity its spawn recorded
 * (`workerSeen`) only where its beat is stale. Every reader of a run's state on a look takes it from here.
 */
const wordOf = (spec: HarnessSpec, root: string, name: string, run: RunFile, now: Instant) =>
  leased(run, now, () => workerSeen(besideRun(spec, root, name, LAUNCHED_END)));

/**
 * Whether the run of `spec` under `name` lost its worker: its run file says `working`, its heartbeat is stale and its worker is not
 * seen running (`wordOf`), so its worker died without writing an end, killed or with the machine. `false` where there is no run file,
 * it does not read, or its worker wrote an end.
 * @param spec The harness whose run it is.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs.
 * @param name The run's name.
 */
export const leaseGone = (spec: HarnessSpec, root: string, name: string) => {
  const at = runAt(spec, root, name);
  return at !== undefined && 'run' in at && at.run.state === 'working' && wordOf(spec, root, name, at.run, instantNow()) !== 'working';
};

/** When a run file says its harness started: `NaN` for one that does not say, which is before and after nothing. */
const startOf = (run: RunFile) => (run.startedAt ? new Date(run.startedAt).getTime() : NaN);

/**
 * The parent of a run that resumed `resumeFrom`, among `all`: the run under that id that started last `before` — a resume keeps its
 * parent's id, so a later run under it is a child, never the parent — and never the run named `except`, the one being spawned.
 */
const parentOf = (all: readonly Run[], resumeFrom: string, before: number, except?: string) =>
  all
    .filter((o) => o.name !== except && o.run.nativeId === resumeFrom && startOf(o.run) < before)
    .sort((a, b) => startOf(b.run) - startOf(a.run))[0];

/**
 * `say` for a spec with `input`: the words appended to the inbox of the run under the session's name, as the line its harness
 * reads, for its worker to write on. Its own run file alone is read. Refused, with nothing appended, where no worker would
 * write the words on (`detachedOps`).
 */
const sayTo = (spec: HarnessSpec, root: string, input: NonNullable<HarnessSpec['input']>) =>
  ((session, text) =>
    Effect.try({
      try: () => {
        const { name } = session;
        let run: RunFile | string | undefined;
        try {
          run = runFileIn(fs.readFileSync(runFileOf(spec, root, name), 'utf8'));
        } catch {}
        if (typeof run === 'string')
          throw new Error(
            `\`${name}\` cannot be told anything: its run file, ${runFileOf(spec, root, name)}, is unreadable — ${run}. Its worker writes that file; if it is being written, say it again in a moment. Nothing was said.`,
          );
        if (!run || run.name !== name) throw new Error(`no session \`${name}\` is running to hear anything: there is no run of it.`);
        if (!run.input)
          throw new Error(
            `\`${name}\` was started with no way in: its worker writes nothing on its input. Continue its session with a new task that carries the words (\`resumeFrom\`).`,
          );
        if (run.inputClosed)
          throw new Error(
            `\`${name}\` has given its result and reads no more words: its input is closed. Continue its session with a new task that carries the words (\`resumeFrom\`).`,
          );
        const state = wordOf(spec, root, name, run, instantNow());
        if (state !== 'working') throw new Error(`\`${name}\` is \`${state}\`, not running: it takes no more words.`);
        const line = input.line(text);
        if (/[\r\n]/.test(line))
          throw new Error(`the words make a line with a line break in it, which the harness would read as two. Nothing was said.`);
        fs.appendFileSync(inboxFileOf(spec, root, name), `${line}\n`);
      },
      catch: (cause) =>
        new RunnerError({ verb: 'say', message: `${spec.name}: ${cause instanceof Error ? cause.message : String(cause)}` }),
    })) satisfies NonNullable<RunnerOps['say']>;

/** A look at `spec`'s runs that threw, as the `RunnerError` `observe` and `observeFor` fail with, in its words. */
const observeErrorOf = (spec: HarnessSpec) => (cause: unknown) =>
  new RunnerError({ verb: 'observe', message: `${spec.name}: ${cause instanceof Error ? cause.message : String(cause)}` });

/** The run `name` names under `spec`'s folder at `root`, or `undefined` when it has none or its file cannot be read. */
const runNamed = (spec: HarnessSpec, root: string, name: string) => {
  const at = runAt(spec, root, name);
  return (at && 'run' in at ? { name, run: at.run } : undefined) satisfies Run | undefined;
};

/** Every run whose file in `dir`, a harness's folder of them, reads. */
const runsIn = (dir: string) => {
  if (!fs.existsSync(dir)) return [];
  const out: Run[] = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json') || NO_RUN_FILES.some((end) => f.endsWith(end))) continue;
    try {
      const run = runFileIn(readText(path.join(dir, f)));
      if (typeof run !== 'string' && run.name) out.push({ name: run.name, run });
    } catch {}
  }
  return out;
};

/**
 * The run file of the run of `spec` under `name`, once it has ended (`wordOf`); undefined while it is at work, and where there is none.
 * @param spec The harness whose run it is.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs.
 * @param name The run's name.
 */
export const endedRun = (spec: HarnessSpec, root: string, name: string) => {
  const run = runNamed(spec, root, name)?.run;
  return run !== undefined && wordOf(spec, root, name, run, instantNow()) !== 'working' ? run : undefined;
};

/**
 * The run files of the runs of `spec` that have ended under the harness's own id `nativeId`, the one started first first.
 * @param spec The harness whose runs are looked in.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs.
 * @param nativeId The harness's own session id.
 */
export const endedRunsOf = (spec: HarnessSpec, root: string, nativeId: string) =>
  runsIn(path.join(root, 'runs', spec.name))
    .filter(({ name, run }) => run.nativeId === nativeId && wordOf(spec, root, name, run, instantNow()) !== 'working')
    .sort((a, b) => startOf(a.run) - startOf(b.run))
    .map(({ run }) => run);

/** Whether `spec` may keep a run's output bounded: one that keeps its streams, and reads nothing out of a run's whole output. */
const mayBound = (spec: HarnessSpec) => spec.streams === true && spec.readOutput === undefined;

/**
 * Where the output `end` of the run under `name` is kept, in parts where its run file says it is bounded (`RunFile.keep`); and, of a
 * stream, the log and the order it is read by once its own file has gone.
 */
const keptAt = (spec: HarnessSpec, root: string, name: string, end: StreamName | 'log') => {
  const files = outputFilesAt(runPathOf(spec, root, name));
  return {
    file: files[end],
    bounded: mayBound(spec) && runNamed(spec, root, name)?.run.keep !== undefined,
    ...(end === 'log' ? {} : { inLog: { log: files.log, order: files.order, stream: end } }),
  } satisfies KeptAt;
};

/**
 * What the plan of the request `r` says of its output: the bounds of a long-lived run's (`keep`), once what the attempts before it no
 * longer keep is removed (`outputCleared`); for any other run, which keeps its output whole, that its worker keeps it once at its end
 * (`once`), where the spec keeps its streams and cuts nothing of a capture first.
 */
const plannedOutput = (spec: HarnessSpec, dir: string, r: SpawnRequest, keep: OutputBounds) => {
  if (r.restartPolicy !== 'Always' || !mayBound(spec)) return spec.streams && !spec.keepOutput ? { once: true } : {};
  outputCleared(dir, safe(r.name), nameParts(r.name)?.n);
  return { keep };
};

/** The runner's `output` and `outputPage`, for a spec that keeps its streams (`streams`), each read apart from the other. */
const outputOps = (spec: HarnessSpec, root: string) =>
  (spec.streams
    ? {
        output: (name, stream, lastBytes) =>
          Effect.try({
            try: () => streamIn(keptAt(spec, root, name, stream), lastBytes),
            catch: (cause) => new RunnerError({ verb: 'output', message: `${spec.name}: ${String(cause)}` }),
          }),
        outputPage: outputPageOf(spec.name, (name, stream) => keptAt(spec, root, name, stream)),
      }
    : {}) satisfies Pick<RunnerOps, 'output' | 'outputPage'>;

/** The folders the sessions left their records in, as their run files keep them: a session with no run file names none. */
const foldersOf = (spec: HarnessSpec, root: string, sessions: readonly { name: string }[]) =>
  sessions.flatMap((s) => (fs.existsSync(runFileOf(spec, root, s.name)) ? (runNamed(spec, root, s.name)?.run ?? []) : []));

/**
 * What a detached runner keeps of a session, off one listing of its run folder: `files`, the session's run file and every file
 * beside it, each named by the run's name and an end after a dot, a name with no dot being no session's, and its temp folder's path
 * (`session-temp.ts`), there or not; and `records`, by session name, the harness's own record of each of the sessions given, when the
 * spec keeps one, found in one pass where the spec has one (`transcript.records`).
 */
const sessionFilesOf = (spec: HarnessSpec, root: string) => {
  const dir = path.join(root, 'runs', spec.name);
  const listed = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  const byRun = new Map<string, string[]>();
  for (const f of listed) {
    const dot = f.indexOf('.');
    if (dot < 0) continue;
    byRun.set(f.slice(0, dot), [...(byRun.get(f.slice(0, dot)) ?? []), path.join(dir, f)]);
  }
  return {
    files: (name: string) => [...(byRun.get(safe(name)) ?? []), sessionTempOf(root, name)],
    records: (sessions: readonly { name: string; nativeId?: string }[]) => {
      const reader = spec.transcript;
      const ids = sessions.flatMap((s) => (s.nativeId ? [s.nativeId] : []));
      if (!reader || !ids.length) return new Map<string, string[]>();
      const folders = foldersOf(
        spec,
        root,
        sessions.filter((s) => s.nativeId),
      );
      const found = reader.records?.(ids, folders);
      const of = (id: string, name: string) => {
        if (found) return found.get(id) ?? [];
        const file = reader.file(id, runNamed(spec, root, name)?.run);
        return file ? [file] : [];
      };
      return new Map(sessions.flatMap((s) => (s.nativeId ? [[s.name, of(s.nativeId, s.name)] as const] : [])));
    },
  };
};

/**
 * A detached runner's `forget`: the session's run file and every file beside it, its own folder whole among them, each named by the
 * run's name and an end after a dot, and its temp folder; the harness's own record of its conversation, when the spec
 * keeps one, left and named.
 */
const forgetRunOf = (spec: HarnessSpec, root: string) =>
  ((session, { dry }) =>
    Effect.suspend(() => {
      const keeps = sessionFilesOf(spec, root);
      return forgetFiles(spec.name, keeps.files(session.name), () => keeps.records([session]).get(session.name) ?? [], dry);
    })) satisfies NonNullable<RunnerOps['forget']>;

/**
 * The command of `spec` for `r` behind the wall's `wrap` where the backend has one: its `cmd` and `args` wrapped, the wall's variables laid
 * over its own, then the harness's for the temp folder the wall made (`tempEnv`), the rest as it was.
 */
const walledOf = (wrap: Wrap | undefined, spec: HarnessSpec, r: SpawnRequest, io: HarnessIO, own: string) => {
  const command = spec.command(r, io);
  if (wrap === undefined) return command;
  const { cmd, args, env, temp } = wrap({ cmd: command.cmd, args: command.args, files: walledFilesOf(io, own) });
  const added = { ...env, ...(temp === undefined ? {} : spec.tempEnv?.(temp, r)) };
  return { ...command, cmd, args, ...(Object.keys(added).length === 0 ? {} : { env: { ...command.env, ...added } }) };
};

/**
 * What the runner named for a harness's command, which a wall gives back: the files it reads, and the run's own folder (`own`), the one
 * path it writes. The sessions' drain is given by its folder, which holds it alone: a bound file stays the one that was there at the
 * start, and a file the host renames into a bound folder, or removes from it, is seen.
 */
const walledFilesOf = (io: HarnessIO, own: string) =>
  [
    ...[io.closeoutSchemaFile, io.mcpConfigFile, io.requestFile, io.drainFile && path.dirname(io.drainFile)].flatMap((p) =>
      p === undefined ? [] : [{ path: p }],
    ),
    { path: own, write: true },
  ] satisfies WrapFile[];

/** How a spawn's worker is started: its log, whether it starts bare where its scope is refused, and this spawn's secrets. */
const workerFor = (r: SpawnRequest, log: string, unlimited: boolean) => ({
  log,
  bareIfRefused: unlimited,
  ...(r.secretEnv ? { env: r.secretEnv } : {}),
});

/** A session's `files`, beside its run file, split into its log and streams (`output`, `isOutputFile`) and the rest (`files`). */
const outputApart = (files: readonly string[]) => ({
  files: files.filter((file) => !isOutputFile(file)),
  output: files.filter(isOutputFile),
});

/** The most characters of a session's log `logs` answers, and the bytes read for them: none takes more than three for each. */
const LOG_TAIL = { chars: 8_000, bytes: 24_000 };

/**
 * A detached runner's `kept`: what `forgetRunOf` would remove of each session, its streams apart (`outputApart`), and the record it
 * leaves, off one listing.
 */
const keptRunOf = (spec: HarnessSpec, root: string) =>
  ((sessions) =>
    Effect.suspend(() => {
      const keeps = sessionFilesOf(spec, root);
      const records = keeps.records(sessions);
      return keptOf(spec.name, sessions, ({ name }) => ({ ...outputApart(keeps.files(name)), records: records.get(name) ?? [] }));
    })) satisfies NonNullable<RunnerOps['kept']>;

/**
 * A detached runner's `transcript`, for a spec that keeps one: read from the harness's own record, found by the run's `nativeId`
 * off its own run file; a name with no run file is taken for that id itself, its folders read off the run file of `name`, the
 * session's, where the caller gives it.
 */
const transcriptOf = (spec: HarnessSpec, root: string, reader: NonNullable<HarnessSpec['transcript']>) =>
  ((sessionId, after, name) =>
    Effect.tryPromise({
      try: async () => {
        const hit = runNamed(spec, root, sessionId);
        const nativeId = hit ? hit.run.nativeId : sessionId;
        const kept = hit ?? (name === undefined ? undefined : runNamed(spec, root, name));
        return readTranscript(nativeId ? reader.file(nativeId, kept?.run) : undefined, after, reader.events);
      },
      catch: (cause) =>
        new RunnerError({ verb: 'transcript', message: `${spec.name}: ${cause instanceof Error ? cause.message : String(cause)}` }),
    })) satisfies NonNullable<RunnerOps['transcript']>;

/**
 * The runner's `follow`, for a spec that keeps its streams, its transcript, and says what its stdout tells of text being written
 * (`partials`): the run under the name followed by its own run file, its stdout and its transcript (`followOf`).
 */
const followOps = (spec: HarnessSpec, root: string, dir: string) => {
  const { streams, transcript, partials } = spec;
  if (!streams || !transcript || !partials) return {} satisfies Pick<RunnerOps, 'follow'>;
  const runOf = (name: string) => {
    const at = runAt(spec, root, name);
    if (!at || 'unread' in at) return at;
    return {
      state: stateOfWord(wordOf(spec, root, name, at.run, instantNow())),
      ...(at.run.nativeId ? { nativeId: at.run.nativeId } : {}),
      folders: at.run,
    };
  };
  return {
    follow: (name) =>
      followOf(
        {
          harness: spec.name,
          run: () => runOf(name),
          stdout: keptAt(spec, root, name, 'stdout'),
          dir,
          prefix: `${safe(name)}.`,
          partials,
          transcript,
        },
        name,
      ),
  } satisfies Pick<RunnerOps, 'follow'>;
};

/**
 * The verbs of a detached runner over the files beside a run's: its streams (`outputOps`, `followOps`), what the scope its run file
 * names holds now (`inUse`), `forget`, `kept` and `compact`.
 */
const runFileOps = (spec: HarnessSpec, root: string, dir: string) => ({
  ...outputOps(spec, root),
  inUse: (name: string) => Effect.sync(() => inUseIn(runNamed(spec, root, name)?.run.cgroup)),
  ...followOps(spec, root, dir),
  ...compactOps(spec, dir),
  forget: forgetRunOf(spec, root),
  kept: keptRunOf(spec, root),
  ...(spec.bridgeAsked ? { bridgeAsked: spec.bridgeAsked } : {}),
});

/**
 * The runner of a detached harness: a worker per session (`bin/ae-worker.ts`), and the directory `runs/<spec's name>`
 * under `root` as its registry, read fresh every pass, the same shape as `claude agents`. Beside each run file: the
 * harness's output (`.log`, in parts for a long-lived run, `kept-output.ts`), what was read of it once the run was over (`.said`,
 * `harness/detached/said.ts`), the folder
 * its session writes, its closeout in it (`.own`, `own-folder.ts`), the closeout's schema, its MCP config, the spawn request where its spec
 * reads one (`.request.json`, left out of the listing as the schema is), its inbox (`.inbox.jsonl`, so never read as a run file), and a
 * stop asked of it (`.stop`: a file of its own, so the run file keeps one writer, the worker, and not `.json`, so never a run file).
 *
 * A look told which sessions to read (`observeFor`) reads each one's own run file, output and closeout, and no other run's;
 * `observe` lists them all (`readAll`), for the views and verbs that read every session. A run file is listed by its name
 * alone: a schema or an MCP config is also JSON, and a payload that carried a `name` would otherwise be read as a
 * session. Listed, a half-written file, one in no shape a worker writes, or one gone between the listing and the read, is
 * skipped: the next pass reads it whole. Asked for by name, one there that cannot be read is `unread`, never gone.
 *
 * What a run said, as a sighting carries it:
 *
 * - `statementOf`: the harness's final answer, if it wrote one, with no time: `spawn` made its folder anew before it launched the
 *   run, so the run's own process wrote it, and a resumed run's parent wrote its own under its own name. Text that does not
 *   parse is carried as text — what counts as a valid closeout is the reader's business, not the runner's.
 * - `outputOf`: what the spec reads in the harness's output, whose statement has no time for the same reason: `spawn`
 *   cleared the output first. Read again only when the capture has changed, so a finished run's output is read once per
 *   change of it, by any process: what was read is kept beside it (`outputIn`).
 *   A refusal is kept by this process alone, as a read is.
 * - `usageOf`: what a run's output says it used, as the attempt's own. A resumed run of a spec whose totals carry the
 *   parent's (`resumeCostCarried`) has the parent's taken off, as its spawn wrote them on its run file (`carried`): the
 *   parent is the run under the id it resumed that started last before it (`parentOf`). A run file spawned before
 *   `carried` was written has its parent looked for among every run file, on that look alone. No parent, a parent that
 *   printed no total, or a total that would go below nothing: that measure is dropped, never overcounted.
 *
 * - `spawn`, in order (the plan it writes names the socket the worker wakes the engine on at its end, `wakeSocketOf`):
 *   1. Resolves the task's `cwd` from the process that launches: relative, the worker would start in
 *      it and launch the harness in the same path again, from inside it (`spawn sh ENOENT` for `cwd: 'repo'`). `file`
 *      refuses one; this is for a journal written otherwise, or by hand, and a caller of the runner itself.
 *   2. Refuses a `cwd` that is not a directory, because `spawn` does not throw for it: the child emits the error later,
 *      and, unheard, that event kills the process that launched the worker — the engine.
 *   3. Clears what the previous attempt under the name left and writes the files the run is given, taking the `io` they say
 *      (`spawnFiles`): a re-spawn of the same attempt must not find the previous one's answer waiting for it, nor a stop
 *      asked of it, nor, of a long-lived run, a part of its output, removed with that of the attempts too old to keep theirs
 *      (`plannedOutput`); it is given the closeout's schema, the servers its task names and no more, and, for a spec with
 *      `needsRequest`, the spawn request itself. The inbox is never written or cleared: it is the person's, and a run
 *      spawned again under the name starts past what was said to the one before it.
 *   4. Writes the run file before the launch, with no pid: the run is intended, and a crash here leaves a file that says
 *      so. The worker overwrites it with its own pid the moment it starts, keeping what the spawn wrote. A resumed run of a
 *      spec with `resumeCostCarried` carries its parent's totals on it (`carried`), found among the run files once, here.
 *   5. Launches the worker detached, stdio ignored, unref'd: it outlives this process by design. Its `error` event is
 *      heard, so a launch that fails after `spawn` returns never takes the engine down with it; the run file it leaves
 *      says working with no pid, and the lease calls that dead once the process is gone.
 *   6. Writes who the worker is beside the run (`.launched`: its pid, start and boot), so a look that finds its beat stale tells
 *      a worker slow to start, or to beat under load, from one that is gone (`workerSeen`). A crash before this write leaves a
 *      run judged by the clock alone, and a release of it leaves `.stop`, so a worker that starts late starts nothing.
 *
 *   Every step runs before the worker is launched, or is the launch: whatever threw, no session is running under the
 *   name, and the spawn is refused.
 * - `observe`: a sighting per run file, whose `sessionId` is the run's name, this runner's handle. `nativeId` is the
 *   harness's own, read by the worker from its start event (`HarnessSpec.start`) — present only once the harness has printed
 *   it, which is why resume is best-effort for this kind of harness and exact for one with a registry. The closeout is the file the harness
 *   wrote its answer to, when it wrote one (`statementOf`), otherwise what its output says (`outputOf`). The exit code is
 *   the process's own, once it has one: the worker writes -1 when there is none — killed by a signal, or never started —
 *   and that is reported as no code, not as a code. A run whose output the spec refuses, or whose start event its worker
 *   refused (`startRefused`), is left out while its process runs, and read as `failed` once it has ended (`lookOf`): with no id
 *   for a refused start, and nothing its output says for a refused output. Why is said as a warning on every look
 *   (`startRefusalOf`, `outputRefusalOf`), and the harness's others are read.
 * - `observeFor`: the same sighting for each name expected that has a run file, and the name `unread` for one whose file is
 *   there and unreadable, or whose start or output was refused and whose process still runs, said as `observe` says it and
 *   answered by name (`unreadWhy`).
 * - `find`: the run under a name, off its own run file alone, as `detachedFind`; `stop` and `transcript` read by it.
 * - `stop` (`stopRunOf`), in order, for any run, ended or not:
 *   1. Leaves the stop on disk (`.stop`), holding the first ask's instant. The run file exists before the worker has written
 *      its own pid, and a stop in that window has no process to signal; the worker reads the stop once its pid is published,
 *      before it starts the harness, writes `stopped` and starts nothing.
 *   2. Reads the run file again, and sends SIGTERM to a working worker whose pid is above 0: `process.kill(0, …)` signals
 *      this process's entire process group. The worker kills the harness's process group and writes `stopped` — that
 *      state is the worker's to write, as the one that saw it happen. It hears SIGTERM from the moment its pid is on
 *      disk, and a worker already gone is no error.
 *   3. For a run that has ended — its worker wrote its end, or is gone — sends what is left in its harness's process group
 *      (`harness`, `groupLeft`) and in the scope its worker recorded (`cgroup`, `scopeLeft`) SIGTERM, and SIGKILL once the run's stop
 *      grace has passed since the first ask (`leftSignal`), the scope's by its `cgroup.kill` (`endScopeIn`). Nothing is written or
 *      sent for an ended run that left nothing.
 *
 *   Whichever came first, one of the two sees the other — a worker that read no stop published its pid before the stop
 *   was written, so the second read finds it — and a stop that lands at any moment is heard, on the pass that sends it.
 * - `release`: nothing for a run still at work (its worker's own exit writes what it cost); otherwise `stop`'s, failing with a
 *   `RunnerError` while its harness's group or its scope still holds a process, so the engine asks again on its next pass. No run file is
 *   removed: they are the record `logs` reads.
 * - `logs`: the last 8000 characters of the harness's output, its end alone read.
 * - `output` (a spec with `streams`): one stream of the run under a name, all that is kept of it or its last bytes, read from its own
 *   file, or parts (`kept-output.ts`), alone, or out of the log once the run has ended (`kept-once.ts`); `undefined` when there is none, a
 *   run spawned before the spec kept streams among them.
 * - `transcript` (a spec with `transcript`): the conversation, from the harness's own record, found by the harness's own
 *   id — the run's `nativeId`, which the worker reads off the harness's start event, so until it has printed one there is
 *   nothing to read. A name with no run file is taken for that id itself: the id an attempt's end was recorded with,
 *   which is what the engine asks by once the attempt has ended, giving the session's name beside it, whose run file says the
 *   folders the record is in.
 * - `say` (a spec with `input`, `sayTo`): words for a running session, appended to its inbox as the line its harness reads,
 *   for its worker to write on. Its own run file alone is read, as `find` reads it. Appended is not read: the worker writes a
 *   line on within a second, and one appended in the second before the harness's closing line is never written on.
 *   Refused, with nothing appended, where no worker would write the words on: no run under the name, or a run file that
 *   cannot be read; a run its worker started with no input; a run whose harness has printed its closing line; one that is
 *   not working; and words whose line holds a line break, which would reach the harness as two, or as half a message.
 * @param spec The detached harness its sessions run on.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs, its registry.
 * @param options The worker's stop grace and beat, and the slice and program a limited run's scope is made with, each the shipped default
 *   where unset.
 */
export const detachedOps = (spec: HarnessSpec, root: string, options: DetachedOptions = {}) =>
  runnerOf(
    spec,
    root,
    { ...workerBoundsOf(options), wake: wakeSocketOf(root) },
    options.backend ?? hostBackend(),
  ) satisfies RunnerOps as RunnerOps;

/** SIGTERM to the worker of the run under `name`, its run file read again: one that says `working`, with a pid above 0. */
const signalWorker = (spec: HarnessSpec, root: string, name: string) => {
  const again = runNamed(spec, root, name);
  if (!again || again.run.state !== 'working' || again.run.pid <= 0) return;
  try {
    process.kill(again.run.pid, 'SIGTERM');
  } catch {}
};

/** `signal` sent to the process group `group`; a group gone since it was looked for is no error. */
const signalGroup = (group: number, signal: LeftSignal) => {
  if (signal === 'none') return;
  try {
    process.kill(-group, signal);
  } catch {}
};

/** What an ended run left that still runs, and was signalled: its harness's process group, its scope, or both. */
type Left = { group?: number; scope?: ScopeLeft };

/** The worker of `run` that wrote its end, spared by `scopeLeft` and `endScopeIn`: it exits on its own within its stop grace. */
const endedWorker = (run: RunFile) => (run.state !== 'working' && run.pid > 0 ? run.pid : undefined);

/** What the ended `run` left that still runs, in its harness's group and in its scope (`groupLeft`, `scopeLeft`); `undefined` for none. */
const leftBy = (run: RunFile) => {
  const group = groupLeft(run.harness);
  const scope = scopeLeft(run.cgroup, endedWorker(run));
  return (
    group === undefined && scope === undefined
      ? undefined
      : { ...(group === undefined ? {} : { group }), ...(scope === undefined ? {} : { scope }) }
  ) satisfies Left | undefined;
};

/** `signal` sent to what the ended `run` `left`: its harness's group, and its scope, the latter by `cgroup.kill` for SIGKILL. */
const endLeft = (run: RunFile, { group, scope }: Left, signal: LeftSignal) => {
  if (group !== undefined) signalGroup(group, signal);
  if (scope !== undefined && signal !== 'none') endScopeIn(scope.folder, signal, endedWorker(run));
};

/**
 * A stop of the run of `spec` under `name`, whatever its word, and what it left behind, still to end (`stop`, `release`), its stop
 * grace the run's own, else `graceMs`:
 *
 * 1. Nothing to do for no run, or a run whose worker is gone and whose harness's group and scope are empty (`groupLeft`,
 *    `scopeLeft`).
 * 2. The first ask is kept in `.stop` (`firstAsked`): the worker reads the file by its existence, before it starts its harness, and
 *    the grace below is measured from the instant it holds. A run whose beat is stale and whose worker cannot be told (`unknown`: no
 *    `.launched`, as a run spawned before it was written, or no `/proc`) gets the file alone, so a worker that starts late starts
 *    nothing: no signal goes to a pid nothing proves is its worker, which after a reboot may be any process of this user.
 * 3. A run whose word is `working` (a fresh beat: somebody beats it, a worker started again by hand that its spawn's `.launched` does
 *    not name included; or a stale one whose worker is seen running, by pid, start and boot): SIGTERM to the worker
 *    (`signalWorker`). The worker ends its harness's group and writes `stopped`.
 * 4. A run whose word is not `working` (its worker wrote its end, or is gone): its harness's group and its scope, which nobody else
 *    will stop, are sent what `leftSignal` picks, SIGTERM within the stop grace since the first ask and SIGKILL after; the scope is
 *    killed whole by its `cgroup.kill` (`endScopeIn`), so a process that left the group, or forked meanwhile, goes with it. A worker
 *    that wrote its end is spared the count and the SIGTERM: it exits on its own within the stop grace.
 */
const stopRunOf = (spec: HarnessSpec, root: string, graceMs: number) => (name: string) => {
  const hit = runNamed(spec, root, name);
  if (!hit) return undefined;
  const now = instantNow();
  let seen: WorkerSeen | undefined;
  const worker = () => (seen ??= workerSeen(besideRun(spec, root, name, LAUNCHED_END)));
  const word = leased(hit.run, now, worker);
  const atWork = word === 'working';
  const left = atWork ? undefined : leftBy(hit.run);
  const mayStartLate = hit.run.state === 'working' && !atWork && worker() === 'unknown';
  if (!atWork && !mayStartLate && left === undefined) return undefined;
  const asked = firstAsked(besideRun(spec, root, name, 'stop'), now);
  if (atWork) signalWorker(spec, root, name);
  if (left === undefined) return undefined;
  endLeft(hit.run, left, leftSignal(true, asked.first ? undefined : elapsedMs(asked.at, now), hit.run.stopGraceMs ?? graceMs));
  return left;
};

/**
 * A detached runner's `release`: nothing for a run still at work, whose worker's own exit writes what it cost; else its stop
 * (`stopRunOf`), failing while its harness's group or its scope still holds a process, so the engine asks again on its next pass; then its
 * temp folder removed.
 */
const releaseOf = (spec: HarnessSpec, root: string, graceMs: number) =>
  ((session) =>
    Effect.try({
      try: () => {
        const name = session.sessionId;
        const hit = runNamed(spec, root, name);
        if (!hit || wordOf(spec, root, name, hit.run, instantNow()) === 'working') return;
        const left = stopRunOf(spec, root, graceMs)(name);
        if (left) throw new Error(LEFT_RUNNING(name, left));
        sessionTempGone(root, name);
      },
      catch: (cause) =>
        new RunnerError({ verb: 'release', message: `${spec.name}: ${cause instanceof Error ? cause.message : String(cause)}` }),
    })) satisfies NonNullable<RunnerOps['release']>;

/** Why a release of the run under `name` is asked again: what it `left` still runs, and has been signalled. */
const LEFT_RUNNING = (name: string, { group, scope }: Left) => {
  const held = [
    ...(group === undefined ? [] : [`its harness's process group ${group}`]),
    ...(scope === undefined ? [] : [`its scope ${scope.folder} (pids ${scope.pids.join(', ')})`]),
  ].join(' and ');
  const look = scope === undefined ? `-g ${group ?? 0}` : `-p ${scope.pids.join(',')}`;
  return (
    `\`${name}\` has ended, and ${held} still holds a process: it was sent SIGTERM, and SIGKILL once its stop grace has passed, on` +
    ` the passes that ask again. A process that outlives SIGKILL is stuck in the kernel: \`ps -o pid,stat,cmd ${look}\` names it.`
  );
};

/** What a request's run file keeps of what it asked: its termination message, its spend cap and its folders. */
const askedOf = (spec: HarnessSpec, r: SpawnRequest) => ({ ...terminationOf(spec, r), ...capOf(r), ...folderOf(r) });

/** The conversation a request resumes, and the cost it carries, where the harness carries one across a resume. */
const resumedOf = <C>(spec: HarnessSpec, r: SpawnRequest, carried: (resumeFrom: string) => C) =>
  r.resumeFrom ? { resumeFrom: r.resumeFrom, ...(spec.resumeCostCarried ? { carried: carried(r.resumeFrom) } : {}) } : {};

/** What a look at a run finds: its sighting, a warning, or both. */
type Looked = { sighting?: Sighting; warning?: string };

/** The closing statement the session of the run of `spec` under `name` wrote (`detachedOps`), its bytes counted; none if it wrote none. */
const statementOf = (spec: HarnessSpec, root: string, name: string) => {
  const file = writtenBy(spec, root, name, ANSWER_FILE);
  let bytes: Buffer | null;
  try {
    bytes = file === undefined ? null : ownBytesOf(file);
  } catch {
    return undefined;
  }
  if (bytes === null) return undefined;
  countRead(bytes.length);
  const text = bytes.toString('utf8');
  return { payload: Option.getOrElse(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text), () => text) };
};

/** What a runner's workers are bounded by: the options' bounds, and the socket each wakes the engine on. */
type RunnerBounds = ReturnType<typeof workerBoundsOf> & { wake: string };

/** `detachedOps`, its workers' bounds read. */
const runnerOf = (spec: HarnessSpec, root: string, { keep, ...bounds }: RunnerBounds, backend: Backend) => {
  const dir = path.join(root, 'runs', spec.name);
  const runFile = (name: string) => runFileOf(spec, root, name);
  const logFile = (name: string) => path.join(dir, `${safe(name)}.log`);
  const schemaFile = (name: string) => path.join(dir, `${safe(name)}.schema.json`);
  const mcpFile = (name: string) => path.join(dir, `${safe(name)}.mcp.json`);
  const requestFile = (name: string) => path.join(dir, `${safe(name)}.request.json`);
  const inboxFile = (name: string) => inboxFileOf(spec, root, name);
  const stopFile = (name: string) => path.join(dir, `${safe(name)}.stop`);
  const launchedFile = (name: string) => besideRun(spec, root, name, LAUNCHED_END);
  const saidFiles = (name: string) => saidFilesAt(path.join(dir, safe(name)), spec.streams);

  const readAll = () => runsIn(dir);

  const outputs: SaidMemo = new Map();
  const outputOf = (name: string, run: RunFile, word: string) =>
    spec.readOutput && outputIn(spec.readOutput, outputs, name, saidFiles(name), saidWhen(run, word !== 'working', spec.keepOutput));

  const carriedBy = (all: readonly Run[], resumeFrom: string, before: number, except?: string) => {
    const parent = parentOf(all, resumeFrom, before, except);
    const told = parent && outputOf(parent.name, parent.run, wordOf(spec, root, parent.name, parent.run, instantNow()));
    return carriedOf(told && 'read' in told ? told.read : undefined);
  };

  const usageOf = (run: RunFile, read: HarnessOutput | undefined, all: () => readonly Run[]) =>
    !read?.usage || !spec.resumeCostCarried || !run.resumeFrom
      ? read?.usage
      : lessCarried(read.usage, run.carried ?? carriedBy(all(), run.resumeFrom, startOf(run)), read.ownTokens);

  const lookAt = (name: string, run: RunFile, now: Instant, all: () => readonly Run[]) => {
    const word = wordOf(spec, root, name, run, now);
    const { as, output, warning } = lookOf(spec, name, run, word, () => outputOf(name, run, word), logFile(name));
    if (as === 'unread') return { warning } satisfies Looked as Looked;
    const usage = usageOf(run, output?.read, all);
    return withSpent(spec, run, sightingOf(name, run, word, statementOf(spec, root, name), output, usage, as === 'failed'), warning);
  };

  return {
    spawn: (asked) =>
      Effect.try({
        try: () => {
          const r = { ...asked, cwd: path.resolve(asked.cwd) };
          const { argv, wrap, ...limit } = startable(r, backend, spec.reads?.(r));
          fs.mkdirSync(dir, { recursive: true });
          const output = outputFilesAt(path.join(dir, safe(r.name)));
          outputs.delete(r.name);
          const io = spawnFiles(spec, r, {
            run: runPathOf(spec, root, r.name),
            answer: ANSWER_FILE,
            schema: schemaFile(r.name),
            mcp: mcpFile(r.name),
            request: requestFile(r.name),
            output,
            kept: saidFiles(r.name).kept,
            stop: stopFile(r.name),
            launched: launchedFile(r.name),
          });
          const { cmd, args, env, ranIn } = walledOf(wrap, spec, r, io, ownFolderOf(runPathOf(spec, root, r.name)));
          const input = spawnInput(spec, r, inboxFile(r.name));
          const plan = {
            name: r.name,
            cmd,
            args,
            cwd: r.cwd,
            logFile: output.log,
            ...(env ? { env } : {}),
            ...(spec.streams ? { streams: { stdout: output.stdout, stderr: output.stderr } } : {}),
            stopFile: stopFile(r.name),
            ...(spec.start ? { start: spec.start } : {}),
            ...resumedOf(spec, r, (from) => carriedBy(readAll(), from, Date.now(), r.name)),
            ...(input ? { input } : {}),
          };
          fs.writeFileSync(
            runFile(r.name),
            firstRunFile({ ...plan, ...askedOf(spec, r), ...bounds, ...plannedOutput(spec, dir, r, keep), ...limit, ranIn }),
          );
          const pid = startWorker(runFile(r.name), r.cwd, argv, workerFor(r, logFile(r.name), limit.memoryLimit === undefined));
          if (pid !== undefined) writeLaunched(launchedFile(r.name), pid);
        },
        catch: (cause) => new RunnerError({ verb: 'spawn', message: `${spec.name}: ${String(cause)}`, refused: true }),
      }),

    observe: sayingUnread(
      Effect.try({
        try: () => {
          const now = instantNow();
          const all = readAll();
          const looks = all.map(({ name, run }) => ({ name, ...lookAt(name, run, now, () => all) }));
          const value = new Map(looks.flatMap(({ name, sighting }) => (sighting ? [[name, sighting] as const] : [])));
          return { value, warnings: looks.flatMap(({ warning }) => (warning ? [warning] : [])) };
        },
        catch: observeErrorOf(spec),
      }),
    ),

    observeFor: (expected) =>
      sayingUnread(
        Effect.try({
          try: () => {
            const now = instantNow();
            let listing: Run[] | undefined;
            const all = () => (listing ??= readAll());
            return lookedFor(
              expected.map((e) => e.name),
              (name) => {
                const at = runAt(spec, root, name);
                return !at ? undefined : 'run' in at ? lookAt(name, at.run, now, all) : {};
              },
            );
          },
          catch: observeErrorOf(spec),
        }),
      ),

    stop: (sessionId) =>
      Effect.try({
        try: () => void stopRunOf(spec, root, bounds.stopGraceMs)(sessionId),
        catch: (cause) => new RunnerError({ verb: 'stop', message: String(cause) }),
      }),

    release: releaseOf(spec, root, bounds.stopGraceMs),

    logs: (sessionId) =>
      Effect.try({
        try: () => streamIn(keptAt(spec, root, sessionId, 'log'), LOG_TAIL.bytes)?.slice(-LOG_TAIL.chars) ?? '(no output yet)',
        catch: (cause) => new RunnerError({ verb: 'logs', message: String(cause) }),
      }),

    ...runFileOps(spec, root, dir),
    ...(spec.transcript ? { transcript: transcriptOf(spec, root, spec.transcript) } : {}),
    ...(spec.input ? { say: sayTo(spec, root, spec.input) } : {}),
  } satisfies RunnerOps;
};
