/**
 * What `widenedBy` says of a change, one line for each allow gained, each deny lost and one for a mode that reaches further: the exact
 * count, which the contract `proposal-access` leaves to this test (tsverify cannot count a filtered array yet).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { accessOf, NO_ACCESS, widenedBy, widenedLines } from './access.ts';

/** An access of `allows` and `denies` at `mode`. */
const access = (allows: string[], denies: string[], mode = 1) => ({ allows, denies, mode });

test('one line for each allow gained', () => {
  const lines = widenedBy(access(['a'], []), access(['a', 'b', 'c'], []));
  assert.deepEqual(lines, ['b', 'c']);
});

test('one line for each deny lost, and none for a deny gained', () => {
  assert.equal(widenedBy(access([], ['x', 'y', 'z']), access([], ['y'])).length, 2);
  assert.equal(widenedBy(access([], ['x']), access([], ['x', 'y'])).length, 0);
});

test('one line for a mode that reaches further, and none for one that reaches less', () => {
  assert.equal(widenedBy(access([], [], 1), access([], [], 2)).length, 1);
  assert.equal(widenedBy(access([], [], 2), access([], [], 1)).length, 0);
});

test('every gain at once is one line each, an allow lost counting for none', () => {
  const lines = widenedBy(access(['gone', 'kept'], ['x', 'y'], 1), access(['kept', 'new1', 'new2'], ['y'], 3));
  assert.equal(lines.length, 2 + 1 + 1);
});

test("a deny lost is said as the step's own line, as accessOf writes the deny, without saying deny twice", () => {
  const step = (denied: string) => ({ nodes: [{ name: 'implement', keys: denied === '' ? {} : { disallowedTools: denied } }] });
  const workflow = widenedLines(accessOf('Workflow', 'dev', step('Bash(ssh *)')), accessOf('Workflow', 'dev', step('')));
  assert.deepEqual(workflow, ['implement: no longer denies Bash(ssh *)']);
  const agent = widenedLines(accessOf('Agent', 'a', { keys: { disallowedTools: 'Bash(x)' } }), accessOf('Agent', 'a', { keys: {} }));
  assert.deepEqual(agent, ['no longer denies Bash(x)']);
});

test('each key of a Secret a step or a check of a workflow is newly given is a line of its own, and a plain variable is none', () => {
  const given = (as: string, name: string, key: string) => ({ LEVEL: 'info', [as]: { valueFrom: { secretKeyRef: { name, key } } } });
  const step = (keys: Readonly<Record<string, unknown>>) => ({ nodes: [{ name: 'draw', keys }] });
  const checked = { env: given('NEW', 'github', 'new'), checks: [{ name: 'lint', run: 'npm test', env: given('LINT', 'npm', 'read') }] };
  assert.deepEqual(widenedLines(accessOf('Workflow', 'print', step({})), accessOf('Workflow', 'print', step(checked))), [
    'draw: secret github/new as NEW',
    'draw: check lint: secret npm/read as LINT',
  ]);
});

test('a removal says nothing', () => {
  assert.deepEqual(widenedBy(access(['a'], ['x'], 3), null), []);
});

/** A local server as a change writes it, with `part` in place of its own. */
const local = (part: Readonly<Record<string, unknown>> = {}) => ({
  type: 'stdio',
  package: { registryType: 'npm', identifier: 'some-server', version: '1.2.3' },
  command: 'start',
  args: ['--out', '/files'],
  env: { LOG: 'info' },
  ...part,
});

/** What a gate shows of the local server `files` changed to `after`, or first recorded where `before` is not given. */
const shownOf = (after: object, before?: object) =>
  widenedLines(
    before === undefined ? { allows: [], denies: [], mode: 0 } : accessOf('McpServer', 'files', before),
    accessOf('McpServer', 'files', after),
  );

test('a local server recorded shows its package, its program, its arguments and its environment whole', () => {
  assert.deepEqual(shownOf(local()), ['server files runs some-server@1.2.3 start ["--out","/files"] {"LOG":"info"}']);
});

