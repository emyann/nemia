/**
 * Where the e2e's things are, and what a worker (worker.ts) sets up for the pages it visits to read: the store its api serves, the
 * environment it runs in, whether the page being visited is pictured, and what draft's stand-in inbox has heard. Each worker is a process
 * of its own, so each has its own. Set only by the worker, through `setStore`, `setApiEnv` and `setPhotographing`; a page reads them when
 * it is visited, never as it is imported, when the worker has set up nothing yet.
 */
import { execFileSync } from 'node:child_process';
import { MessageChannel, receiveMessageOnPort, Worker, type MessagePort } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';

export const WEB = path.resolve(import.meta.dirname, '..', '..');
export const REPO = path.resolve(WEB, '..', '..');
export const API = path.join(REPO, 'apps', 'api');
export const OUT = path.resolve(process.env.WF_ARTIFACTS || path.join(REPO, '.e2e'));

/** `text` without the colour codes a terminal reads. */
// oxlint-disable-next-line no-control-regex -- a terminal colour code starts with ESC, which is what this strips
export const plain = (text: string) => text.replace(/\x1b\[[0-9;]*m/g, '');

/** Gives write back to the folder `dir` and to every folder in it, never through a symbolic link, which may lead outside. */
function unlock(dir: string) {
  fs.chmodSync(dir, 0o755);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) if (entry.isDirectory()) unlock(path.join(dir, entry.name));
}

/**
 * Removes `at` whole, there or not, the folders a store keeps read-only (`frozen/`) included, and nothing outside it: a symbolic link
 * goes, and what it leads to is left as it is.
 * @param at The file or folder to remove.
 */
export function removeWhole(at: string) {
  if (fs.lstatSync(at, { throwIfNoEntry: false })?.isDirectory()) unlock(at);
  fs.rmSync(at, { recursive: true, force: true });
}

/** A package's file, from the nearest node_modules above the web app — where a worktree's link leads. */
export function fromNodeModules(file: string) {
  for (let dir = WEB; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules', file);
    if (fs.existsSync(candidate)) return candidate;
    if (dir === path.dirname(dir)) throw new Error(`no node_modules/${file} above ${WEB}. Run \`npm install\` in the repository.`);
  }
}

/**
 * `file` written as `text` in one step, by a file beside it renamed over it: the api, another process, reads the old text or the new and
 * never the empty or half file `fs.writeFileSync` leaves while it writes, which the loader refuses with a 422. What a page writes to a
 * file the board may be reading at the time, such as one it puts back after a save.
 * @param file The file.
 * @param text What it holds after.
 */
