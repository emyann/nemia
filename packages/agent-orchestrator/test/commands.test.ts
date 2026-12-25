/**
 * The shipped command table: no rule of the table broken against the CLI's runners, and each command on the CLI alone, on the api
 * alone, or on both and typed.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CLI_VERBS, TABLE, commandBreaks } from '../src/runner.ts';
import { classBreaks } from '../src/admission/index.ts';
import { Api, COMMAND_WORDS, RESOURCE_PLURALS, UNLINKED_READS, commandsUnlinked, unlinkedReadsOf } from 'objects';
import { RUNS } from '../src/cli/main.ts';
import { HELD, KEPT } from './held-commands.baseline.ts';

test('the shipped table breaks none of its rules against the CLI’s runners, nor gives a tool a name the verbs the api serves beside it give', () => {
  assert.deepEqual(commandBreaks(TABLE, [...RUNS.keys()], CLI_VERBS, [...KEPT, ...HELD]), []);
});

/** The read each sentence of the guard names, its first word: what a refusal carries, never its words. */
const namedReads = (sentences: readonly string[]) => sentences.map((sentence) => sentence.split(' ')[0]);

test("every read of objects' Api is linked by a verb her shell and the port reach, a stream, or excused in UNLINKED_READS", () => {
  assert.deepEqual(unlinkedReadsOf(Api, [...TABLE, ...CLI_VERBS]), []);
});

test('REFUSED: a read whose verb is taken out is named unlinked, and a reason for a linked read, a stream, no read, or that says nothing is named', () => {
  const entries = [...TABLE, ...CLI_VERBS];
  assert.deepEqual(
    namedReads(
      unlinkedReadsOf(
        Api,
        entries.filter((e) => e.name !== 'step file'),
      ),
    ),
    ['steps.file'],
  );
  assert.deepEqual(namedReads(unlinkedReadsOf(Api, entries, { ...UNLINKED_READS, 'server.server': 'x' })), ['server.server']);
  assert.deepEqual(namedReads(unlinkedReadsOf(Api, entries, { ...UNLINKED_READS, 'server.feed': 'x' })), ['server.feed']);
  assert.deepEqual(namedReads(unlinkedReadsOf(Api, entries, { ...UNLINKED_READS, 'server.gone': 'x' })), ['server.gone']);
  assert.deepEqual(namedReads(unlinkedReadsOf(Api, entries, { ...UNLINKED_READS, 'readiness.fixOf': '' })), ['readiness.fixOf']);
});

test("every endpoint's command word in the request attributes links it: a verb's served link, or a general verb that reaches its route", () => {
  assert.deepEqual(commandsUnlinked(Api, [...TABLE, ...CLI_VERBS], undefined, Object.values(RESOURCE_PLURALS)), []);
});

test('REFUSED: a command taken out of the table leaves the endpoints that name it unlinked', () => {
  const without = [...TABLE, ...CLI_VERBS].filter((e) => e.name !== 'cancel');
  const broken = commandsUnlinked(Api, without, undefined, Object.values(RESOURCE_PLURALS));
  assert.equal(broken.length, 1);
  assert.ok(broken[0]?.startsWith('runs.cancel '));
});

test('the store verbs this CLI still serves only shrink: each one held is an entry it serves whose words the client does not hold yet', () => {
  const served = TABLE.filter((c) => c.only?.side !== 'api').map((c) => c.name);
  const moved = COMMAND_WORDS.map((w) => w.name);
  assert.deepEqual(
    [...KEPT, ...HELD].filter((name) => !served.includes(name) || moved.includes(name)),
    [],
    'take a name out of test/held-commands.baseline.ts in the change that moves it',
  );
});

test('the commands whose work waits on the next pass tick, and the start itself (daemon), and no read, nor up, tick or watch, does', () => {
  assert.deepEqual(
    TABLE.filter((c) => c.ticks === true)
      .map((c) => c.name)
      .sort(),
    [
      'agents run',
      'approve',
      'bare',
      'cancel',
      'condition',
      'daemon',
      'doctor fix',
      'factory resolve',
      'factory upgrade',
      'inbox queue',
      'inbox resend',
      'refresh',
      'release',
      'resend',
      'resume',
      'retry',
      'route',
      'start',
    ],
  );
  assert.deepEqual(
    TABLE.filter((c) => c.ticks === true && (!c.writes || ['up', 'tick', 'watch'].includes(c.name))).map((c) => c.name),
    [],
  );
});

