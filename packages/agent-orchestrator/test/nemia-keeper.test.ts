/**
 * Nemia kept, let go and talked to, told as a person's stories on the stage (`story.ts`): a RoleBinding naming her written while her folder
 * is not trusted and the keeper trusting it and filing her in one beat, and a harness's file that does not read leaving her unfiled, in
 * words
 * naming the fix; the keeper's shipped five-second rest, on a steered clock; her task filed long-lived in her folder in auto, by her
 * shipped definition and the person's custom words, with the daemon's own bin first on her path, her fence derived from the table, her
 * admission and a deny on the store but her folder, subscribed once with her scope and owed nothing on the next beat; a stop from outside
 * marked and filed again only once the person speaks, continuing her last session, and her last binding removed ending her operating
 * while the
 * conversation goes on. A binding in any one factory keeps her operating. Kept, she is told the person's
 * changed custom words once, and their chat words once she is live. In conversation, a message on a fresh store files her with no
 * binding, she
 * is put to rest once the conversation has been quiet fifteen minutes, never while operating, and the next message files a task that
 * continues her session. A prompt of hers answered Always allow is kept, and holds for her next session. And her task's mounts, from a
 * factory whose volume has its switches set, taken by the runtime's own check of a filed task's arguments (`argsRefusalOf`).
 *
 * Over the engine's stand-in, its `view` laid over to say each task's spend, and a scratch store of its own, at `ROOT`, given as `ENV`,
 * and a config folder of its own for the harness. Each story mocks `Date` at a moment written as a literal, so her task's id,
 * named for the moment she is filed and the quiet before her rest are the story's own. What the keeper owes on a beat is
 * the laws of `contracts/nemia-keep.contract.ts`.
 */
import { beforeAll, describe, test, vi } from 'vitest';
import { heldDate, teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Fiber, PubSub } from 'effect';
import { StoreWrites } from '../src/pace/pace.store.ts';
import { argsRefusalOf, type TaskView } from 'agent-runtime';
import { CONFIG_FOLDERS, PERMISSION_ALWAYS } from 'agent-runtime/vocabulary';
import { until } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { refusedFor } from './assessed.ts';
import { keepBeat, keepOnce, nemiaSpec } from '../src/nemia/keep.verb.ts';
import { nemiaController } from '../src/controller/nemia.verb.ts';
import { STATUS } from '../src/nemia/status.verb.ts';
import { typed } from './typed.ts';
import { steeredClock } from './steered.ts';
import { MEMORY } from '../src/nemia/memory.verb.ts';
import { appendAnswer, appendOutbox, chatDir, readAnswersDone, stopsFile } from '../src/chat/chat.store.ts';
import { framedFor } from '../src/chat/chat.ts';
import {
  allowsFile,
  herTasks,
  memoryDir,
  nemiaChatPlace,
  nemiaDir,
  ownBin,
  promptFile,
  readAllows,
  readNemia,
  readSession,
  sessionFile,
  builtinDefinition,
  toldFile,
  unkeptFile,
  untrustedFile,
  writeAllows,
  writeSession,
} from '../src/nemia/nemia.store.ts';
import { listSubscriptions } from '../src/subscription/subscription.store.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { customInstructionsFile } from '../src/agents/read.store.ts';
import { AgentDoor } from '../src/agents/agent-door.store.ts';
import { agentDoorMemory } from '../src/agents/agent-memory.store.ts';
import { AgentName } from '../src/agents/agents.model.ts';
import { addFactoryAt, bindNemia, factoryNamesAt, readFactoriesAt, rewriteFactoryAt, unbindNemia } from '../testing.ts';
import { DEFAULT_HARNESS } from '../src/harness/harness.ts';
import { nemiaFence } from '../src/admission/index.ts';
import { TABLE } from '../src/command/commands.verb.ts';
import { CLI_VERBS } from '../src/command/command.ts';
import { engineOf, over, runWith } from '../src/runtime-client.ts';
import { SESSION_SECRET, SESSION_TOKEN } from '../src/filed/filed.ts';
import { readToken, sessionSecrets } from '../src/token/token.store.ts';
import type { Env } from '../src/config/config.store.ts';
import { readFeed } from './feed-sync.ts';

const ROOT = scratch('wf-nemia-keeper-');
const CONFIG = scratch('wf-nemia-keeper-config-');
process.env.CLAUDE_CONFIG_DIR = CONFIG;
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** The board's engine, its `view` saying when a task was filed, whether a stop was asked of it and what it spent, as a fold does. */
const viewed = () => {
  const b = stage.board();
  return {
    ...b.e,
    view: (id: string) =>
      Effect.sync(() => {
        const t = b.tasks.get(id);
        const settled = t && ['succeeded', 'failed', 'stopped'].includes(t.phase) ? t.phase : null;
        const attempts = [{ n: 1, endedAt: '2026-10-05T16:30:00.000Z', reason: null, usage: { costUsd: 0.42 } }];
        const state = t
          ? { filedAt: '2026-10-05T16:00:00.000Z', settled, stopRequested: b.stopped.includes(id), attempts, said: t.said }
          : { settled: null, attempts: [] };
        return { id, phase: t?.phase ?? 'pending', sessionId: t ? '0123456789abcdef' : null, state } as unknown as TaskView;
      }),
  };
};

/** One beat of the keeper, and what it did. */
const beat = () => stage.runWith(viewed(), keepOnce());
/** `nemia status`, as its handler answers it. */
const status = () => stage.runWith(viewed(), STATUS.handler({}));
/** Nemia turned on in the factory `factory`: a RoleBinding naming her there, `edit` unless `role` says `admin`. */
const turnOn = (factory = 'pipao', role = 'edit') => bindNemia(ROOT, factory, role);
/** Nemia turned off everywhere: every binding that names her removed. */
const turnOff = () => unbindNemia(ROOT);

/** Her folder trusted or not, as the harness keeps it in its config file. */
const trust = (trusted: boolean) =>
  fs.writeFileSync(
    path.join(CONFIG, `.${DEFAULT_HARNESS}.json`),
    JSON.stringify({ projects: { [nemiaDir(ROOT)]: { hasTrustDialogAccepted: trusted } } }),
  );

/** The factory `pipao` in the store and her folder trusted: a story of a binding starts from it. */
const withPipao = () => {
  trust(true);
  if (!factoryNamesAt(ROOT).includes('pipao'))
    addFactoryAt(ROOT, { name: 'pipao', volumes: [fs.mkdtempSync(path.join(ROOT, 'repo-'))].map((r) => `${r}:rw`) });
};

/** The person's custom words for her written, their folder made where none was. */
const writeCustom = (words: string) => {
  fs.mkdirSync(path.dirname(customInstructionsFile(ROOT, 'nemia')), { recursive: true });
  fs.writeFileSync(customInstructionsFile(ROOT, 'nemia'), words);
};

/** The class, first cause's reason and field that `f` refuses with, at exit 2. */
const refusal = async (f: () => Promise<unknown>) => {
  try {
    await f();
  } catch (err) {
    assert.equal((err as { exitCode?: number }).exitCode, 2, String(err));
    const { _tag, details } = err as { _tag?: string; details?: { causes?: { reason: string; field?: string }[] } };
    return { tag: _tag, reason: details?.causes?.[0]?.reason, field: details?.causes?.[0]?.field };
  }
  assert.fail('no refusal');
};

/** The mounts her task gives her own folder in the store `home`: read-only, but for her memory. */
const HER_MOUNTS = (home: string) => [
  { path: nemiaDir(home), readOnly: true, backendOnly: true },
  { path: memoryDir(home), readOnly: false, backendOnly: true },
];