export function writeWhole(file: string, text: string) {
  const beside = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.new`);
  fs.writeFileSync(beside, text);
  fs.renameSync(beside, file);
}

/** The seeded store, a temporary WF_ROOT, while the e2e runs. */
export let store: string | undefined;
export function setStore(to: string | undefined) {
  store = to;
}
/**
 * The person's token the seeded store keeps (`seatToken`, served.ts): every api route asks for one, so each browser context a page opens
 * on the worker's seat is given it as the board's cookie (`seated`), and a request a page makes from Node presents it as its bearer.
 */
export let seatToken: string | undefined;
export function setSeatToken(to: string | undefined) {
  seatToken = to;
}
/** The environment the api runs in — its store, its `claude`, where sessions register — for a `wf` a page runs on the same store. */
export let apiEnv: NodeJS.ProcessEnv = {};
export function setApiEnv(to: NodeJS.ProcessEnv) {
  apiEnv = to;
}
/**
 * Whether the page being visited is pictured: `photograph` takes no picture while it is false, but a failure's. Set by `visitAll`, page by
 * page, from the run's plan (`planOf`): false unless the e2e was run with `--photos`.
 */
export let photographing = false;
export function setPhotographing(to: boolean) {
  photographing = to;
}
/**
 * Whether what is pictured is measured too: `photograph` writes each picture's text pairs beside it while it is true (`measure`,
 * contrast.ts). Set by `visitAll` from the run's plan: false unless the e2e was run with `--photos --contrast`.
 */
export let measuring = false;
export function setMeasuring(to: boolean) {
  measuring = to;
}
/** Every line said to draft's session (SAYING), off its say file, in order: what the `say` page holds its words to. */
export const heard: unknown[] = [];

/** A pass's read of the runs' status, as the run controller judges and records it (`runStatusesPassed`): what the lists are served from. */
const STATUS_PASS =
  "import { engine, runStatusesPassed, runWith, builtin, storeConfigLayer } from 'agent-orchestrator'; import { Effect } from 'effect'; const e = engine(process.env); console.log(JSON.stringify(await runWith(e, builtin(Effect.provide(runStatusesPassed(e), storeConfigLayer(process.env))))));";

/** Each run's stats rows written from its journals now, as the tick's pass writes them (`statsRecorded`): what the stats are read from. */
const STATS_PASS =
  "import { engine, statsRecorded, runWith, builtin, storeConfigLayer } from 'agent-orchestrator'; import { Effect } from 'effect'; await runWith(engine(process.env), builtin(Effect.provide(statsRecorded(), storeConfigLayer(process.env))));";

/** A pass's read of where the store's branches stand, as the tick's pass reads it and writes it down (`passStanding`). */
const PASS =
  "import { engine, passStanding, RunDoor, runWith, builtin, storeConfigLayer } from 'agent-orchestrator'; import { Effect } from 'effect'; await runWith(engine(process.env), builtin(Effect.provide(Effect.flatMap(Effect.flatMap(RunDoor, (door) => door.runs.page({ limit: 500 })), ({ items }) => passStanding(items)), storeConfigLayer(process.env))));";

/**
 * The script a worker's helper runs, in a process of the api's package on the api's environment: each line on its stdin a request, a
 * function's body and what it is given, run with `agent-orchestrator/testing` as `t`, the store's root as `root` and the request's `input`,
 * and each answer a line on its fd 3, what the body returned or what it threw. Its own stdout and stderr are the worker's.
 */
const HELPER = `import * as t from 'agent-orchestrator/testing';
import fs from 'node:fs';
import readline from 'node:readline';
const Body = (async () => {}).constructor;
for await (const line of readline.createInterface({ input: process.stdin })) {
  const { body, input } = JSON.parse(line);
  let answer;
  try {
    answer = { out: String((await new Body('t', 'root', 'input', body)(t, process.env.WF_ROOT, input)) ?? '') };
  } catch (err) {
    answer = { error: String(err instanceof Error ? (err.stack ?? err.message) : err) };
  }
  fs.writeSync(3, JSON.stringify(answer) + '\\n');
}`;

/**
 * The thread that holds the helper: it starts it, passes each request on, and hands each answer back on `port`, raising `signal` for the
 * page waiting on it. It loads no package.
 */
const RELAY = `const { workerData } = require('node:worker_threads');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const { port, signal, cwd, env, script } = workerData;
const helper = spawn(process.execPath, ['--input-type=module', '--eval', script], { cwd, env, stdio: ['pipe', 'inherit', 'inherit', 'pipe'] });
const answer = (said) => { port.postMessage(said); Atomics.store(signal, 0, 1); Atomics.notify(signal, 0); };
readline.createInterface({ input: helper.stdio[3] }).on('line', (line) => answer(JSON.parse(line)));
helper.on('exit', (code, by) => answer({ error: 'the e2e helper in the api package ended (' + (by ?? code) + ')' }));
port.on('message', (asked) => helper.stdin.write(JSON.stringify(asked) + '\\n'));`;

/**
 * The worker's helper, started on the first request for the store it serves, and started again for another store, or once it has ended:
 * a word from it that nobody asked for is its end.
 */
let helper: { root: string | undefined; port: MessagePort; signal: Int32Array; thread: Worker } | undefined;

/** How long a page waits on one answer of the helper before it gives up on it. */
const HELPER_WAIT_MS = 120_000;

/**
 * What `body` returns, as text, run by the worker's helper in a process of the api's package on the api's environment, with
 * `agent-orchestrator/testing` as `t`, the store's root as `root` and `input` as given: how the e2e, which imports no package, reads and
 * writes a run's record, a record of the store's keyspace. One process for the worker's life, not one per call, since each loads the
 * package anew.
 * @param body The body of an async function of `t`, `root` and `input`.
 * @param input What the body is given as `input`.
 */
const inApi = (body: string, input: unknown = '') => {
  const at = helperNow();
  Atomics.store(at.signal, 0, 0);
  at.port.postMessage({ body, input });
  if (Atomics.wait(at.signal, 0, 0, HELPER_WAIT_MS) === 'timed-out')
    throw new Error(`the e2e helper in the api package gave no answer in ${HELPER_WAIT_MS / 1000} s: read its stderr above`);
  const said = receiveMessageOnPort(at.port)?.message as { out: string } | { error: string } | undefined;
  if (said === undefined || 'error' in said) throw new Error(said?.error ?? 'the e2e helper in the api package answered nothing');
  return said.out;
};

/** The worker's helper for the store the api serves now, started where there is none for it or the one there has ended. */
function helperNow() {
  const ended = helper !== undefined && receiveMessageOnPort(helper.port) !== undefined;
  if (helper !== undefined && !ended && helper.root === apiEnv.WF_ROOT) return helper;
  void helper?.thread.terminate();
  const { port1, port2 } = new MessageChannel();
  const signal = new Int32Array(new SharedArrayBuffer(4));
  const thread = new Worker(RELAY, {
    eval: true,
    workerData: { port: port2, signal, cwd: API, env: apiEnv, script: HELPER },
    transferList: [port2],
  });
  thread.unref();
  port1.unref();
  const made = { root: apiEnv.WF_ROOT, port: port1, signal, thread };
  helper = made;
  return made;
}

/**
 * The text of the record of the run `id` in the seeded store, as the tick wrote it: what a page keeps to put back. Throws where there is
 * none.
 * @param id The run's id.
 */
export function storedRecordText(id: string) {
  const text = inApi("return t.runText(root, input) ?? '';", id);
  if (!text) throw new Error(`the seeded store holds no record of run ${id}: seed it first`);
  return text;
}

/**
 * The record of the run `id` in the seeded store, as the tick wrote it: what a page reads to change it. Throws where there is none.
 * @param id The run's id.
 */
export function storedRecord(id: string) {
  return JSON.parse(storedRecordText(id)) as Record<string, unknown>;
}

/**
 * The steps the run `id` of the seeded store froze, in the order they run: what a page reads to change them.
 * @param id The run's id.
 */
export function storedSteps(id: string) {
  return JSON.parse(inApi('return JSON.stringify(t.stepsOfRecord(root, input));', id)) as Array<{ name: string; output?: unknown }>;
}

/**
 * The task `taskId` of the store at `root` made to hold the lines of `text`, a journal's text, in place of what it held: as the engine's
 * store holds a task, a row for each line.
 * @param root The store's root folder.
 * @param taskId The task.
 * @param text The journal's text, a line of JSON each.
 */
export function taskJournalWritten(root: string, taskId: string, text: string) {
  inApi('t.taskJournalWritten(input.root, input.taskId, input.text);', { root, taskId, text });
}

/**
 * The lines of `text` appended to the task `taskId` of the store at `root`, as the engine appends its events.
 * @param root The store's root folder.
 * @param taskId The task.
 * @param text The lines' text, a line of JSON each.
 */
export function taskJournalAppended(root: string, taskId: string, text: string) {
  inApi('t.taskJournalAppended(input.root, input.taskId, input.text);', { root, taskId, text });
}

/**
 * The journal of the task `taskId` in the store at `root`, as its rows hold it: a line of JSON each, none for a task with no row.
 * @param root The store's root folder.
 * @param taskId The task.
 */
export function taskJournalOf(root: string, taskId: string) {
  return inApi("return t.taskDocsOf(input.root, input.taskId).map((doc) => doc + '\\n').join('');", { root, taskId });
}

/**
 * Every task of the store at `root` with its journal as `taskJournalOf` gives it, by task id: what a page keeps to put back.
 * @param root The store's root folder.
 */
export function taskJournalsHeld(root: string) {
  const body =
    "return JSON.stringify(Object.fromEntries(t.taskIdsOf(input).map((id) => [id, t.taskDocsOf(input, id).map((doc) => doc + '\\n').join('')])));";
  return JSON.parse(inApi(body, root)) as Record<string, string>;
}

/**
 * The tick's last try of the schedule of `workflow` in `factory`, at the store the api serves, as the tick keeps it, or taken out.
 * @param schedule The schedule's factory and the workflow it starts.
 * @param tried The try: the fire it was for, when, and the run it started or why it was refused; absent to take it out.
 */
export function storeScheduleTry(schedule: { factory: string; workflow: string }, tried?: object) {
  inApi('t.scheduleTryPlanted(root, input.schedule, input.tried);', { schedule, tried });
}

/**
 * What the daemon's last pass left at the store at `root`, and nothing else of it: what it cost and the ceilings it ran with.
 * @param root The store's root folder.
 * @param last What the pass cost (`cost`), and the ceilings it ran with (`ceilings`), each as the tick keeps it.
 */
export function storeLastPass(root: string, last: { cost: object; ceilings: { sessions: number; runs: number } }) {
  inApi('t.lastPassPlanted(input.root, input.last);', { root, last });
}

/**
 * Lines added at the end of Nemia's chat at the store the api serves, each part written as its one writer writes it.
 * @param what The lines of each part (`outbox`, `delivered`, `stops`, `asks`, `answers`, `closed`), and the read mark (`read`).
 */
export function storeChat(what: object) {
  inApi('t.chatPlanted(root, input);', what);
}

/** All of Nemia's chat at the store the api serves taken away. */
export function dropStoredChat() {
  inApi('t.chatDropped(root);', null);
}

/** Nemia's chat at the store the api serves made one no read takes; answers what mends it. */
export function storedChatBroken() {
  inApi('t.chatUnreadable(root);', null);
  return () => void inApi('t.chatMended(root);', null);
}

/**
 * The task `taskId` taken out of the store at `root` with its events, there or not.
 * @param root The store's root folder.
 * @param taskId The task.
 */
export function taskJournalDropped(root: string, taskId: string) {
  inApi('t.taskForgotten(input.root, input.taskId);', { root, taskId });
}

/**
 * `steps` kept in the frozen store of the seeded store as `nemia start` keeps a run's: the digest a record names them by.
 * @param steps The steps to keep.
 */
export function keptSteps(steps: readonly unknown[]) {
  return inApi('return t.keepSteps(root, input);', steps);
}

/**
 * `steps` kept in the frozen store of the store at `root`, as `keptSteps` keeps them: what the seed writes before the api serves it.
 * @param root The store's root folder.
 * @param steps The steps to keep.
 */
export function keptStepsAt(root: string, steps: readonly unknown[]) {
  return inApi('return t.keepSteps(input.root, input.steps);', { root, steps });
}

/**
 * The record of the run `id` in the seeded store written as `text`, over the one there or none: what a page plants or changes.
 * @param id The run's id.
 * @param text The record's text.
 */
export function storeRecord(id: string, text: string) {
  inApi('t.plantRun(root, input.id, input.text);', { id, text });
}

/**
 * The record of the run `id` planted in the store at `root` as `text`, as `storeRecord` plants it: what the seed writes before the api
 * serves it.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param text The record's text.
 */
export function storeRunAt(root: string, id: string, text: string) {
  inApi('t.plantRun(input.root, input.id, input.text);', { root, id, text });
}

/**
 * What the run `id` of the store at `root` left on the disk listed into its rows, as the daemon's sweep lists it: no sweep runs here.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export function storeLeftListed(root: string, id: string) {
  inApi('await t.leftListed(input.root, input.id);', { root, id });
}

/**
 * `text` planted as the run `id`'s marker in the store at `root`, as `storeRunAt` plants a record: what the seed writes before the api
 * serves it.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param marker Which marker.
 * @param text What it holds.
 */
export function storeMarkerAt(root: string, id: string, marker: StoredMarker, text: string) {
  inApi('t.plantMarker(input.root, input.id, input.marker, input.text);', { root, id, marker, text });
}

/**
 * The ask `name` of the run `id` planted in the store at `root` as `text`: what the seed writes before the api serves it.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param name The ask's name (`approve-plan-1`).
 * @param text What it holds.
 */
export function storeAskAt(root: string, id: string, name: string, text: string) {
  inApi('t.plantAsk(input.root, input.id, input.name, input.text);', { root, id, name, text });
}

/**
 * The record of the run `id` taken out of the seeded store, there or not: a run removed as `nemia delete runs` leaves its key.
 * @param id The run's id.
 */
export function dropStoredRecord(id: string) {
  inApi('t.dropRun(root, input);', id);
}

/**
 * The text of the record of the factory `name` in the seeded store, as the store holds it: what a page keeps to put back. Throws where
 * there is none.
 * @param name The factory's name.
 */
export function storedFactory(name: string) {
  const text = inApi("return t.factoryText(root, input) ?? '';", name);
  if (!text) throw new Error(`the seeded store holds no factory ${name}: seed it first`);
  return text;
}

/**
 * The record of the factory `name` in the seeded store written as `text`, over the one there or none: what a page plants or changes.
 * @param name The factory's name.
 * @param text The record's text.
 */
export function storeFactory(name: string, text: string) {
  inApi('t.plantFactory(root, input.name, input.text);', { name, text });
}

/**
 * A folder outside the seeded store with a file in it, mounted read-only on the factory `factory`, for a scan to find.
 * @param factory The factory's name.
 * @param name The folder's name.
 * @returns Puts the factory back, and takes away the folder and what a scan wrote in the store.
 */
export function mountedBeside(factory: string, name: string) {
  const beside = apiEnv.WF_FOLDER_ROOTS;
  if (store === undefined || !beside) throw new Error('no store is served, so nothing is beside it: serve one first');
  const scanned = path.join(store, 'storage-scan.json');
  const folder = path.join(beside, name);
  const before = storedFactory(factory);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'held'), 'x'.repeat(64 * 1024));
  const { volumes, ...rest } = JSON.parse(before) as { volumes: object[] };
  storeFactory(factory, JSON.stringify({ ...rest, volumes: [...volumes, { path: folder, readOnly: true }] }, null, 2));
  return () => {
    storeFactory(factory, before);
    fs.rmSync(folder, { recursive: true, force: true });
    fs.rmSync(scanned, { force: true });
  };
}

/**
 * The MCP servers recorded for the factory `name` in the seeded store, by server name: none where none is recorded.
 * @param name The factory's name.
 */
export function storedServers(name: string) {
  return JSON.parse(inApi('return JSON.stringify(t.readFactoryServers(root, input) ?? {});', name)) as Record<
    string,
    { url?: string; headers?: Record<string, string> }
  >;
}

/**
 * The MCP servers of the factory `name` in the seeded store written as `servers`: what a page plants for a card to read.
 * @param name The factory's name.
 * @param servers The servers, by server name.
 */
export function storeServers(name: string, servers: object) {
  inApi('t.writeFactoryServers(root, input.name, input.servers);', { name, servers });
}

/**
 * What the controller observed of the factory `name` in the seeded store, written as `status`: what a page plants for a card to read.
 * @param name The factory's name.
 * @param status The status, as `statusOf` of the page's applied state gives it.
 */
export function storeStatus(name: string, status: object) {
  inApi('t.writeStatus(root, input.name, input.status);', { name, status });
}

/**
 * The factory `name` taken out of the seeded store, its level, servers and status with it, there or not: what a page does to take back
 * a factory it made.
 * @param name The factory's name.
 */
export function dropStoredFactory(name: string) {
  inApi('t.dropFactory(root, input);', name);
}

/**
 * The proposals of the factory `factory` taken out of the seeded store, there or not: what a page does to take back the proposals it filed.
 * @param factory The factory's name.
 */
export function dropStoredProposals(factory: string) {
  inApi('t.dropProposals(root, input);', factory);
}

/** One pass of the factory controller over the seeded store: each templated factory has its base rendered and its status written. */
export function storeReconciled() {
  inApi("await t.reconciledOnceAt(root); return '';");
}

/**
 * The factory `name` planted in the store at `root` as `text`, as `storeFactory` plants it: what the seed writes before the api serves it.
 * @param root The store's root folder.
 * @param name The factory's name.
 * @param text The record's text.
 */
export function storeFactoryAt(root: string, name: string, text: string) {
  inApi('t.plantFactory(input.root, input.name, input.text);', { root, name, text });
}

/**
 * The card `name` planted in the store at `root` as `text`, as `storeCard` plants it: what the seed writes before the api serves it.
 * @param root The store's root folder.
 * @param name The card's name.
 * @param text The card's text.
 * @param filedAt When it was filed, an ISO time.
 */
export function storeCardAt(root: string, name: string, text: string, filedAt: string) {
  inApi('t.plantCard(input.root, input.name, input.text, input.filedAt);', { root, name, text, filedAt });
}

/**
 * The tick's last try to start the card `name`, planted in the store at `root`.
 * @param root The store's root folder.
 * @param name The card's name.
 * @param tried What the try says.
 */
export function storeCardTryAt(root: string, name: string, tried: object) {
  inApi("t.plantRow(input.root, 'card_tries', input.name, JSON.stringify(input.tried));", { root, name, tried });
}

/** The open flags of the seeded store's runs built, as the daemon's first read builds them: the store is printed as reads leave it. */
export function storeMarked() {
  inApi('t.runsMarked(root);');
}

/** The names of the standing tokens the seeded store keeps: what a page reads the tokens it added by, to take them back. */
export function storedStandingTokenNames() {
  return JSON.parse(inApi('return JSON.stringify(t.standingTokenNames(root));')) as string[];
}

/**
 * The standing token `name` taken out of the seeded store, there or not.
 * @param name The token's name.
 */
export function dropStoredStandingToken(name: string) {
  inApi('t.dropStandingToken(root, input);', name);
}

/** Every call no role granted taken out of the seeded store. */
export function dropStoredUngranted() {
  inApi('t.dropUngranted(root);');
}

/**
 * The session token `token` taken out of the seeded store, there or not.
 * @param token The token, as it is presented.
 */
export function dropStoredSessionToken(token: string) {
  inApi('t.dropSessionToken(root, input);', token);
}

/**
 * A standing token planted in the store `root`, as its row.
 * @param root The store's root folder.
 * @param token The token, as it is presented.
 * @param record Its name, user, who minted it and its times.
 */
export function storeStandingTokenAt(root: string, token: string, record: object) {
  inApi('t.plantStandingToken(input.root, input.token, input.record);', { root, token, record });
}

/**
 * A session token planted in the store `root`, as its row.
 * @param root The store's root folder.
 * @param token The token, as it is presented.
 * @param record What it vouches for.
 */
export function storeSessionTokenAt(root: string, token: string, record: object) {
  inApi('t.plantSessionToken(input.root, input.token, input.record);', { root, token, record });
}

/** A marker a person keeps beside a run (`plantMarker`, the orchestrator's testing entry). */
export type StoredMarker = 'cancelled' | 'pruned' | 'hold' | 'unheld' | 'assignee' | 'unassigned' | 'labels' | 'refresh';

/**
 * The text of the run `id`'s marker in the seeded store, or null where it has none.
 * @param id The run's id.
 * @param marker Which marker.
 */
export function storedMarker(id: string, marker: StoredMarker) {
  return JSON.parse(inApi('return JSON.stringify(t.markerText(root, input.id, input.marker) ?? null);', { id, marker })) as string | null;
}

/**
 * `text` planted as the run `id`'s marker in the seeded store, over what is there: a marker a page writes as no verb would, and takes back.
 * @param id The run's id.
 * @param marker Which marker.
 * @param text What it holds.
 */
export function plantStoredMarker(id: string, marker: StoredMarker, text: string) {
  inApi('t.plantMarker(root, input.id, input.marker, input.text);', { id, marker, text });
}

/**
 * The run `id`'s marker taken out of the seeded store, there or not.
 * @param id The run's id.
 * @param marker Which marker.
 */
export function dropStoredMarker(id: string, marker: StoredMarker) {
  inApi('t.dropMarker(root, input.id, input.marker);', { id, marker });
}

/**
 * The record at `key` taken out of the seeded store, there or not.
 * @param key The record's key.
 */
export function dropStoredKey(key: string) {
  inApi('t.dropRecord(root, input);', key);
}

/**
 * The text of the card `name` in the seeded store, as the Card door reads it, or null
 * where it holds none: what a page reads a card filed or written back by, now that a card is a record and no file.
 * @param name The card's name.
 */
export function storedCard(name: string) {
  return JSON.parse(inApi('return JSON.stringify(t.cardText(root, input));', name)) as string | null;
}

/**
 * The run `id` of the seeded store given the teardown duties `names`, each asked now and held by no program, as a sweep asks them of an
 * ended run whose program was removed since: what a person may skip with no clock to wait for.
 * @param id The run's id, whose record is there.
 * @param names The duties' conditions.
 */
export function storeDutiesAsked(id: string, names: readonly string[]) {
  inApi(
    "t.plantDuties(root, input.id, input.names.map((name) => ({ name, phase: 'teardown', program: 'removed-since' }))); await t.runDoorAt(root, (door) => door.duties.ask(t.RunId.read(input.id), 'teardown', new Map()));",
    { id, names },
  );
}

/**
 * Where each duty of the run `id` of the seeded store stands, its mark by its name.
 * @param id The run's id.
 */
export function storedDuties(id: string) {
  return JSON.parse(
    inApi(
      'const duties = await t.runDoorAt(root, (door) => door.duties.of(t.RunId.read(input))); return JSON.stringify(Object.fromEntries(duties.map((duty) => [duty.name, duty.mark])));',
      id,
    ),
  ) as Record<string, string>;
}

/** The names of the cards the seeded store holds, sorted, as the Card door lists them. */
export function storedCardNames() {
  return JSON.parse(inApi('return JSON.stringify(t.cardNames(root));')) as string[];
}

/**
 * The card `name` in the seeded store written as `text`, over the one there or none: what a page plants or changes by hand.
 * @param name The card's name.
 * @param text The card's text.
 * @param filedAt When it was filed, an ISO time: now where none is given.
 */
export function storeCard(name: string, text: string, filedAt?: string) {
  inApi('t.plantCard(root, input.name, input.text, input.filedAt);', { name, text, filedAt });
}

/**
 * The card `name` taken out of the seeded store, there or not: a card dropped as the CLI's delete of a card drops it.
 * @param name The card's name.
 */
export function dropStoredCard(name: string) {
  inApi('t.dropCard(root, input);', name);
}

/**
 * The definitions of the seeded store numbered once, as the daemon's sweep numbers them (`--no-tick` runs none): a page that reads a
 * workflow, edits its folder by hand and expects the api to find it moved reads it after this, since a definition not yet numbered is
 * served at a revision no hand edit moves.
 */
export function numberedDefinitions() {
  inApi('await t.definitionsIndexed(root);');
}

/**
 * Where the store's result branches stand, read now and written to the store as the tick's pass writes it, in a process of the
 * api's package on the api's environment: the api ticks nothing in the e2e (`--no-tick`), and the board's list reads where a run's result
 * stands off those rows alone. Throws, with what the process printed, where the pass failed.
 */
export function standingPass() {
  passOver(PASS, 'did not read where its branches stand');
}

/**
 * Each run's observed status judged now and written to the store, as the run controller writes it, in a process of the api's package
 * on the api's environment: the store the e2e serves holds each run's status before its api answers a list (`serveStore`). Throws, with
 * what the process printed, where the pass failed.
 */
export function statusPass() {
  passOver(STATUS_PASS, "did not record the runs' status");
}

/**
 * Each run's stats rows written now, from its journals, in a process of the api's package on the api's environment: the api ticks
 * nothing in the e2e, and the stats read only the rows a pass writes, so a page that seeds a finished run and reads the stats runs this
 * after `statusPass`. Throws, with what the process printed, where the pass failed.
 */
export function statsPass() {
  passOver(STATS_PASS, "did not record the runs' stats");
}

/** One pass over the run `id` alone, as the tick takes it over every run (`advanceRun`). */
const advanceOf = (id: string) =>
  `import { advanceRun, engine, RunDoor, runWith, builtin, storeConfigLayer } from 'agent-orchestrator'; import { Effect } from 'effect'; await runWith(engine(process.env), builtin(Effect.provide(Effect.flatMap(Effect.flatMap(RunDoor, (door) => door.runs.read(${JSON.stringify(id)})), (run) => advanceRun(run)), storeConfigLayer(process.env))));`;

/**
 * The run `id` of the seeded store passed over once, as the tick would, and no other run: the asks waiting on it are taken and what is
 * ready is filed. For a run a page wrote that starts no session, since what is ready is run. Throws, with what the process printed, where
 * the pass failed.
 * @param id The run's id.
 */
export function runPass(id: string) {
  passOver(advanceOf(id), `did not pass over the run ${id}`);
}

/**
 * `script` run in a process of the api's package on the api's environment.
 * @param script The module's text.
 * @param what What the pass was for, said where it fails.
 */
function passOver(script: string, what: string) {
  try {
    execFileSync(process.execPath, ['--input-type=module', '--eval', script], { cwd: API, env: apiEnv, stdio: 'pipe' });
  } catch (err) {
    const { stdout, stderr } = err as { stdout?: Buffer; stderr?: Buffer };
    throw new Error(`a pass over the e2e's store ${what}:\n${String(stdout ?? '')}${String(stderr ?? '')}`, { cause: err });
  }
}

