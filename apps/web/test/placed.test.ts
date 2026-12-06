/**
 * The lists of workflows as the pages keep them, by place (src/lib/placed.ts): what a page loads before it lists the workflows of the
 * address's place, and what a write of a folder of yours reads again.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { QueryClient } from '@tanstack/react-query';
import type { Factory } from 'objects';
import { loadWorkflowsIn, rereadWorkflows } from '../src/lib/placed.ts';
import { allFactoryCommands, factoryList, factoryObject, scheduleList } from './factory.fixture.ts';
import { apiAnswers } from './network.ts';

/** A factory as the objects list it, on `repos`. */
const factory = (name: string, repos: string[]) =>
  factoryObject({ metadata: { name }, spec: { workflows: [], hires: {}, volumes: repos.map((path) => ({ path, readOnly: false })) } });

/**
 * Answers every fetch of the test `t`: the factories with `factories`, each factory's lines and schedules, a namespace's workflows with
 * none; returns the routes asked but a factory's lines and schedules, which the factories' read asks beside its list.
 */
function answering(t: { onTestFinished: (fn: () => void) => void }, factories: Factory[]) {
  const asked: string[] = [];
  apiAnswers(async (input) => {
    const url = String(input);
    const workflows = /^\/api\/namespaces\/[^/]+\/workflows(\?|$)/.test(url);
    const body =
      url === '/api/factorycommands'
        ? allFactoryCommands(...factories.map((f) => f.metadata.name))
        : workflows
          ? { apiVersion: 'nemia/v1', kind: 'WorkflowList', metadata: {}, items: [] }
          : url.startsWith('/api/namespaces/')
            ? scheduleList()
            : url.split('?')[0] === '/api/factories'
              ? factoryList(...factories)
              : [];
    if (workflows || (url !== '/api/factorycommands' && !url.startsWith('/api/namespaces/'))) asked.push(url);
    return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
  });
  return asked satisfies string[];
}

test("REFUSED: a write of a folder of yours reads again the list read with no factory, every factory's and each workflow read whole — never a step's page keyed under it", async () => {
  const client = new QueryClient();
  const step = ['workflows', 'yours', 'mine', 'plan', null, null];
  const whole = ['workflow', 'user', 'mine', 'quay', '/a'];
  const kept = [['workflows'], ['factory-workflows', 'pipao', '/code/pipao'], ['factory-workflows', 'quay', '/a'], step, whole];
  for (const key of kept) client.setQueryData(key, []);
  await rereadWorkflows(client);
  const stale = (key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated;
  assert.equal(stale(kept[0]), true, 'the list the builder drafts from');
  assert.equal(stale(kept[1]), true, "a factory's list, which its page draws from");
  assert.equal(stale(kept[2]), true, "and every other factory's");
  assert.equal(stale(whole), true, 'a workflow read whole, which its page and its builder draw from');
  assert.equal(stale(step), false, "a step's page is read again on its own visit");
});

test('REFUSED: a page loads the list of its place — with no factory the one read with none; in a factory, its own; and none for a factory that reads nowhere', async (t) => {
  const asked = answering(t, [factory('pipao', ['/code/pipao']), factory('quay', ['/a', '/b'])]);
  const loaded = async (address: { factory?: string; repo?: string }) => {
    asked.length = 0;
    await loadWorkflowsIn(new QueryClient(), address);
    return [...asked].sort();
  };
  assert.deepEqual(await loaded({}), ['/api/factories?limit=500', '/api/namespaces/default/workflows?limit=500']);
  assert.deepEqual(await loaded({ factory: 'default' }), ['/api/factories?limit=500', '/api/namespaces/default/workflows?limit=500']);
  assert.deepEqual(await loaded({ factory: 'pipao' }), [
    '/api/factories?limit=500',
    '/api/namespaces/pipao/workflows?limit=500&repo=%2Fcode%2Fpipao',
  ]);
  assert.deepEqual(await loaded({ factory: 'quay', repo: '/b' }), [
    '/api/factories?limit=500',
    '/api/namespaces/quay/workflows?limit=500&repo=%2Fb',
  ]);
  assert.deepEqual(
    await loaded({ factory: 'quay' }),
    ['/api/factories?limit=500'],
    'several repositories and none named: no list is guessed',
  );
  assert.deepEqual(await loaded({ factory: 'gone' }), ['/api/factories?limit=500'], 'no factory of that name: no list');
});