/** Her current task, the last of the keeper's record; empty where she has none. */
const herTask = () => herTasks(ROOT).at(-1) ?? '';

/**
 * Her let go in the story told in `t`: every binding that names her removed, her open task stopped from outside, and the keeper's beats
 * run until it
 * owes nothing — her subscription dropped and her end marked — then a moment passed, so a word of the person's comes after the mark.
 */
const letGo = async () => {
  turnOff();
  const b = stage.board();
  const task = b.tasks.get(herTask());
  if (task !== undefined && !['succeeded', 'failed', 'stopped'].includes(task.phase)) b.settle(herTask(), 'stopped');
  for (let i = 0; i < 4 && (await beat()).length > 0; i++);
  assert.deepEqual(await beat(), [], 'let go: nothing owed');
  vi.advanceTimersByTime(1);
};

/**
 * Her task kept anew in the story told in `t`: any she has let go, then a binding that names her in `pipao`, a moment later, a fresh task
 * filed, subscribed and at work. Its id.
 */
const keptAnew = async () => {
  withPipao();
  await letGo();
  vi.advanceTimersByTime(2);
  turnOn();
  assert.deepEqual(await beat(), ['file']);
  const task = herTask();
  assert.deepEqual(await beat(), ['subscribe']);
  assert.deepEqual(await beat(), []);
  stage.board().settle(task, 'starting');
  return task;
};