/** The ids of the runs whose records the seeded store holds: what a page reads before it starts one, to take back what it started. */
export function storedRuns() {
  return JSON.parse(inApi('return JSON.stringify(t.runIds(root));')) as string[];
}

/**
 * What the seeded store holds of its runs, sorted: `record <id>` for each run whose record it holds, and the name of each file under
 * `runs/`: what a page compares before and after a refusal that writes nothing.
 */
export function runsHeld() {
  const runsDir = path.join(store!, 'runs');
  return [...storedRuns().map((id) => `record ${id}`), ...(fs.existsSync(runsDir) ? fs.readdirSync(runsDir) : [])].sort();
}

/**
 * The asks of the run `id` in the seeded store, each ask's text by its name: a waiting one by its name (`approve-plan-1`), a spent one as
 * `done/<name>`. Empty where the run has none.
 * @param id The run's id.
 */
export function storedAsks(id: string) {
  return JSON.parse(
    inApi(
      "return JSON.stringify(Object.fromEntries(t.askNames(root, input).map((name) => [name, t.askText(root, input, name) ?? ''])));",
      id,
    ),
  ) as Record<string, string>;
}

/**
 * The ask `name` of the run `id` written in the seeded store as `text`, over the one there or none: what a page plants as a person's ask.
 * @param id The run's id.
 * @param name The ask's name (`approve-plan-1`), a spent one as `done/<name>`.
 * @param text What it holds.
 */
