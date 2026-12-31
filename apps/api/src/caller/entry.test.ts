/**
 * What a request of the `Api` is judged as (`entryOf`, caller/entry.ts): the command entry its endpoint serves, one no entry links a read
 * for a GET, an act for a chat send and out of reach otherwise; a write that reads under its dry-run flag a read where the request says
 * so; a put of a factory's words by its body; the daemon's read by the parts it asks; and the pinned set of the endpoints the person
 * keeps (`heldBy`), so a newly held one shows in review. Classes are asserted, never a sentence.
 */
import '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Api } from 'objects';
import { heldBy, requestClassOf } from 'agent-orchestrator';
import { entryOf } from './entry.ts';

describe('entryOf: an endpoint is the entry that links it, out of reach where the person kept it; one no entry links is a read for a GET, an act for a chat send, and out of reach otherwise', () => {
  for (const [endpoint, method, name, cls] of [
    ['runs.approve', 'POST', 'approve', 'answer'],
    ['tokens.mint', 'POST', 'token add', 'none'],
    ['proposals.approve', 'POST', 'proposals approve', 'none'],
    ['proposals.decline', 'POST', 'proposals decline', 'none'],
    ['runs.record', 'GET', 'record', 'read'],
    ['runs.condition', 'PUT', 'condition', 'act'],
    ['steps.step', 'GET', 'step', 'read'],
    ['steps.file', 'GET', 'step file', 'read'],
    ['server.server', 'GET', 'server', 'read'],
    ['server.daemon', 'GET', 'daemon', 'act'],
    ['server.paused', 'GET', 'paused', 'read'],
    ['runs.listAll', 'GET', 'get', 'read'],
    ['runs.show', 'GET', 'get', 'read'],
    ['cards.listAll', 'GET', 'get', 'read'],
    ['schedules.list', 'GET', 'get', 'read'],
    ['factories.listAll', 'GET', 'get', 'read'],
    ['skills.listLibrary', 'GET', 'get', 'read'],
    ['agents.listLibrary', 'GET', 'get', 'read'],
    ['mcpservers.listLibrary', 'GET', 'get', 'read'],
    ['workflows.listLibrary', 'GET', 'get', 'read'],
    ['skills.getLibrary', 'GET', 'get', 'read'],
    ['agents.getLibrary', 'GET', 'get', 'read'],
    ['mcpservers.getLibrary', 'GET', 'get', 'read'],
    ['workflows.getLibrary', 'GET', 'get', 'read'],
    ['libraryadds.list', 'GET', 'get', 'read'],
    ['agents.list', 'GET', 'get', 'read'],
    ['skills.list', 'GET', 'get', 'read'],
    ['nemia.memory', 'GET', 'memory', 'read'],
    ['server.health', 'GET', 'server.health', 'read'],
    ['session.signIn', 'POST', 'session.signIn', 'none'],
    ['nemia.chatSend', 'POST', 'nemia.chatSend', 'act'],
    ['runs.labels', 'POST', 'label', 'act'],
    ['cards.labels', 'POST', 'label', 'act'],
    ['skills.copyLibrary', 'POST', 'copy', 'act'],
    ['cards.update', 'PUT', 'apply', 'act'],
    ['cards.delete', 'DELETE', 'delete', 'ask'],
    ['subscriptions.unsubscribe', 'DELETE', 'delete', 'act'],
    ['subscriptions.put', 'PUT', 'apply', 'act'],
    ['agents.replaceLibrary', 'PUT', 'apply', 'act'],
    ['skills.replaceLibrary', 'PUT', 'apply', 'act'],
    ['workflows.replaceLibrary', 'PUT', 'apply', 'act'],
    ['agents.copyLibrary', 'POST', 'copy', 'act'],
    ['factories.put', 'PUT', 'apply', { bare: 'ask', readsUnder: '--dry-run' }],
    ['volumes.put', 'PUT', 'apply', { bare: 'ask', readsUnder: '--dry-run' }],
    ['hires.put', 'PUT', 'apply', { bare: 'ask', readsUnder: '--dry-run' }],
    ['schedules.put', 'PUT', 'apply', { bare: 'ask', readsUnder: '--dry-run' }],
    ['mcpservers.delete', 'DELETE', 'delete', 'ask'],
    ['runs.delete', 'DELETE', 'delete', 'ask'],
  ] as const)
    test(`${method} ${endpoint}`, () => {
      const entry = entryOf(endpoint, { method });
      assert.deepEqual([entry.name, entry.class], [name, cls]);
    });
});