test('every shipped command is classed once, and no class breaks its rules', () => {
  assert.deepEqual(classBreaks([...TABLE, ...CLI_VERBS.map((verb) => ({ ...verb, writes: verb.class !== 'read' }))]), []);
});

test("each command is served on the CLI alone, on the api alone, or on both and typed (`input`), which the api calls it by from objects' Api", () => {
  assert.deepEqual(
    TABLE.map((c) => [c.name, c.only?.side ?? ('input' in c && c.input !== undefined ? 'typed' : undefined)]),
    [
      ['start', 'cli'],
      ['inbox add', 'cli'],
      ['inbox queue', 'cli'],
      ['inbox resend', 'cli'],
      ['resend', 'typed'],
      ['inbox attach', 'typed'],
      ['inbox detach', 'typed'],
      ['factory add', 'cli'],
      ['factory adopt', 'cli'],
      ['factory upgrade', 'cli'],
      ['factory resolve', 'cli'],
      ['factory words', 'cli'],
      ['factory trust', 'typed'],
      ['template lint', 'cli'],
      ['template export', 'cli'],
      ['template pack', 'cli'],
      ['template unpack', 'cli'],
      ['retry', 'cli'],
      ['approve', 'cli'],
      ['route', 'typed'],
      ['condition', 'typed'],
      ['refresh', 'cli'],
      ['say', 'cli'],
      ['check-output', 'cli'],
      ['logs', 'cli'],
      ['stats', 'typed'],
      ['step file', 'api'],
      ['step transcript', 'api'],
      ['base file', 'api'],
      ['series', 'typed'],
      ['agents card', 'cli'],
      ['agents sources', 'cli'],
      ['agents custom', 'cli'],
      ['skills add', 'cli'],
      ['skills update', 'cli'],
      ['catalogs add', 'cli'],
      ['catalogs update', 'cli'],
      ['catalogs trust', 'cli'],
      ['plugins add', 'cli'],
      ['plugins update', 'cli'],
      ['agents run', 'cli'],
      ['cancel', 'typed'],
      ['hold', 'cli'],
      ['release', 'cli'],
      ['assign', 'cli'],
      ['wait', 'typed'],
      ['prune', 'cli'],
      ['pause', 'typed'],
      ['pause-timeout', 'typed'],
      ['resume', 'typed'],
      ['paused', 'api'],
      ['bare', 'typed'],
      ['status', 'cli'],
      ['access', 'cli'],
      ['memory', 'cli'],
      ['policy', 'cli'],
      ['policy propose', 'typed'],
      ['policy confirm', 'cli'],
      ['policy rm', 'cli'],
      ['policy reach', 'typed'],
      ['service install', 'cli'],
      ['service uninstall', 'cli'],
      ['service status', 'cli'],
      ['service restart', 'cli'],
      ['service addresses', 'cli'],
      ['doctor', 'cli'],
      ['doctor fix', 'cli'],
      ['doctor carry', 'cli'],
      ['token add', 'cli'],
      ['token ls', 'cli'],
      ['token rm', 'cli'],
      ['auth whoami', 'cli'],
      ['audit', 'cli'],
      ['pairings ls', 'cli'],
      ['pairings approve', 'cli'],
      ['open', 'cli'],
      ['upload link', 'api'],
      ['claude-token set', 'cli'],
      ['claude-token status', 'cli'],
      ['claude-token rm', 'cli'],
      ['upgrade', 'cli'],
      ['version', 'cli'],
      ['daemon', 'cli'],
      ['frontmatter rewrite', 'cli'],
      ['workflows step', 'api'],
      ['tick', 'cli'],
      ['up', 'cli'],
      ['admit', 'cli'],
    ],
  );
});

test('every command the api posts or deletes on writes, and the api guards it; the reads write nothing', () => {
  assert.deepEqual(
    TABLE.filter((c) => !c.writes).map((c) => c.name),
    [
      'template lint',
      'check-output',
      'logs',
      'stats',
      'step file',
      'step transcript',
      'base file',
      'series',
      'agents card',
      'agents sources',
      'wait',
      'paused',
      'status',
      'memory',
      'policy',
      'policy reach',
      'service status',
      'service addresses',
      'doctor',
      'token ls',
      'auth whoami',
      'audit',
      'pairings ls',
      'claude-token status',
      'version',
      'workflows step',
      'admit',
    ],
  );
});
