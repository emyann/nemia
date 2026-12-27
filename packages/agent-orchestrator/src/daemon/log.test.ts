/**
 * What the laws of the daemon's log (contracts/daemon-log-place.contract.ts and daemon-log-asked.contract.ts) leave to log.ts: the unit
 * read off a cgroup and how a position is spelled and read back; and the text of an entry of the journal's JSON (log.store.ts).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { daemonLogPositionOf, daemonLogPositionText, journalArgs, unitOf } from './log.ts';
import { journalEntryOf } from './log.store.ts';

const USER = '/user.slice/user-1000.slice/user@1000.service';

describe('the unit a process runs in, off its cgroup', () => {
  const rows = [
    ["a service of the user's manager", `0::${USER}/app.slice/nemia.service\n`, { name: 'nemia.service', user: true }],
    ['a service of the machine', '0::/system.slice/nemia.service\n', { name: 'nemia.service', user: false }],
    [
      'a service on a machine of several hierarchies',
      '4:memory:/x\n1:name=systemd:/system.slice/a.service\n',
      { name: 'a.service', user: false },
    ],
    ["a scope under the user's manager, which is not the manager itself", `0::${USER}/app.slice/shell.scope\n`, null],
    ["the user's manager itself", `0::${USER}\n`, null],
    ['no unit', '0::/\n', null],
  ] as const;
  for (const [what, cgroup, unit] of rows) test(what, () => assert.deepEqual(unitOf(cgroup), unit));
});

describe('a position', () => {
  const CURSOR = 's=0a1b;i=1f;b=c0de;m=2;t=5f;x=9e';
  for (const position of [
    { place: '0a1b2c3d', byte: 4096 },
    { place: '0a1b2c3d', cursor: CURSOR },
  ])
    test(`reads back as written: ${JSON.stringify(position)}`, () =>
      assert.deepEqual(daemonLogPositionOf(daemonLogPositionText(position)), position));
  const cursorText = (cursor: string) => `0a1b2c3d.${Buffer.from(cursor).toString('base64url')}`;
  for (const text of [
    'yesterday',
    '0a1b2c3d',
    '0a1b2c3d.',
    '.40',
    '0a1b2c3d.99999999999999999999',
    cursorText('--file=/etc/shadow'),
    cursorText(`${CURSOR}\n`),
  ])
    test(`REFUSED: ${text}`, () => assert.equal(daemonLogPositionOf(text), undefined));
});

test("the journal is asked for the unit's entries, back from a position or on from one", () => {
  const unit = { name: 'nemia.service', user: true };
  const back = journalArgs(unit, { back: true, cursor: 's=1' });
  assert.ok(
    ['--user-unit=nemia.service', '--reverse', '--after-cursor=s=1'].every((arg) => back.includes(arg)),
    back.join(' '),
  );
  const on = journalArgs({ ...unit, user: false }, { back: false, cursor: null });
  assert.ok(on.includes('--unit=nemia.service') && !on.includes('--reverse') && !on.some((arg) => arg.startsWith('--after-cursor')));
});

describe('the text of an entry of the journal', () => {
  const bytes = [...Buffer.from('né \x1b[1m')];
  const rows = [
    ['text', 'one', 'one'],
    ['bytes', bytes, 'né \x1b[1m'],
    ['a value left out', null, ''],
    ['several values, the first of them', ['one', 'two'], 'one'],
    ['several values of bytes', [bytes, null], 'né \x1b[1m'],
  ] as const;
  for (const [what, MESSAGE, text] of rows)
    test(what, () => assert.deepEqual(journalEntryOf(JSON.stringify({ __CURSOR: 's=1', MESSAGE })), { cursor: 's=1', text }));
  test('a line that is no entry is none', () => assert.equal(journalEntryOf('-- No entries --'), undefined));
});
