/**
 * What the board's frame reads of the disk, over the app: each address it asks on every page, asked again of an app that has answered it,
 * asks no path the same call twice and reads nothing that comes with the running code; and a store edited by hand between two requests, or
 * written by one, is what the next request answers. The memory itself is the package's (`file-reads.store.test.ts`).
 */
import { root } from '../../test/harness.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { addFactory, attachWorkflow, plantCard } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { beforeAll, describe, test, vi } from 'vitest';
import { plantAppliedFactory } from '../../test/applied-factory.ts';
import { app, appOf, liveOf } from '../app.ts';

const CODE = path.resolve(import.meta.dirname, '..', '..', '..', '..');
const CALLS = ['readFileSync', 'readdirSync', 'statSync', 'lstatSync', 'existsSync', 'realpathSync'] as const;

const repo = scratch('nemia-api-frame-');
fs.mkdirSync(path.join(repo, 'workflows', 'make'), { recursive: true });
fs.writeFileSync(path.join(repo, 'workflows', 'make', 'implement.md'), '---\nkind: step\nplace: git\n---\nImplement it.\n');
addFactory({ name: 'works', volumes: [`${repo}:rw`] });
attachWorkflow({ factory: 'works', workflow: 'make' });

plantAppliedFactory(root, 'made');
const tree = path.join(root, 'factories', 'made', 'tree');
const agent = path.join(tree, 'workflows', 'agents', 'implementer.md');
const agentText = (does: string) => `---\ndescription: ${does}.\n---\nDo it.\n`;
const wiringText = (workflow: string) => JSON.stringify({ workflows: [workflow], hires: {} });
fs.mkdirSync(path.dirname(agent), { recursive: true });
fs.writeFileSync(path.join(tree, 'factory.json'), wiringText('aaaa'));
fs.writeFileSync(agent, agentText('Builds'));

fs.mkdirSync(path.join(root, 'workflows', 'agents'), { recursive: true });
fs.writeFileSync(path.join(root, 'workflows', 'agents', 'scribe.md'), agentText('Writes'));

/** The answer of a GET of `url`, as its text. */
const got = async (url: string, on: { request: typeof app.request } = app) => {
  const res = await on.request(url);
  const text = await res.text();
  assert.equal(res.status, 200, `${url}: ${text}`);
  return text;
};

/** With the check of what memory answers off, as the daemon runs. */
async function unverified<T>(f: () => Promise<T>) {
  process.env.WF_VERIFY_REST = '0';
  try {
    return await f();
  } finally {
    process.env.WF_VERIFY_REST = '1';
  }
}

/** An app with no pass of its own before a list, as the daemon serves one. */
const { app: served } = appOf(liveOf());

/** The calls of `fs` a GET of `url` makes, each as its name and its path. */
const callsOf = async (url: string) => {
  const spies = CALLS.map((call) => ({ call, spy: vi.spyOn(fs, call) }));
  try {
    await got(url, served);
    return spies.flatMap(({ call, spy }) => spy.mock.calls.map(([at]) => ({ call, at: path.resolve(String(at)) })));
  } finally {
    for (const { spy } of spies) spy.mockRestore();
  }
};

/** What the runtime reads itself, beneath the orchestrator's stores: Claude Code's record of the folders it trusts, once a question. */
const RUNTIMES = /\/\.claude\.json$/;

/** The addresses the frame asks on every page. */
const FRAME = [
  '/api/namespaces/default/agents?limit=500&origin=user',
  '/api/readiness',
  '/api/factories?limit=500',
  '/api/factorycommands',
  '/api/namespaces/works/cards?limit=500&fieldSelector=status.inPlay%3Dtrue',
];

/** The folders of the store the frame lists, those that are there. */
const foldersListed = () => {
  const factories = path.join(root, 'factories');
  const own = fs.existsSync(factories) ? fs.readdirSync(factories).map((name) => path.join(factories, name)) : [];
  return [factories, ...own].filter((dir) => fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory());
};

/** The folders of the store that held records before the database did, and what was moved aside from them: no address reads one. */
const FORMER = ['queue', 'subscriptions', 'tokens', 'person-tokens', 'imported', 'engine/imported'].map((name) => path.join(root, name));

/** Brings the store to rest: each folder listed changed long ago, and each asked since, so what is kept of it stands. */
const atRest = async () => {
  const asked = () =>
    unverified(async () => {
      for (const url of FRAME) await got(url, served);
    });
  await asked();
  const longAgo = new Date(Date.now() - 60_000);
  for (const dir of foldersListed()) fs.utimesSync(dir, longAgo, longAgo);
  await asked();
};

describe('an address of the frame, asked again', () => {
  beforeAll(atRest);

  for (const url of FRAME)
    test(`${url} asks no path twice and reads no file of the running code`, async () => {
      const calls = await unverified(async () => {
        await got(url, served);
        return callsOf(url);
      });
      assert.ok(calls.length > 0, 'the calls are seen');
      const asked = new Map<string, number>();
      for (const { call, at } of calls) if (!RUNTIMES.test(at)) asked.set(`${call} ${at}`, (asked.get(`${call} ${at}`) ?? 0) + 1);
      assert.deepEqual(
        [...asked].filter(([, n]) => n > 1),
        [],
      );
      assert.deepEqual(
        calls.filter(({ call, at }) => call !== 'existsSync' && call !== 'realpathSync' && at.startsWith(`${CODE}${path.sep}`)),
        [],
      );
      const left =
        url === '/api/readiness' ? FORMER.filter((dir) => dir !== path.join(root, 'imported')) : [...FORMER, path.join(root, 'inbox')];
      assert.deepEqual(
        calls.filter(({ at }) => left.some((dir) => at === dir || at.startsWith(`${dir}${path.sep}`))),
        [],
        'no record is looked for among the files: the doctor alone says what is left of them',
      );
    });
});

describe('the next request answers what the store holds', () => {
  test("a factory's agent edited by hand twice, at the same size", async () => {
    await unverified(async () => {
      assert.match(await got('/api/namespaces/made/agents'), /Builds/);
      for (const does of ['Tested', 'Drafts']) {
        fs.writeFileSync(agent, agentText(does));
        assert.match(await got('/api/namespaces/made/agents'), new RegExp(does));
      }
    });
  });

  test("a factory's factory.json edited by hand twice, at the same size", async () => {
    await unverified(async () => {
      assert.match(await got('/api/factories'), /aaaa/);
      for (const workflow of ['bbbb', 'cccc']) {
        fs.writeFileSync(path.join(tree, 'factory.json'), wiringText(workflow));
        assert.match(await got('/api/factories'), new RegExp(workflow));
      }
    });
  });

  test('a card whose row is there and whose file in inbox/ is a link to nothing', async () => {
    const link = path.join(root, 'inbox', 'row-alone.md');
    plantCard(root, 'row-alone', 'an idea with no file\n');
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(path.join(root, 'nowhere.md'), link);
    try {
      assert.match(await got('/api/cards'), /row-alone/);
    } finally {
      fs.rmSync(link);
    }
  });

  test('what a write wrote', async () => {
    const at = '/api/agents/scribe/instructions';
    for (const words of ['Be brief.', 'Be exact.']) {
      const res = await app.request(at, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ words }),
      });
      assert.equal(res.status, 200, await res.text());
      assert.match(await got(at), new RegExp(words));
    }
  });
});