export function storeAsk(id: string, name: string, text: string) {
  inApi('t.plantAsk(root, input.id, input.name, input.text);', { id, name, text });
}

/**
 * Every ask of the run `id` taken out of the seeded store, waiting and spent, there or not: what a page that asked takes back.
 * @param id The run's id.
 */
export function dropStoredAsks(id: string) {
  inApi('for (const name of t.askNames(root, input)) t.dropAsk(root, input, name);', id);
}

/**
 * The state the run `id` is listed in, as the last pass of the run controller recorded it (`statusPass`): its status record's, an
 * unjudged run's own, `waiting` for a status that says none, and null where no pass has recorded the run, which no list then names.
 * @param id The run's id.
 */
export function listedState(id: string) {
  const text = inApi("return t.runStatusText(root, input) ?? '';", id);
  if (!text) return null;
  const doc = JSON.parse(text) as { status?: { state?: string }; unjudged?: { state?: string } };
  return doc.unjudged?.state ?? doc.status?.state ?? 'waiting';
}

/**
 * Every run's record and every ask of the seeded store, each text by `run <id>` and `ask <id> <name>`: what a page that lets the api
 * write to many runs keeps, to put back (`restoreRunKeys`).
 */
export function storedRunKeys() {
  return JSON.parse(
    inApi(
      "const out = {}; for (const id of t.runIds(root)) { out['run ' + id] = t.runText(root, id) ?? ''; for (const name of t.askNames(root, id)) out['ask ' + id + ' ' + name] = t.askText(root, id, name) ?? ''; } return JSON.stringify(out);",
    ),
  ) as Record<string, string>;
}