describe("Nemia kept and let go: trusted late, filed long-lived in auto with the daemon's bin first, subscribed once, stopped from outside, let go at manual", () => {
  heldDate(Date.parse('2026-10-05T16:00:00.000Z'));
  const s = story(test);
  let first = '';
  s.test('no binding names her: nothing owed, trusted or not, and the keeper writes no binding', async () => {
    for (const trusted of [false, true]) {
      trust(trusted);
      assert.deepEqual(await beat(), [], 'no binding owes nothing, trusted or not');
      assert.deepEqual((await status()).bindings, [], 'never automatic: the keeper writes no binding');
    }
  });
  s.test('a binding while her folder is not trusted: the keeper trusts it and files her in the same beat, no person asked', async () => {
    const config = path.join(CONFIG, `.${DEFAULT_HARNESS}.json`);
    fs.rmSync(config);
    fs.rmSync(nemiaDir(ROOT), { recursive: true, force: true });
    turnOn();
    const set = await status();
    assert.equal(set.task, null, 'no task named by the binding: the keeper names her tasks');
    assert.deepEqual(
      set.bindings.map((one) => [one.factory, one.role]),
      [['pipao', 'edit']],
    );
    assert.equal(set.untrusted, null, 'nothing refused, nothing for a person to do');
    assert.ok(!('trust' in set), 'no command is answered');
    const b = stage.board();
    const filings = b.filings.length;
    assert.deepEqual(await beat(), ['trust', 'file'], 'her folder trusted, then her session filed, in one beat');
    assert.deepEqual(b.filings.slice(filings), [herTask()]);
    assert.deepEqual(readSession(ROOT)?.tasks, [herTask()], "the keeper's record names her task");
    assert.equal(fs.statSync(nemiaDir(ROOT)).isDirectory(), true, 'her folder made');
    assert.equal(
      (JSON.parse(fs.readFileSync(config, 'utf8')) as { projects: Record<string, { hasTrustDialogAccepted?: boolean }> }).projects[
        nemiaDir(ROOT)
      ]?.hasTrustDialogAccepted,
      true,
      "the trust written in the harness's own file",
    );
    assert.equal((await status()).untrusted, null);
    await letGo();
  });
  s.test(
    "REFUSED: a harness's file that does not read leaves her untrusted and unfiled, in words naming the fix and no command; mended, the next beat trusts and files her",
    async () => {
      const config = path.join(CONFIG, `.${DEFAULT_HARNESS}.json`);
      fs.writeFileSync(config, '{ not json');
      vi.advanceTimersByTime(1);
      turnOn();
      const b = stage.board();
      const filings = b.filings.length;
      assert.deepEqual(await beat(), [], 'the trust refused: nothing done, nothing filed');
      assert.deepEqual(await beat(), [], 'asked again each beat, and refused again');
      assert.equal(b.filings.length, filings, 'nothing filed where her harness would refuse its start');
      assert.equal(fs.readFileSync(config, 'utf8'), '{ not json', "the harness's file left as it was");
      const words = (await status()).untrusted;
      assert.ok(words !== null && words.includes(config), `the refusal names the file to mend: ${String(words)}`);
      assert.match(words, /not JSON/, "and the runtime's reason");
      assert.doesNotMatch(words, /&&|\bcd |mkdir|accept its prompt/, 'no command to run the harness by hand');
      fs.rmSync(config);
      assert.deepEqual(await beat(), ['trust', 'file'], 'mended: trusted and filed at the next beat, with no second binding written');
      assert.deepEqual(b.filings.slice(filings), [herTask()]);
      assert.equal((await status()).untrusted, null, 'trusted: nothing said');
      trust(false);
      assert.equal((await status()).untrusted, null, 'a trust taken back by hand, with nothing refused, is no refusal');
      trust(true);
      await letGo();
    },
  );
  s.test('a binding written wakes the keeper at its first pace: her task is filed before five seconds', async (sub) => {
    const b = stage.board();
    const clock = steeredClock();
    const hub = Effect.runSync(PubSub.sliding<string>(16));
    const keeper = Effect.runFork(
      over(viewed())(nemiaController()).pipe(
        Effect.provide(clock.layer),
        Effect.provideService(StoreRoot, ROOT),
        Effect.provideService(StoreWrites, hub),
      ),
    );
    const stopped = () => Effect.runPromise(Fiber.interrupt(keeper));
    try {
      await until(sub, () => clock.asked.length === 1, 'the first beat done', { bell: clock.bell });
      vi.advanceTimersByTime(1);
      const filings = b.filings.length;
      turnOn();
      Effect.runSync(PubSub.publish(hub, '/registry/role_bindings/pipao/nemia'));
      await until(sub, () => clock.asked.includes(1_000), 'the floor asked', { bell: clock.bell });
      await clock.adjust(1_000);
      await until(sub, () => b.filings.length > filings, 'her task filed at one second', { bell: clock.bell });
      assert.deepEqual(b.filings.slice(filings), [herTask()]);
    } finally {
      await stopped();
    }
    await letGo();
  });
  s.test(
    'REFUSED at shipped defaults: a binding written after a beat files her task not before five seconds, and at the next beat',
    async (sub) => {
      const b = stage.board();
      const clock = stage.clock();
      const keeper = Effect.runFork(
        over(viewed())(nemiaController()).pipe(Effect.provide(clock.layer), Effect.provideService(StoreRoot, ROOT)),
      );
      const stopped = () => Effect.runPromise(Fiber.interrupt(keeper));
      try {
        await until(sub, () => clock.asked.length === 1, 'the first beat done', { bell: clock.bell });
        assert.deepEqual(clock.asked, [5_000], 'the keeper rests the shipped five seconds');
        vi.advanceTimersByTime(1);
        const filings = b.filings.length;
        turnOn();
        await clock.adjust(4_999);
        assert.deepEqual([clock.woken, b.filings.length], [[], filings], 'a millisecond early, no beat');
        await clock.adjust(1);
        await until(sub, () => clock.asked.length === 2, 'the second beat done', { bell: clock.bell });
        assert.deepEqual(b.filings.slice(filings), [herTask()], 'filed by the beat at five seconds');
      } finally {
        await stopped();
      }
      await letGo();
    },
  );
  s.test(
    "with a binding the keeper files her task long-lived in auto, the daemon's bin first on her path, every store write asked but her memory",
    async () => {
      const b = stage.board();
      writeCustom('Answer in French. Times in Montreal.\n');
      const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
      addFactoryAt(ROOT, { name: 'pipao', volumes: [repo].map((r) => `${r}:rw`) });
      const daemon = {
        pid: process.pid,
        by: 'api',
        url: 'http://127.0.0.1:8787',
        startedAt: '2026-10-05T15:00:00.000Z',
        cwd: ROOT,
        every: 2000,
      };
      fs.writeFileSync(path.join(ROOT, 'daemon.json'), JSON.stringify(daemon));
      vi.advanceTimersByTime(1);
      turnOn();
      assert.equal((await status()).state, 'due', 'not filed until the keeper beats');
      fs.mkdirSync(path.join(ROOT, 'brand-new'));
      const local = path.join(nemiaDir(ROOT), CONFIG_FOLDERS[0], 'settings.local.json');
      fs.mkdirSync(path.dirname(local), { recursive: true });
      fs.writeFileSync(local, JSON.stringify({ permissions: { allow: ['Bash(nemia factory add:*)'] } }));
      writeAllows(ROOT, ['Bash(nemia cancel:*)', 'Bash(nemia approve:*)']);
      const bin = ownBin();
      assert.ok(bin !== undefined, "the checkout's own nemia");
      const searched = process.env.PATH;
      process.env.PATH = ['/usr/local/bin', bin, '/usr/bin'].join(path.delimiter);
      try {
        assert.deepEqual(await beat(), ['file']);
      } finally {
        process.env.PATH = searched;
      }
      first = herTask();
      const spec = b.specs.at(-1) as unknown as { id: string; cwd: string; restartPolicy: string; config: Record<string, unknown> };
      assert.equal(spec.id, first);
      assert.equal(spec.cwd, nemiaDir(ROOT));
      assert.equal(spec.restartPolicy, 'Always');
      const shipped = readNemia();
      assert.equal(spec.config.permissionMode, 'auto');
      assert.equal('background' in spec.config, false, 'a long-lived session is its restart policy, on the Agent SDK');
      assert.equal(spec.config.mayAsk, true);
      assert.deepEqual(spec.config.disallowedTools, shipped.disallowedTools);
      assert.deepEqual(spec.config.mounts, [{ path: repo, readOnly: true }, ...HER_MOUNTS(ROOT)], "every factory's folders, read-only");
      assert.ok(Array.isArray(spec.config.enabledSkills) && spec.config.enabledSkills.includes('nemia:verbs'), 'her skills, a closed list');
      assert.equal('closeoutSchema' in spec || 'closeoutSchema' in spec.config, false, 'no closeout: she never ends');
      assert.ok((spec.config.allowedTools as string[]).includes(`Edit(/${memoryDir(ROOT)}/**)`), 'her memory hers to write');
      const allowed = spec.config.allowedTools as string[];
      assert.deepEqual(allowed.slice(-2), ['Bash(nemia cancel:*)', 'Bash(nemia approve:*)'], 'what the person allowed her at a prompt');
      assert.ok(allowed.includes('Bash(nemia daemon)'), 'the quota hers to read, a part of the daemon read');
      assert.ok(allowed.includes('Bash(nemia decide)'), 'the verbs the api serves beside the table are in her fence');
      const reads = ['get', 'explain', 'record', 'step', 'server'];
      for (const name of [
        ...reads,
        'factory commands',
        'factory permissions',
        'factory settings',
        'factory server sign-in',
        'workflows keys',
        'views catalog',
        'views preview',
      ])
        assert.ok(allowed.includes(`Bash(nemia ${name}:*)`), `nemia ${name} hers to read, by its verb`);
      const curls = allowed.filter((rule) => /^Bash\(curl\b/.test(rule));
      assert.deepEqual(curls, [], 'no call of hers reaches the api but through a verb');
      assert.equal(
        'env' in spec.config && SESSION_TOKEN in (spec.config.env as object),
        false,
        'her token is not in the environment her task journals',
      );
      assert.deepEqual(spec.config.secretEnv, { [SESSION_TOKEN]: SESSION_SECRET }, 'her session token, named as a secret');
      const token = sessionSecrets(ROOT)(SESSION_SECRET, spec.id) ?? '';
      assert.match(token, /^[A-Za-z0-9_-]{43}$/, 'her session token');
      assert.deepEqual(readToken(ROOT, token), {
        agent: 'nemia',
        holds: 'agent',
        asks: true,
        factory: null,
        run: null,
        workflow: null,
        step: null,
        attempt: 1,
        task: first,
      });
      const brief = (spec as unknown as { brief: string }).brief;
      assert.match(brief, /`nemia daemon --include quota`/);
      assert.ok(!brief.includes('curl') && !brief.includes('/api/'), 'her brief hands her no call of the api but a verb');
      assert.match((spec as unknown as { brief: string }).brief, /feed/, 'operating: told the feed is said to her');
      const own = spec.config[DEFAULT_HARNESS] as { remoteControl: boolean; appendSystemPromptFile: string; settings: string };
      assert.equal(own.remoteControl, true);
      const settings = JSON.parse(own.settings) as { permissions: { ask: string[]; deny: string[] }; env: Record<string, string> };
      assert.equal(settings.env.PATH, [bin, '/usr/local/bin', '/usr/bin'].join(path.delimiter), "the daemon's own bin first, and once");
      assert.equal(settings.env.NEMIA_DAEMON_START, 'off', 'a nemia she types starts no daemon beside the one that keeps her');
      const fence = nemiaFence([...TABLE, ...CLI_VERBS]);
      assert.deepEqual(
        settings.permissions.ask,
        fence.ask.filter((rule) => rule !== 'Bash(nemia cancel:*)'),
        'her asks, derived from the table, less the prompt the person allowed, and not one her folder’s local settings name',
      );
      const denies = settings.permissions.deny;
      assert.deepEqual(denies.slice(0, fence.deny.length), fence.deny, 'tick and up out of her reach');
      assert.ok(fence.deny.includes('Bash(nemia tick:*)') && fence.deny.includes('Bash(nemia up:*)'));
      assert.ok(denies.includes(`Edit(/${path.join(ROOT, 'brand-new')}/**)`), 'a folder the store gained is denied');
      assert.ok(denies.includes(`Edit(/${path.join(ROOT, 'daemon.json')})`), 'a file at the store top is denied');
      assert.ok(
        [promptFile(ROOT), toldFile(ROOT), untrustedFile(ROOT), unkeptFile(ROOT), sessionFile(ROOT)].every((file) =>
          denies.includes(`Edit(/${file})`),
        ),
        "her instruction and the keeper's records of the words she was told, of a trust refused and of her session are denied",
      );
      assert.deepEqual(
        [...settings.permissions.ask, ...denies].filter((rule) => rule.startsWith(`Edit(/${nemiaDir(ROOT)}`)),
        [
          `Edit(/${promptFile(ROOT)})`,
          `Edit(/${toldFile(ROOT)})`,
          `Edit(/${untrustedFile(ROOT)})`,
          `Edit(/${unkeptFile(ROOT)})`,
          `Edit(/${sessionFile(ROOT)})`,
          `Edit(/${allowsFile(ROOT)})`,
          `Edit(/${chatDir(nemiaDir(ROOT))}/**)`,
          `Edit(/${path.join(nemiaDir(ROOT), '.claude')}/**)`,
        ],
        "her memory is denied and asked by no rule, and the person's chat files, their allows and any settings are denied",
      );
      assert.ok(
        stopsFile(nemiaDir(ROOT)).startsWith(`${chatDir(nemiaDir(ROOT))}${path.sep}`),
        'the stop marker her chat draws is one of those files: the record of a turn the person ended is theirs, never hers to write',
      );
      for (const rule of fence.allow) assert.ok((spec.config.allowedTools as string[]).includes(rule), `${rule} allowed`);
      assert.deepEqual(
        spec.config.callAdmission,
        { command: [path.join(bin, 'nemia'), 'admit', '--auto', 'nemia'], tools: ['Bash'] },
        "her shell calls admitted by the daemon's own nemia",
      );
      assert.equal(own.appendSystemPromptFile, promptFile(ROOT));
      const prompt = fs.readFileSync(promptFile(ROOT), 'utf8');
      assert.ok(prompt.startsWith(shipped.body.trim().slice(0, 40)), 'her shipped instruction first');
      assert.ok(prompt.trimEnd().endsWith('Answer in French. Times in Montreal.'), "the person's words last");
    },
  );
  s.test(
    'her task is subscribed once it is open, with her scope, and owes nothing on the next beat; nemia status says her spend and reach',
    async () => {
      const b = stage.board();
      assert.deepEqual(await beat(), ['subscribe']);
      assert.deepEqual(
        listSubscriptions(ROOT).map((one) => [one.name, one.subscription.task]),
        [['nemia', first]],
      );
      assert.deepEqual(
        listSubscriptions(ROOT)[0].subscription.selectors,
        ['waits=person', 'reason=ToolDenied', 'reason=ConflictsPending'],
        "the lines that wait on a person, a step's denied calls and a factory's conflicts pending",
      );
      assert.deepEqual(listSubscriptions(ROOT)[0].subscription.scope, { agent: 'nemia' }, 'told of the factories a binding names her in');
      assert.deepEqual(await beat(), [], 'level-triggered: nothing filed again');
      assert.equal(b.filings.filter((id) => id === first).length, 1);
      const said = await status();
      assert.deepEqual(
        said.bindings.map((one) => [one.factory, one.role]),
        [['pipao', 'edit']],
      );
      assert.deepEqual(said.allows, ['Bash(nemia cancel:*)', 'Bash(nemia approve:*)'], 'what the person allowed her at a prompt, shown');
      assert.deepEqual(said.spend, { usd: 0.42, measured: 1, unmeasured: 0 });
      assert.equal(said.reach[0], `${DEFAULT_HARNESS} attach 01234567`);
      turnOn();
      assert.equal((await status()).task, first, 'a binding written again keeps her open task');
    },
  );
  s.test(
    'a task stopped from outside is marked and not filed again; a binding written then files one continuing her session; no binding left drops her subscription and keeps the conversation',
    async () => {
      const b = stage.board();
      b.settle(first, 'stopped');
      assert.deepEqual(await beat(), ['drop', 'markStopped']);
      assert.deepEqual(await beat(), [], 'not filed again until the person speaks');
      assert.equal((await status()).state, 'stopped');
      vi.advanceTimersByTime(2);
      turnOn();
      assert.deepEqual(await beat(), ['file'], 'a binding written after the stop is the person speaking');
      const fresh = herTask();
      assert.notEqual(fresh, first);
      assert.deepEqual(readSession(ROOT)?.tasks.slice(-2), [first, fresh], 'both her tasks, in order');
      assert.equal((b.specs.at(-1) as unknown as { resumeFrom?: string }).resumeFrom, '0123456789abcdef', 'her last session continued');
      assert.deepEqual(await beat(), ['subscribe']);
      turnOff();
      assert.deepEqual(await beat(), ['drop'], 'operating ends at once');
      assert.ok(!b.stopped.includes(fresh), 'the conversation is not cut');
      assert.deepEqual(listSubscriptions(ROOT), []);
      assert.deepEqual(await beat(), []);
      await letGo();
    },
  );
  s.test('nemia memory lists her facts and prints one; a fact she does not keep is refused, naming those she does', async () => {
    fs.mkdirSync(memoryDir(ROOT), { recursive: true });
    fs.writeFileSync(path.join(memoryDir(ROOT), 'feed-cursor'), '1234\n');
    fs.writeFileSync(path.join(memoryDir(ROOT), '.hidden'), 'no fact');
    assert.deepEqual(await stage.runWith(viewed(), MEMORY.handler({})), { dir: memoryDir(ROOT), facts: ['feed-cursor'], fact: null });
    assert.deepEqual((await stage.runWith(viewed(), MEMORY.handler({ fact: 'feed-cursor' }))).fact, {
      name: 'feed-cursor',
      text: '1234\n',
    });
    assert.deepEqual(await refusal(() => stage.runWith(viewed(), MEMORY.handler({ fact: '../session.json' }))), {
      tag: 'NotFound',
      reason: 'FieldValueNotFound',
      field: 'memory[../session.json]',
    });
  });
});

describe('A binding in any factory keeps her, the role it gives no matter; removed, her operating ends with no write; an untrusted folder', () => {
  heldDate(Date.parse('2026-10-06T08:00:00.000Z'));
  const s = story(test);
  s.test('a binding of the role edit in one factory keeps her; the last binding removed, she stops operating', async () => {
    withPipao();
    turnOn('pipao', 'edit');
    assert.deepEqual(await beat(), ['file']);
    assert.deepEqual(await beat(), ['subscribe']);
    assert.deepEqual(await beat(), []);
    turnOn('hkb', 'admin');
    assert.deepEqual(await beat(), [], 'a second binding changes nothing she owes');
    assert.deepEqual(
      (await status()).bindings.map((one) => [one.factory, one.role]),
      [
        ['hkb', 'admin'],
        ['pipao', 'edit'],
      ],
      'each binding that names her is said with its role',
    );
    turnOff();
    assert.deepEqual(await beat(), ['drop'], 'no binding names her: her subscription dropped, her conversation kept');
    assert.deepEqual((await status()).bindings, []);
    await letGo();
  });
  s.test('a binding written while her folder is not trusted: the keeper trusts it and files her at once', async () => {
    const b = stage.board();
    trust(false);
    vi.advanceTimersByTime(1);
    turnOn();
    assert.equal((await status()).untrusted, null, 'nothing refused');
    const filings = b.filings.length;
    assert.deepEqual(await beat(), ['trust', 'file'], 'trusted and filed in one beat');
    assert.deepEqual(b.filings.slice(filings), [herTask()]);
    await letGo();
  });
});

describe("Kept, she is told what changed: the person's custom words once, never by a filing or a stop, and their chat words once she is live", () => {
  heldDate(Date.parse('2026-10-07T08:00:00.000Z'));
  beforeAll(() => {
    const t = teardowns();
    fs.rmSync(customInstructionsFile(ROOT, 'nemia'), { force: true });
    return t.end;
  });
  const s = story(test);
  s.test('a custom instruction written while she is kept is told to her open task, never by a filing or a stop', async () => {
    const b = stage.board();
    const task = await keptAnew();
    const [filings, stops, told] = [b.filings.length, b.stopped.length, b.said.length];
    writeCustom('Answer in Spanish.\n');
    assert.deepEqual(await beat(), ['sayCustom']);
    assert.deepEqual(
      b.said.slice(told).map((one) => one.taskId),
      [task],
      'told once, to her open task',
    );
    assert.ok(b.said.at(-1)!.text.includes('Answer in Spanish.'), b.said.at(-1)!.text);
    assert.equal(b.filings.length, filings, 'never filed again');
    assert.equal(b.stopped.length, stops, 'never stopped');
    assert.ok(fs.readFileSync(promptFile(ROOT), 'utf8').trimEnd().endsWith('Answer in Spanish.'), 'her filed instruction now holds them');
    assert.deepEqual(await beat(), [], 'told once: level-triggered off the record of what she was told');
    fs.rmSync(customInstructionsFile(ROOT, 'nemia'));
    assert.deepEqual(await beat(), ['sayCustom']);
    assert.match(b.said.at(-1)!.text, /removed their custom instruction/);
    assert.equal(fs.readFileSync(promptFile(ROOT), 'utf8'), `${readNemia().body.trim()}\n`, 'her shipped instruction alone');
    assert.deepEqual(await beat(), []);
    assert.equal(b.said.length, told + 2);
  });
  s.test("the person's chat words are delivered once she is kept and her session is live, and once only", async () => {
    const b = stage.board();
    const task = await keptAnew();
    const told = b.said.length;
    appendOutbox(nemiaDir(ROOT), { id: 'kept-o1', at: new Date().toISOString(), text: 'Hi' });
    assert.deepEqual(await beat(), [], 'kept, her session not live: kept for later');
    b.settle(task, 'working');
    assert.deepEqual(await beat(), ['sayOutbox']);
    assert.deepEqual(
      b.said.slice(told).map((one) => [one.taskId, one.text]),
      [[task, framedFor({ kind: 'person' }, 'Hi')]],
    );
    assert.deepEqual(await beat(), [], 'delivered once: level-triggered off the marks');
  });
  s.test(
    'REFUSED: a sayCustom the runtime refuses leaves her filed instruction and what she was told as they were, owed again on the next beat',
    async () => {
      const b = stage.board();
      const task = await keptAnew();
      const filed = fs.readFileSync(promptFile(ROOT), 'utf8');
      const record = fs.readFileSync(toldFile(ROOT), 'utf8');
      const told = b.said.length;
      writeCustom('Answer in German.\n');
      b.refuseSay(1);
      await assert.rejects(beat(), refusedFor('Conflict', 'WrongState'));
      assert.equal(fs.readFileSync(promptFile(ROOT), 'utf8'), filed, 'nothing written of words she was not told');
      assert.equal(fs.readFileSync(toldFile(ROOT), 'utf8'), record, 'nothing recorded of words she was not told');
      assert.equal(b.said.length, told);
      assert.deepEqual(await beat(), ['sayCustom'], 'owed again');
      assert.deepEqual(
        b.said.slice(told).map((one) => one.taskId),
        [task],
      );
      assert.ok(fs.readFileSync(promptFile(ROOT), 'utf8').trimEnd().endsWith('Answer in German.'));
      assert.deepEqual(await beat(), []);
      fs.rmSync(customInstructionsFile(ROOT, 'nemia'));
    },
  );
  s.test(
    'REFUSED: custom words that do not read are told to no one while she is kept, naming the clear; at manual her chat and her rest are never held by them',
    async () => {
      const b = stage.board();
      await keptAnew();
      const filed = fs.readFileSync(promptFile(ROOT), 'utf8');
      const told = b.said.length;
      writeCustom('---\ntools: Bash\n---\nUse Bash.\n');
      await assert.rejects(beat(), refusedFor('Invalid', 'FieldValueInvalid', { field: 'customInstructions' }));
      assert.equal(b.said.length, told, 'told nothing');
      assert.equal(fs.readFileSync(promptFile(ROOT), 'utf8'), filed);
      turnOff();
      await assert.rejects(beat(), refusedFor('Invalid', 'FieldValueInvalid', { field: 'customInstructions' }));
      assert.deepEqual(listSubscriptions(ROOT), [], 'her operating ended all the same');
      const task = herTask();
      b.settle(task, 'working');
      appendOutbox(nemiaDir(ROOT), { id: 'unread-o1', at: new Date().toISOString(), text: 'Still with me?' });
      await assert.rejects(beat(), refusedFor('Invalid', 'FieldValueInvalid', { field: 'customInstructions' }));
      assert.equal(b.said.length, told + 1, 'the message said to her all the same, and nothing else');
      b.settle(task, 'idle');
      vi.advanceTimersByTime(1_000);
      await assert.rejects(beat());
      const idleSince = readSession(ROOT)?.idleSince;
      assert.equal(idleSince, new Date().toISOString(), 'her idle marked all the same');
      vi.advanceTimersByTime(15 * 60_000);
      assert.deepEqual(await beat(), ['rest'], 'quiet: she rests, the words unread or not');
      assert.ok(b.stopped.includes(task));
      fs.rmSync(customInstructionsFile(ROOT, 'nemia'));
    },
  );
  s.test('REFUSED: her shipped instruction changed while she is kept tells her nothing, with custom words or with none', async () => {
    const b = stage.board();
    await keptAnew();
    const told = b.said.length;
    fs.writeFileSync(promptFile(ROOT), 'An older instruction of hers.\n');
    assert.deepEqual(await beat(), [], 'no custom words then or now: nothing to tell');
    assert.equal(b.said.length, told, 'never told she removed words she never had');
    writeCustom('Answer in Dutch.\n');
    assert.deepEqual(await beat(), ['sayCustom'], 'the words changed: told');
    fs.writeFileSync(promptFile(ROOT), 'An older instruction of hers.\n\nAnswer in Dutch.\n');
    assert.deepEqual(await beat(), [], 'the same words, under another instruction: nothing to tell');
    assert.equal(b.said.length, told + 1);
    fs.rmSync(customInstructionsFile(ROOT, 'nemia'));
  });
  s.test(
    'a session kept before the keeper recorded what she was told is judged by the words her instruction ends with, never told a removal',
    async () => {
      const b = stage.board();
      writeCustom('Answer in Italian.\n');
      await keptAnew();
      const told = b.said.length;
      fs.rmSync(toldFile(ROOT));
      assert.deepEqual(await beat(), [], 'her instruction ends with the words as they read: nothing to tell');
      writeCustom('Answer in Greek.\n');
      assert.deepEqual(await beat(), ['sayCustom'], 'other words than those she was filed with: told');
      assert.equal(fs.readFileSync(toldFile(ROOT), 'utf8'), '{"words":"Answer in Greek."}\n', 'and recorded');
      fs.rmSync(customInstructionsFile(ROOT, 'nemia'));
      fs.rmSync(toldFile(ROOT));
      assert.deepEqual(await beat(), [], 'no words, and none known told: no removal owed');
      assert.equal(b.said.length, told + 1);
      fs.writeFileSync(toldFile(ROOT), '["not", "a record"]\n');
      assert.deepEqual(await beat(), [], 'a record that does not read is none');
    },
  );
  s.test('her task filed with custom words records them, so their removal is told to her', async () => {
    const b = stage.board();
    writeCustom('Answer in Polish.\n');
    await keptAnew();
    assert.equal(fs.readFileSync(toldFile(ROOT), 'utf8'), '{"words":"Answer in Polish."}\n', 'filed with them');
    const told = b.said.length;
    fs.rmSync(customInstructionsFile(ROOT, 'nemia'));
    assert.deepEqual(await beat(), ['sayCustom']);
    assert.match(b.said.at(-1)!.text, /removed their custom instruction/);
    assert.equal(b.said.length, told + 1);
    turnOff();
    assert.deepEqual(await beat(), ['drop']);
  });
  s.test('her custom words held by the Agent door alone, none on disk, are told to her and written into her instruction', async () => {
    const b = stage.board();
    const task = await keptAnew();
    const agents = agentDoorMemory();
    Effect.runSync(
      Effect.provide(
        Effect.flatMap(AgentDoor, (d) => d.custom.write(AgentName.read('nemia'), 'Answer in Basque.', ROOT)),
        agents,
      ),
    );
    assert.equal(fs.existsSync(customInstructionsFile(ROOT, 'nemia')), false, 'her words are on no disk');
    const doorBeat = () => stage.runWith(viewed(), Effect.provide(keepOnce(), agents));
    const told = b.said.length;
    assert.deepEqual(await doorBeat(), ['sayCustom']);
    assert.deepEqual(
      b.said.slice(told).map((one) => one.taskId),
      [task],
    );
    assert.ok(b.said.at(-1)!.text.includes('Answer in Basque.'), b.said.at(-1)!.text);
    assert.ok(fs.readFileSync(promptFile(ROOT), 'utf8').trimEnd().endsWith('Answer in Basque.'), 'her filed instruction holds them');
    assert.deepEqual(await doorBeat(), [], 'told once');
    turnOff();
    assert.deepEqual(await doorBeat(), ['drop']);
  });
});

describe('She answers her chat with no binding: a message files her, she rests once the conversation is quiet, and the next message wakes her with her memory', () => {
  let QUIET!: number;
  let b!: import('./story.ts').Board;
  let factory!: string;
  heldDate(Date.parse('2026-10-09T08:00:00.000Z'));
  beforeAll(() => {
    const t = teardowns();
    QUIET = 15 * 60_000;
    b = stage.board();
    withPipao();
    [factory = ''] = factoryNamesAt(ROOT);
    fs.rmSync(nemiaDir(ROOT), { recursive: true, force: true });
    unbindNemia(ROOT);
    return t.end;
  });
  const s = story(test);
  const lastSpec = () => b.specs.at(-1) as unknown as { id: string; brief: string; resumeFrom?: string };
  const say = (id: string, text: string) => appendOutbox(nemiaDir(ROOT), { id, at: new Date().toISOString(), text });
  let [one, two] = ['', ''];
  s.test('a fresh store: a message in her chat files her under a new id, with no binding and no subscription', async () => {
    assert.deepEqual(await beat(), [], 'nobody wants her: nothing runs');
    assert.equal(nemiaChatPlace(ROOT).wakes, true, 'her chat says a message wakes her');
    say('c-o1', 'Hello?');
    assert.deepEqual(await beat(), ['file']);
    one = herTask();
    assert.deepEqual(readSession(ROOT)?.tasks, [one]);
    assert.equal(lastSpec().id, one);
    assert.equal(lastSpec().resumeFrom, undefined, 'her first session starts cold');
    assert.doesNotMatch(lastSpec().brief, /feed/, 'in conversation: not told of the feed');
    assert.deepEqual(listSubscriptions(ROOT), []);
    b.settle(one, 'working');
    assert.deepEqual(await beat(), ['sayOutbox'], 'the message said to her');
  });
  s.test('her session idle: the keeper marks it once', async () => {
    b.settle(one, 'idle');
    vi.advanceTimersByTime(1_000);
    assert.deepEqual(await beat(), ['markIdle']);
    assert.equal(readSession(ROOT)?.idleSince, new Date().toISOString());
    assert.deepEqual(await beat(), []);
  });
  s.test('quiet a millisecond short of fifteen minutes she stays; at fifteen she is put to rest, the record marked', async () => {
    vi.advanceTimersByTime(QUIET - 1);
    assert.deepEqual(await beat(), [], 'a millisecond short');
    vi.advanceTimersByTime(1);
    assert.deepEqual(await beat(), ['rest']);
    assert.ok(readSession(ROOT)?.rested !== undefined, 'marked rested');
    assert.ok(b.stopped.includes(one), 'her task stopped: the runtime’s one end of a long-lived session');
    assert.deepEqual(await beat(), [], 'resting: nothing runs');
    const now = await status();
    assert.equal(now.state, 'leaving', 'put to rest and not settled yet, never stopped');
  });
  s.test('a new message files a second task continuing the first’s session; the record lists both', async () => {
    vi.advanceTimersByTime(1);
    say('c-o2', 'Still there?');
    assert.deepEqual(await beat(), ['file']);
    two = herTask();
    assert.deepEqual(readSession(ROOT)?.tasks, [one, two]);
    assert.equal(lastSpec().resumeFrom, '0123456789abcdef', 'her last session continued, with her memory');
    assert.deepEqual(nemiaChatPlace(ROOT).tasks, [one, two], 'her chat spans both');
  });
  s.test('a binding in a factory: subscribed, and quiet past fifteen minutes she never rests', async () => {
    turnOn(factory);
    b.settle(two, 'working');
    assert.deepEqual(await beat(), ['subscribe']);
    assert.deepEqual(await beat(), ['sayOutbox']);
    b.settle(two, 'idle');
    vi.advanceTimersByTime(1_000);
    assert.deepEqual(await beat(), ['markIdle']);
    vi.advanceTimersByTime(QUIET + 60_000);
    assert.deepEqual(await beat(), [], 'operating: never put to rest');
  });
  s.test('the binding removed: her subscription dropped, and she rests once quiet — at once, quiet already', async () => {
    turnOff();
    assert.deepEqual(await beat(), ['rest', 'drop']);
    assert.deepEqual(listSubscriptions(ROOT), []);
    assert.ok(b.stopped.includes(two));
  });
  s.test(
    'a stop from outside is marked; a message written before it does not file her again, one after does, and so does a binding written',
    async () => {
      vi.advanceTimersByTime(1);
      say('c-o3', 'One more thing.');
      assert.deepEqual(await beat(), ['file']);
      const three = herTask();
      b.settle(three, 'working');
      assert.deepEqual(await beat(), ['sayOutbox']);
      say('c-o4', 'Before the stop.');
      vi.advanceTimersByTime(1);
      b.settle(three, 'stopped');
      assert.deepEqual(await beat(), ['markStopped']);
      assert.deepEqual(await beat(), [], 'a word written before the stop does not file her');
      assert.equal((await status()).state, 'stopped');
      vi.advanceTimersByTime(1);
      say('c-o5', 'After the stop.');
      assert.deepEqual(await beat(), ['file'], 'a word after the stop does');
      const four = herTask();
      b.settle(four, 'stopped');
      assert.deepEqual(await beat(), ['markStopped']);
      assert.deepEqual(await beat(), []);
      vi.advanceTimersByTime(1);
      turnOn(factory);
      assert.deepEqual(await beat(), ['file'], 'a binding written after the stop is the person speaking too');
      assert.notEqual(herTask(), four);
    },
  );
});

describe('A prompt answered Always allow is kept by the keeper and holds for her next session; one allowed once, or taken back by hand, is not', () => {
  heldDate(Date.parse('2026-10-12T08:00:00.000Z'));
  const s = story(test);
  const ONCE = 'Allow once';
  const HELD = 'Bash(nemia cancel:*)';
  const BROAD = 'Bash(git log *)';
  let live: TaskView['asks'] = [];
  let taken: string[] = [];
  const holding = () => {
    const e = viewed();
    return { ...e, view: (id: string) => e.view(id).pipe(Effect.map((view) => ({ ...view, asks: live, asksTaken: taken }))) };
  };
  const beats = () => stage.runWith(holding(), keepOnce());
  const prompt = (id: string, saves?: string[]) =>
    ({
      id,
      at: new Date().toISOString(),
      kind: 'permission',
      questions: [
        {
          question: 'Run command',
          header: 'Permission',
          options: [ONCE, PERMISSION_ALWAYS].map((label) => ({ label, description: 'it runs' })),
          multiSelect: false,
        },
      ],
      permission: { tool: 'Bash', always: true, defaultToNo: false, ...(saves === undefined ? {} : { saves }) },
    }) satisfies NonNullable<TaskView['asks']>[number];
  const answered = (id: string, choice: string) =>
    appendAnswer(nemiaDir(ROOT), { id, at: new Date().toISOString(), answers: { 'Run command': choice } });
  const filing = () => {
    const { config } = stage.board().specs.at(-1) as unknown as { config: Record<string, unknown> };
    const { settings } = config[DEFAULT_HARNESS] as { settings: string };
    const { permissions } = JSON.parse(settings) as { permissions: { ask: string[] } };
    return { allowed: config.allowedTools as string[], asked: permissions.ask };
  };
  const speak = (id: string) => appendOutbox(nemiaDir(ROOT), { id, at: new Date().toISOString(), text: 'Go on.' });
  s.test('allowed once, nothing is kept; always allowed, its rules are, less one no session can be filed with', async () => {
    withPipao();
    fs.rmSync(nemiaDir(ROOT), { recursive: true, force: true });
    turnOff();
    speak('a-1');
    assert.deepEqual(await beats(), ['file']);
    assert.ok(filing().asked.includes(HELD), 'asked of the person until they allow it');
    stage.board().settle(herTask(), 'working');
    live = [prompt('toolu-1', ['Bash(ls *)']), prompt('toolu-2', [HELD, BROAD, 'Bash(node -e "f(1)" *)']), prompt('toolu-3')];
    await beats();
    answered('toolu-1', ONCE);
    await beats();
    assert.equal(fs.existsSync(allowsFile(ROOT)), false, 'leave given once is not kept');
    answered('toolu-2', PERMISSION_ALWAYS);
    answered('toolu-3', PERMISSION_ALWAYS);
    await beats();
    assert.deepEqual(readAllows(ROOT), [HELD, BROAD]);
    assert.deepEqual((await stage.runWith(holding(), STATUS.handler({}))).allows, [HELD, BROAD], 'nemia status lists them');
  });
  s.test('a rule taken out of the file once its answer was carried does not come back', async () => {
    taken = ['toolu-1', 'toolu-2', 'toolu-3'];
    live = [];
    await beats();
    assert.deepEqual(
      readAnswersDone(nemiaDir(ROOT)).map((mark) => mark.id),
      taken,
    );
    writeAllows(ROOT, [HELD]);
    await beats();
    assert.deepEqual(readAllows(ROOT), [HELD]);
  });
  s.test('her next session is filed with what is kept, an answer given while no task of hers was open included', async () => {
    live = [prompt('toolu-4', ['Bash(git status *)'])];
    await beats();
    live = [];
    stage.board().settle(herTask(), 'stopped');
    await beats();
    vi.advanceTimersByTime(1);
    answered('toolu-4', PERMISSION_ALWAYS);
    assert.deepEqual(await beats(), ['file'], 'the answer is the person speaking');
    assert.deepEqual(filing().allowed.slice(-2), [HELD, 'Bash(git status *)'], 'run unasked');
    assert.equal(filing().asked.includes(HELD), false, 'and the ask spelled the same is taken out');
  });
  s.test('a file a hand broke is moved aside whole at the next Always allow, never written over', async () => {
    stage.board().settle(herTask(), 'working');
    taken = [...taken, 'toolu-4'];
    await beats();
    const broken = [`{ "allow": [`, `  "${HELD}",`, ']}'].join('\n');
    fs.writeFileSync(allowsFile(ROOT), broken);
    const asides = () =>
      fs
        .readdirSync(nemiaDir(ROOT))
        .filter((name) => name.startsWith('allows.unread'))
        .map((name) => fs.readFileSync(path.join(nemiaDir(ROOT), name), 'utf8'));
    live = [prompt('toolu-5', [BROAD])];
    await beats();
    assert.deepEqual(asides(), [], 'left where it is until there is a rule to keep');
    answered('toolu-5', PERMISSION_ALWAYS);
    await beats();
    assert.deepEqual(readAllows(ROOT), [BROAD]);
    assert.deepEqual(asides(), [broken], 'the rules it held are still there to copy back');
    await beats();
    assert.deepEqual(asides().length, 1);
    await letGo();
  });
});

describe("Her task's mounts are those the runtime takes, whatever switches a factory's volume has", () => {
  test("a volume with its CLAUDE.md on and its skills off: her task's config is one the runtime's file takes", () => {
    const home = scratch('wf-nemia-mounts-');
    const repo = fs.mkdtempSync(path.join(home, 'repo-'));
    const { factory } = addFactoryAt(home, { name: 'acme', volumes: [`${repo}:rw`] });
    rewriteFactoryAt(home, { ...factory, volumes: factory.volumes.map((v) => ({ ...v, claudeMd: true, skills: false })) });
    const spec = nemiaSpec('nemia-mounts', undefined, home, readFactoriesAt(home));
    assert.deepEqual(spec.config.mounts, [{ path: repo, readOnly: true }, ...HER_MOUNTS(home)]);
    assert.equal(argsRefusalOf(spec), undefined);
  });

  test("her session is listed her plugin's skills alone, none of a mounted folder's", () => {
    const home = scratch('wf-nemia-skills-');
    const repo = fs.mkdtempSync(path.join(home, 'repo-'));
    fs.mkdirSync(path.join(repo, '.claude', 'skills', 'repo-only'), { recursive: true });
    fs.writeFileSync(
      path.join(repo, '.claude', 'skills', 'repo-only', 'SKILL.md'),
      '---\nname: repo-only\ndescription: A skill of the repository.\n---\nBody.\n',
    );
    addFactoryAt(home, { name: 'acme', volumes: [`${repo}:rw`] });
    const spec = nemiaSpec('nemia-skills', undefined, home, readFactoriesAt(home));
    const shipped = path.join(import.meta.dirname, '..', 'nemia', 'skills');
    const expected = fs
      .readdirSync(shipped)
      .filter((d) => fs.existsSync(path.join(shipped, d, 'SKILL.md')))
      .sort()
      .map((d) => `nemia:${d}`);
    const manifest = JSON.parse(fs.readFileSync(path.join(shipped, '..', '.claude-plugin', 'plugin.json'), 'utf8')) as { name: string };
    assert.equal(manifest.name, 'nemia', 'the folder and the manifest name her plugin alike');
    assert.deepEqual(spec.config.enabledSkills, expected);
    assert.equal(expected.length > 0, true);
    assert.equal(
      spec.config.enabledSkills.some((s: string) => s.includes('repo-only')),
      false,
    );
    assert.equal(argsRefusalOf(spec), undefined);
  });
});

test('a chat word wakes the keeper at the floor, and a key of no kind of hers wakes nothing', async (sub) => {
  turnOff();
  const board = stage.board();
  const open = board.tasks.get(herTask());
  if (open !== undefined && !['succeeded', 'failed', 'stopped'].includes(open.phase)) board.settle(herTask(), 'stopped');
  for (let i = 0; i < 4 && (await beat()).length > 0; i++);
  assert.deepEqual(await beat(), [], 'let go: nothing owed, so the first beat asks the backstop alone');
  const clock = stage.clock();
  const hub = Effect.runSync(PubSub.sliding<string>(16));
  const keeper = Effect.runFork(
    over(viewed())(nemiaController()).pipe(
      Effect.provide(clock.layer),
      Effect.provideService(StoreRoot, ROOT),
      Effect.provideService(StoreWrites, hub),
    ),
  );
  sub.onTestFinished(() => Effect.runPromise(Fiber.interrupt(keeper)));
  await until(sub, () => clock.asked.length === 1, 'the first beat done', { bell: clock.bell });
  Effect.runSync(PubSub.publish(hub, '/registry/runs/other'));
  await clock.adjust(999);
  assert.deepEqual(clock.asked, [5_000], 'a run written is no word of hers: no floor asked, no beat');
  Effect.runSync(PubSub.publish(hub, '/chat/'));
  await until(sub, () => clock.asked.includes(1), 'what is left of the floor asked', { bell: clock.bell });
  await clock.adjust(1);
  await until(sub, () => clock.asked.length === 3, 'a beat at the chat word', { bell: clock.bell });
});

describe('A keeper that cannot file her says so where the person looks: her status, her chat and one line of the feed', () => {
  heldDate(Date.parse('2026-10-07T08:00:00.000Z'));
  const s = story(test);
  const MARKER = 'quokka-refusal';
  const refusing = (words: string) => ({
    ...viewed(),
    file: () => Effect.die(new Error(`${MARKER} ${words}`)),
  });
  const failed = async (words: string, engine: ReturnType<typeof viewed> = refusing(words)) => {
    try {
      await stage.runWith(engine, keepBeat());
    } catch (err) {
      return String(err);
    }
    return assert.fail('the beat did not fail');
  };
  const lines = () => readFeed(ROOT).lines.filter((l) => l.reason === 'NemiaUnkept');
  s.test('REFUSED: beats that fail say why in her status and her chat, and the feed holds one line', async () => {
    withPipao();
    turnOn();
    assert.match(await failed('first words'), new RegExp(MARKER));
    const since = readUnkeptRecord().since;
    vi.advanceTimersByTime(5000);
    await failed('first words');
    await failed('first words');
    const said = await status();
    assert.equal(said.state, 'unkept');
    assert.match(said.unkept?.message ?? '', new RegExp(MARKER));
    assert.equal(said.unkept?.since, since, 'since is when the beats began to fail');
    const place = nemiaChatPlace(ROOT);
    assert.equal(place.wakes, false);
    assert.match(place.whyNot ?? '', new RegExp(MARKER));
    assert.equal(lines().length, 1, 'one line where the failing started, not one a beat');
    assert.equal(lines()[0]?.type, 'Warning');
    assert.match(lines()[0]?.note ?? '', new RegExp(MARKER));
  });
  s.test('the refusal changes its words: still one line, the words follow, since stays', async () => {
    const since = readUnkeptRecord().since;
    vi.advanceTimersByTime(5000);
    await failed('second words');
    assert.match(readUnkeptRecord().message, /second words/);
    assert.equal(readUnkeptRecord().since, since);
    assert.equal(lines().length, 1);
  });
  s.test('a beat that files her clears the record, and a later failure writes a second line', async () => {
    const mended = await stage.runWith(viewed(), keepBeat());
    assert.ok(mended.includes('file'));
    assert.equal(fs.existsSync(unkeptFile(ROOT)), false);
    const after = await status();
    assert.equal(after.unkept, null);
    assert.equal(after.state, 'filed');
    assert.equal(nemiaChatPlace(ROOT).whyNot, null);
    await failed('third words', { ...viewed(), view: () => Effect.die(new Error(`${MARKER} third words`)) });
    assert.equal(lines().length, 2, 'a fresh failure after a kept beat is said again');
  });
});

/** The keeper's record of a failed beat, read from its file. */
function readUnkeptRecord() {
  return JSON.parse(fs.readFileSync(unkeptFile(ROOT), 'utf8')) as { message: string; since: string };
}

describe('A session filed with another definition than the one built in is rolled once nothing waits on it, and filed again with the built-in one', () => {
  heldDate(Date.parse('2026-10-11T08:00:00.000Z'));
  beforeAll(() => {
    const t = teardowns();
    withPipao();
    fs.rmSync(nemiaDir(ROOT), { recursive: true, force: true });
    unbindNemia(ROOT);
    fs.rmSync(customInstructionsFile(ROOT, 'nemia'), { force: true });
    return t.end;
  });
  const s = story(test);
  const fingerprint = () => readSession(ROOT)?.definition;
  const behind = () => writeSession(ROOT, { ...readSession(ROOT)!, definition: '0000000000000000' });
  s.test('equal definitions: she is filed with the built-in one and the keeper rolls nothing', async () => {
    const b = stage.board();
    const task = await keptAnew();
    assert.equal(fingerprint(), builtinDefinition(), 'her record holds the definition she was filed with');
    const [filings, stops] = [b.filings.length, b.stopped.length];
    b.settle(task, 'idle');
    assert.deepEqual(await beat(), ['markIdle']);
    assert.deepEqual(await beat(), []);
    assert.equal(b.filings.length, filings);
    assert.equal(b.stopped.length, stops);
  });
  s.test('another definition: not while she is busy, then one roll, then she is filed again continuing her session', async () => {
    const b = stage.board();
    const task = await keptAnew();
    behind();
    b.settle(task, 'working');
    assert.deepEqual(await beat(), [], 'busy: nothing waits on her, but she is not idle');
    b.settle(task, 'idle');
    const stops = b.stopped.length;
    assert.deepEqual(await beat(), ['roll']);
    assert.equal(b.stopped.length, stops + 1, 'a stop asked of her task');
    assert.ok(readSession(ROOT)?.rested !== undefined, 'the record marked before the stop');
    assert.deepEqual(await beat(), ['drop', 'file'], 'her old subscription dropped, never a second roll');
    const spec = b.specs.at(-1) as unknown as { resumeFrom?: string };
    assert.equal(spec.resumeFrom, '0123456789abcdef', 'her conversation continued');
    assert.equal(fingerprint(), builtinDefinition(), 'filed with the built-in definition');
    assert.deepEqual(await beat(), ['subscribe']);
    assert.deepEqual(await beat(), []);
  });
  s.test('a record from before the fingerprint is rolled once', async () => {
    const b = stage.board();
    const task = await keptAnew();
    const { definition: _gone, ...before } = readSession(ROOT)!;
    writeSession(ROOT, before);
    b.settle(task, 'idle');
    assert.deepEqual(await beat(), ['roll']);
    assert.deepEqual(await beat(), ['drop', 'file']);
    assert.equal(fingerprint(), builtinDefinition());
  });
  s.test('custom words that changed with it are not said: the filing carries them', async () => {
    const b = stage.board();
    const task = await keptAnew();
    behind();
    writeCustom('Answer in Italian.\n');
    b.settle(task, 'idle');
    const told = b.said.length;
    assert.deepEqual(await beat(), ['roll']);
    assert.deepEqual(await beat(), ['drop', 'file']);
    assert.equal(b.said.length, told, 'nothing said to the session that ended');
    assert.ok(fs.readFileSync(promptFile(ROOT), 'utf8').trimEnd().endsWith('Answer in Italian.'));
    assert.deepEqual(await beat(), ['subscribe']);
    assert.deepEqual(await beat(), []);
    fs.rmSync(customInstructionsFile(ROOT, 'nemia'));
  });
  s.test('at manual she is rolled too, and rests until the person writes', async () => {
    const b = stage.board();
    const task = await keptAnew();
    behind();
    b.settle(task, 'idle');
    turnOff();
    const owed = await beat();
    assert.ok(owed.includes('roll'), String(owed));
    assert.deepEqual(await beat(), [], 'nobody wants her: she rests');
    appendOutbox(nemiaDir(ROOT), { id: 'roll-o1', at: new Date().toISOString(), text: 'Hello' });
    assert.deepEqual(await beat(), ['file']);
    assert.equal(fingerprint(), builtinDefinition());
  });
});