describe('entryOf: a write that reads under its dry-run flag is a read where the request says dryRun=All, and asked otherwise', () => {
  for (const endpoint of ['factories.upgrade', 'factories.adopt'])
    for (const [query, cls] of [
      [{ dryRun: 'All' }, 'read'],
      [{}, 'ask'],
      [{ dryRun: 'all' }, 'ask'],
    ] as const)
      test(`POST ${endpoint} ${JSON.stringify(query)} is ${cls}`, () => {
        const request = { method: 'POST', query };
        assert.equal(requestClassOf(entryOf(endpoint, request), request), cls);
      });
  test('POST factories.create is asked, with or without a template', () => {
    const request = { method: 'POST', query: {} };
    assert.equal(requestClassOf(entryOf('factories.create', request), request), 'ask');
  });
});

describe('entryOf: the PUTs apply reaches are reads under dryRun=All, and asked otherwise', () => {
  for (const endpoint of [
    'factories.put',
    'volumes.put',
    'hires.put',
    'schedules.put',
    'triggers.put',
    'mcpservers.put',
    'mcpservers.putLibrary',
    'roles.put',
    'rolebindings.put',
    'clusterroles.put',
    'clusterrolebindings.put',
    'workflows.replace',
    'agents.replace',
    'skills.replace',
    'libraryadds.put',
    'skilluses.put',
  ])
    for (const [query, cls] of [
      [{ dryRun: 'All' }, 'read'],
      [{}, 'ask'],
      [{ dryRun: 'all' }, 'ask'],
    ] as const)
      test(`PUT ${endpoint} ${JSON.stringify(query)} is ${cls}`, () => {
        const request = { method: 'PUT', query };
        assert.equal(requestClassOf(entryOf(endpoint, request), request), cls);
      });
});

describe("entryOf: a read of a factory by a verb asked of the person, or out of an agent's reach, is held", () => {
  for (const [endpoint, name] of [
    ['factories.home', 'factory home'],
    ['factories.export', 'factory move'],
  ] as const)
    test(`GET ${endpoint}`, () => {
      const request = { method: 'GET' };
      const entry = entryOf(endpoint, request);
      assert.deepEqual([entry.name, heldBy(requestClassOf(entry, request))], [name, true]);
    });
});

test("a get of a factory's words is the entry `factory words`, a read", () => {
  const request = { method: 'GET' };
  const entry = entryOf('factories.words', request);
  assert.deepEqual([entry.name, requestClassOf(entry, request)], ['factory words', 'read']);
});

describe("entryOf: a put of a factory's words is judged by its body: its rules and instruction are out of reach, where the instruction is kept is asked", () => {
  for (const [payload, cls] of [
    [{ rules: 'x' }, 'none'],
    [{ rules: null }, 'none'],
    [{ instruction: 'x' }, 'none'],
    [{ instruction: null }, 'none'],
    [{ place: { store: true }, rules: 'x' }, 'none'],
    [{ place: { path: 'NEMIA.md' } }, 'ask'],
    [{ place: { store: true } }, 'ask'],
    [{ place: null }, 'ask'],
  ] as const)
    test(`PUT factories.putWords ${JSON.stringify(payload)} is ${cls}`, () => {
      const request = { method: 'PUT', payload };
      assert.equal(requestClassOf(entryOf('factories.putWords', request), request), cls);
    });
});

describe("entryOf: an agent's custom instructions (Nemia's too) are `agents custom`: the read a read, a write or a clear asked", () => {
  for (const [endpoint, method, payload, cls] of [
    ['agents.instructions', 'GET', undefined, 'read'],
    ['agents.putInstructions', 'PUT', { words: 'x' }, 'ask'],
    ['agents.putInstructions', 'PUT', { words: null }, 'ask'],
  ] as const)
    test(`${method} ${endpoint} ${JSON.stringify(payload)} is ${cls}`, () => {
      const request = { method, query: {}, payload };
      const entry = entryOf(endpoint, request);
      assert.deepEqual([entry.name, requestClassOf(entry, request)], ['agents custom', cls]);
    });
});