/**
 * The seeded store's runs' records and asks put back as `before` held them: each run and ask written since taken out, and each one
 * changed or taken out written again.
 * @param before What `storedRunKeys` read before the page wrote.
 */
export function restoreRunKeys(before: Record<string, string>) {
  inApi(
    "for (const id of t.runIds(root)) { for (const name of t.askNames(root, id)) if (!(('ask ' + id + ' ' + name) in input)) t.dropAsk(root, id, name); if (!(('run ' + id) in input)) t.dropRun(root, id); } for (const [key, text] of Object.entries(input)) { const [kind, id, name] = key.split(' '); if (kind === 'run') { if (t.runText(root, id) !== text) t.plantRun(root, id, text); } else if (t.askText(root, id, name) !== text) t.plantAsk(root, id, name, text); }",
    before,
  );
}

/**
 * The run `id` taken out of the seeded store, its record, every ask of it, every marker beside it and the rows of the files its steps
 * left, there or not: what a page that wrote a run takes back.
 * @param id The run's id.
 */
export function dropStoredRun(id: string) {
  const named = frozenNamedBy([id]);
  inApi(
    'for (const name of t.askNames(root, input)) t.dropAsk(root, input, name); for (const marker of t.markerKeys(root, input)) t.dropMarker(root, input, marker); t.dropRun(root, input); t.dropProducts(root, input);',
    id,
  );
  takeBackFrozen(named);
}