test('any one part of a local server changed widens, and shows the whole line anew', () => {
  const CHANGED = [
    [
      { package: { registryType: 'npm', identifier: 'some-server', version: '1.2.4' } },
      'some-server@1.2.4 start ["--out","/files"] {"LOG":"info"}',
    ],
    [{ command: 'other' }, 'some-server@1.2.3 other ["--out","/files"] {"LOG":"info"}'],
    [{ args: ['--out', '/'] }, 'some-server@1.2.3 start ["--out","/"] {"LOG":"info"}'],
    [{ args: ['--out /files'] }, 'some-server@1.2.3 start ["--out /files"] {"LOG":"info"}'],
    [{ env: { LOG: 'debug' } }, 'some-server@1.2.3 start ["--out","/files"] {"LOG":"debug"}'],
  ] as const;
  for (const [part, line] of CHANGED) assert.deepEqual(shownOf(local(part), local()), [`server files runs ${line}`]);
  assert.deepEqual(shownOf(local(), local()), [], 'and the same one shows nothing');
});

test('a library server added widens by the line of the server the library holds, remote or local', () => {
  const added = (server: object) =>
    widenedLines({ allows: [], denies: [], mode: 0 }, accessOf('LibraryAdd', 'x', { kind: 'McpServer', name: 'files', server }));
  assert.deepEqual(added(local()), shownOf(local()));
  const remote = { type: 'http', url: 'https://e.example/mcp' };
  assert.deepEqual(added(remote), shownOf(remote));
  assert.equal(added(remote).length, 1);
});

test('a Secret a local server newly names is a line of its own, recorded or added from the library', () => {
  const named = local({ env: { LOG: 'info', TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } } });
  assert.deepEqual(shownOf(named, local()).slice(1), ['server files: secret github/token as TOKEN']);
  assert.deepEqual(shownOf(named, named), []);
  const added = accessOf('LibraryAdd', 'McpServer.files', { kind: 'McpServer', name: 'files', server: named });
  assert.deepEqual(added.allows, accessOf('McpServer', 'files', named).allows);
});

test('a local server added again at another version widens by its whole new line', () => {
  const at = (version: string) => {
    const server = { ...local(), package: { registryType: 'npm', identifier: 'some-server', version } };
    return accessOf('LibraryAdd', 'McpServer.files', { kind: 'McpServer', name: 'files', server });
  };
  assert.deepEqual(widenedLines(at('1.2.3'), at('1.3.0')), at('1.3.0').allows);
});

test('words of a server that read as another line are shown as they are written', () => {
  for (const said of [': deny x', 'command rm', 'files: denies y'])
    assert.deepEqual(shownOf(local({ args: [said] })), [
      `server files runs some-server@1.2.3 start ${JSON.stringify([said])} {"LOG":"info"}`,
    ]);
});

test('a skill of the home widens, since every step is offered it, and one of the factory’s files does not', () => {
  const made = (storedIn?: string) => widenedLines(NO_ACCESS, accessOf('Skill', 'draw', { body: 'Draw.', storedIn })).length;
  assert.deepEqual([made('home'), made()], [1, 0]);
});

test('a settings file of the home taken out widens by each thing it held back; a file that holds nothing back by none', () => {
  const settings = JSON.stringify({ permissions: { allow: ['Read'], deny: ['Bash(rm *)'], ask: ['Bash(git *)'] } });
  const gone = (homeFiles: Record<string, string>) =>
    widenedLines(accessOf('Factory', 'acme', { homeFiles }), accessOf('Factory', 'acme', {}));
  assert.equal(gone({ '.claude/settings.json': settings }).length, 2);
  const held = (value: object) => gone({ '.claude/settings.json': JSON.stringify(value) });
  const turnedOff = held({ skillOverrides: { charts: 'off', tidy: 'on' } });
  assert.equal(turnedOff.length, 1);
  assert.match(turnedOff[0] ?? '', /charts/);
  assert.match(held({ permissions: { defaultMode: 'plan' } }).join(), /plan/);
  assert.deepEqual(held({ permissions: { defaultMode: 'bypassPermissions' } }), [], 'the widest mode held nothing back');
  assert.deepEqual(gone({ '.mcp.json': settings }), []);
  assert.deepEqual(gone({ '.claude/settings.json': '{' }), []);
});