describe('entryOf: GET /api/daemon is judged by the parts it asks, as the reads it folded were', () => {
  for (const [include, cls] of [
    [undefined, 'act'],
    ['daemon', 'act'],
    ['daemon,quota', 'act'],
    [',', 'act'],
    [' daemon', 'act'],
    [' quota , passes', 'read'],
    ['quota', 'read'],
    ['ceilings', 'read'],
    ['passes', 'read'],
    ['quota,ceilings,passes', 'read'],
  ] as const)
    test(`include=${include ?? '(none)'} is ${cls}`, () => {
      assert.equal(entryOf('server.daemon', { method: 'GET', query: include === undefined ? {} : { include } }).class, cls);
    });
});

describe('the endpoints a session is refused unless a role grants them: every non-GET endpoint classed ask or none, pinned so a newly held one shows in review', () => {
  test('the held set', () => {
    const groups = Api.groups as Readonly<Record<string, { readonly endpoints: Readonly<Record<string, { readonly method: string }>> }>>;
    const held = Object.entries(groups)
      .flatMap(([group, { endpoints }]) =>
        Object.entries(endpoints).flatMap(([name, { method }]) => {
          const request = { method, query: {} };
          return method !== 'GET' && heldBy(requestClassOf(entryOf(`${group}.${name}`, request), request))
            ? [`${method} ${group}.${name}`]
            : [];
        }),
      )
      .sort();
    assert.deepEqual(held, [
      'DELETE agents.delete',
      'DELETE agents.deleteLibrary',
      'DELETE cards.delete',
      'DELETE catalogs.delete',
      'DELETE clusterrolebindings.delete',
      'DELETE clusterroles.delete',
      'DELETE factories.delete',
      'DELETE hires.delete',
      'DELETE libraryadds.delete',
      'DELETE mcpservers.delete',
      'DELETE mcpservers.deleteLibrary',
      'DELETE mcpservers.signOut',
      'DELETE nemia.dropRule',
      'DELETE products.delete',
      'DELETE readiness.signInCancel',
      'DELETE rolebindings.delete',
      'DELETE roles.delete',
      'DELETE runs.delete',
      'DELETE schedules.delete',
      'DELETE secrets.delete',
      'DELETE secrets.unsetKey',
      'DELETE server.disallowBare',
      'DELETE session.signOut',
      'DELETE skills.deleteLibrary',
      'DELETE skilluses.delete',
      'DELETE tokens.retire',
      'DELETE triggers.delete',
      'DELETE volumes.delete',
      'DELETE workflows.delete',
      'DELETE workflows.deleteLibrary',
      'POST agents.create',
      'POST agents.read',
      'POST factories.adopt',
      'POST factories.create',
      'POST factories.exportLink',
      'POST factories.import',
      'POST factories.resolve',
      'POST factories.trust',
      'POST factories.upgrade',
      'POST files.link',
      'POST files.upload',
      'POST folders.make',
      'POST folders.repository',
      'POST links.claim',
      'POST links.mint',
      'POST mcpservers.signIn',
      'POST mcpservers.signInCallback',
      'POST nemia.chatAnswer',
      'POST nemia.chatRead',
      'POST nemia.chatStop',
      'POST pairings.approve',
      'POST pairings.ask',
      'POST pairings.claim',
      'POST programs.restart',
      'POST proposals.approve',
      'POST proposals.decline',
      'POST readiness.fix',
      'POST readiness.signIn',
      'POST readiness.signInCode',
      'POST readiness.turn',
      'POST runs.cancel',
      'POST runs.exec',
      'POST runs.prune',
      'POST server.pruneStrays',
      'POST session.signIn',
      'POST skills.create',
      'POST skills.read',
      'POST tokens.mint',
      'POST upgrades.start',
      'POST workflows.create',
      'POST workflows.read',
      'PUT agents.putInstructions',
      'PUT agents.replace',
      'PUT catalogs.put',
      'PUT clusterrolebindings.put',
      'PUT clusterroles.put',
      'PUT factories.put',
      'PUT factories.putWords',
      'PUT factories.setAccess',
      'PUT factories.setRetention',
      'PUT hires.put',
      'PUT libraryadds.put',
      'PUT mcpservers.put',
      'PUT mcpservers.putLibrary',
      'PUT nemia.confirmRule',
      'PUT rolebindings.put',
      'PUT roles.put',
      'PUT schedules.put',
      'PUT secrets.setKey',
      'PUT server.allowBare',
      'PUT server.setPauseTimeout',
      'PUT skills.replace',
      'PUT skilluses.put',
      'PUT triggers.put',
      'PUT volumes.put',
      'PUT workflows.replace',
    ]);
  });
});