/**
 * The runs a page started since it read `before` (`storedRuns`) taken back by hand: each one's record, its asks, its markers, the claim
 * of the card it was started from where that claim names it, and each of its files under `runs/` (its folder): what `nemia
 * delete runs` removes
 * of a run.
 * @param before The ids of the runs the store held before the page started any.
 */
export function takeBackRuns(before: readonly string[]) {
  const made = storedRuns().filter((id) => !before.includes(id));
  if (!made.length) return;
  const named = frozenNamedBy(made);
  inApi(
    "const ids = new Set(input); for (const card of t.claimedCards(root)) { try { if (ids.has(JSON.parse(t.claimText(root, card) ?? '{}').run ?? '')) t.dropClaim(root, card); } catch {} } for (const id of ids) { for (const name of t.askNames(root, id)) t.dropAsk(root, id, name); t.dropRun(root, id); for (const marker of t.markerKeys(root, id)) t.dropMarker(root, id, marker); }",
    made,
  );
  const runsDir = path.join(store!, 'runs');
  for (const file of fs.existsSync(runsDir) ? fs.readdirSync(runsDir) : [])
    if (made.some((id) => file === id || file.startsWith(`${id}.`))) fs.rmSync(path.join(runsDir, file), { recursive: true, force: true });
  takeBackFrozen(named);
}

/**
 * The digests of the frozen content the records of the runs `ids` name (their steps, workflow files, carried files, dependencies and
 * agents): read before the runs go, so that only what they froze is taken back.
 * @param ids The runs' ids.
 */
function frozenNamedBy(ids: readonly string[]) {
  return JSON.parse(
    inApi(
      "const hexes = new Set(); for (const id of input) { let run = {}; try { run = JSON.parse(t.runText(root, id) ?? '{}'); } catch {} for (const hex of [run.stepsFiles, run.workflowFiles, run.carriedFiles, run.dependencyFiles, run.frozenHome, ...Object.values(run.agentFiles ?? {})]) if (typeof hex === 'string') hexes.add(hex); } return JSON.stringify([...hexes]);",
      ids,
    ),
  ) as string[];
}

/**
 * The frozen content `named` that no run names now taken back by hand: each record under `/registry/frozen/` the keyspace lets go of
 * (it refuses one a run still names), and its folder under `frozen/`. What a run a page started froze, which the daemon's sweep removes
 * only once a day has passed since it was last kept: the e2e drops it at once. Content a page left no run naming, but which the seed
 * froze, is not touched: a page that changed a seeded run puts its record back.
 * @param named The digests the dropped runs named (`frozenNamedBy`).
 */
function takeBackFrozen(named: readonly string[]) {
  const kept = JSON.parse(
    inApi(
      "for (const hex of input) t.dropRecord(root, '/registry/frozen/' + hex); return JSON.stringify(t.keysUnder(root, '/registry/frozen/').map((key) => key.slice('/registry/frozen/'.length)));",
      named,
    ),
  ) as string[];
  for (const hex of named) if (!kept.includes(hex)) removeWhole(path.join(store!, 'frozen', hex));
}

/** The frozen content a store holds: each digest of a record under `/registry/frozen/` and of a folder under `frozen/`. */
export function frozenHeld() {
  const frozenDir = path.join(store!, 'frozen');
  const keys = JSON.parse(
    inApi("return JSON.stringify(t.keysUnder(root, '/registry/frozen/').map((key) => key.slice('/registry/frozen/'.length)));"),
  ) as string[];
  return new Set([...keys, ...(fs.existsSync(frozenDir) ? fs.readdirSync(frozenDir) : [])]);
}

/**
 * The frozen content a page added since `before` (`frozenHeld`) that no run names now taken back: a run a page started froze its steps,
 * its agents and its files, which the daemon's sweep removes only once a day has passed since they were last kept. What the seed froze
 * stays, whichever run a page changed and put back.
 * @param before What `frozenHeld` read before the page.
 */
export function takeBackFrozenSince(before: ReadonlySet<string>) {
  const added = [...frozenHeld()].filter((hex) => !before.has(hex));
  if (added.length) takeBackFrozen(added);
}

/** The store's folders a link's claim and a pairing write: each file added is taken back, and a folder that was not there removed. */
const WRITTEN = ['pairings', 'links'] as const;

/** The name the standing tokens a link's claim and a pairing mint are held under in `heldIn`, each added one taken back by its name. */
const MINTED = 'standing tokens';

/** What each of WRITTEN holds now, by folder. */
export const heldIn = () =>
  new Map([
    ...WRITTEN.map((dir) => [dir, new Set(fs.existsSync(path.join(store!, dir)) ? fs.readdirSync(path.join(store!, dir)) : [])] as const),
    [MINTED, new Set(storedStandingTokenNames())] as const,
  ]) satisfies Map<string, Set<string>>;

/** Each file added under WRITTEN since `before` removed, and each folder that did not exist then. */
export function takeBack(before: Map<string, Set<string>>) {
  for (const name of storedStandingTokenNames()) if (!before.get(MINTED)?.has(name)) dropStoredStandingToken(name);
  for (const [dir, files] of before) {
    if (dir === MINTED) continue;
    const full = path.join(store!, dir);
    if (!fs.existsSync(full)) continue;
    for (const file of fs.readdirSync(full)) if (!files.has(file)) fs.rmSync(path.join(full, file), { recursive: true, force: true });
    if (files.size === 0) fs.rmSync(full, { recursive: true, force: true });
  }
}
