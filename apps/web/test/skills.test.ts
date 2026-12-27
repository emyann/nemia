/**
 * The skills on the board (src/lib/skills.ts): the places and a turn's cost, the skills an agent gives and where each is found, what the
 * picker offers, and a skill's form filled, sent and followed.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { GivenSkill } from '../src/lib/api/library.ts';
import type { SkillDetail, SkillPlace, SkillRow } from '../src/lib/api/skills.ts';
import {
  costWords,
  draftOfForm,
  drawnSkill,
  EMPTY_SKILL_FORM,
  givenRows,
  listedNamesOf,
  oneLineOf,
  preloadWords,
  reachWords,
  skillEdited,
  skillFormOf,
  withSkillsLine,
} from '../src/lib/skills.ts';

const row = (fields: Partial<SkillRow> = {}) =>
  ({
    name: 'write-a-note',
    from: 'user',
    dir: '/store/workflows/skills/write-a-note',
    entry: { id: 'write-a-note', name: 'Write a note', description: 'Writes the notes of a change.', tags: ['note'] },
    error: null,
    preload: false,
    cost: { preload: false, listed: 10, body: 200, perTurn: 10 },
    usedBy: [],
    found: null,
    ...fields,
  }) satisfies SkillRow;

const places = (yours: SkillRow[], repo: SkillRow[] = [], builtin: SkillRow[] = []) =>
  [
    { from: 'user', dir: '/store/workflows/skills', skills: yours },
    { from: 'repo', dir: '/repo/.claude/skills', skills: repo },
    { from: 'builtin', dir: '/hkb/workflows/skills', skills: builtin },
  ] satisfies SkillPlace[];

const detail = (fields: Partial<SkillDetail> = {}) =>
  ({
    skill: row(),
    version: 'v1',
    draft: {
      name: 'write-a-note',
      title: 'Write a note',
      description: 'Writes the notes of a change.',
      tags: ['note', 'docs'],
      examples: null,
      preload: false,
      body: 'Write it.\n',
    },
    body: 'Write it.\n',
    source: 'Write it.\n',
    users: [],
    copyHint: null,
    installed: null,
    ...fields,
  }) satisfies SkillDetail;

describe('givenRows, costWords, reachWords: skills listed, given, offered, and what a change reaches', () => {
  test("a turn's cost is said in words: named, its listing and the body only when loaded; preloaded, all of it every turn", () => {
    assert.equal(costWords({ preload: false, listed: 12, body: 1500, perTurn: 12 }), 'about 12 tokens a turn, 1,500 more when loaded');
    assert.equal(costWords({ preload: true, listed: 12, body: 1500, perTurn: 1512 }), 'loaded every turn — about 1,512 tokens (cached)');
  });
  test('a skill named with its folder, which no place lists, keeps its read row whole: where it was found, and never said missing', () => {
    const read: GivenSkill[] = [
      {
        name: 'apps/site:lay-out',
        from: 'repo',
        foundIn: 'apps/site/.claude/skills/lay-out',
        entry: null,
        error: null,
        preload: false,
        cost: null,
      },
    ];
    const rows = givenRows(['write-a-note', 'apps/site:lay-out'], read, places([row()]));
    assert.deepEqual(
      rows.map((r) => [r.name, r.from, r.foundIn, r.error]),
      [
        ['write-a-note', 'user', null, null],
        ['apps/site:lay-out', 'repo', 'apps/site/.claude/skills/lay-out', null],
      ],
    );
  });
  test('a skill the form gives is shown where an agent of yours finds it now, else as the agent was read, else said missing once the list is read', () => {
    const read: GivenSkill[] = [{ name: 'old', from: 'repo', foundIn: null, entry: null, error: 'as read', preload: false, cost: null }];
    const builtin = row({ name: 'ship-it', from: 'builtin' });
    const rows = givenRows(['write-a-note', 'old', 'ship-it'], read, places([row()], [], [builtin]));
    assert.deepEqual(
      rows.map((r) => [r.name, r.from]),
      [
        ['write-a-note', 'user'],
        ['old', 'repo'],
        ['ship-it', 'builtin'],
      ],
      'a builtin skill is found by name, last',
    );
    assert.equal(rows[1].error, 'as read');
    assert.equal(rows[2].error, null);
    const missing = givenRows(['nowhere'], [], places([row()], [], [builtin]));
    assert.deepEqual([missing[0].from, missing[0].error !== null], [null, true], 'a name in no place is said missing');
    const both = givenRows(['ship-it'], [], places([row({ name: 'ship-it' })], [], [builtin]));
    assert.equal(both[0].from, 'user', 'your library comes before Nemia');
    const copied = givenRows(
      ['gone'],
      [{ name: 'gone', from: null, foundIn: null, entry: null, error: 'No skills folder has `gone`', preload: false, cost: null }],
      places([row({ name: 'gone' })]),
    );
    assert.deepEqual(
      [copied[0].from, copied[0].error],
      ['user', null],
      'the list read again after a copy has the skill in your library: what it says now wins over the agent that was read missing it',
    );
    assert.deepEqual(
      givenRows(['typed'], [], undefined).map((r) => [r.from, r.error]),
      [[null, null]],
      'before the list is read a new name is not called missing',
    );
  });
  test('a change is said to reach every agent that gives the skill, by name, or none', () => {
    assert.equal(reachWords([]), 'No agent gives it.');
    assert.equal(
      reachWords([
        { from: 'user', name: 'coder' },
        { from: 'repo', name: 'reviewer' },
      ]),
      'Changes reach coder, reviewer (this repository) from their next run.',
    );
  });
});

describe("skillFormOf, draftOfForm, skillEdited, preloadWords, drawnSkill: a skill's form, filled, sent and followed", () => {
  test("a skill's form is filled from its draft as written, and a skill that does not read keeps its name and instructions", () => {
    assert.deepEqual(skillFormOf(detail()), {
      name: 'write-a-note',
      title: 'Write a note',
      description: 'Writes the notes of a change.',
      tags: 'note\ndocs',
      examples: '',
      body: 'Write it.\n',
    });
    assert.deepEqual(skillFormOf(detail({ draft: null, body: 'Mend me.\n' })), {
      ...EMPTY_SKILL_FORM,
      name: 'write-a-note',
      body: 'Mend me.\n',
    });
  });
  test('the form sends a blank title, tags or examples as none, one tag a line, and leaves the switch to the switch', () => {
    const draft = draftOfForm({
      name: ' a-skill ',
      title: '  ',
      description: ' Does a thing. ',
      tags: 'one\n\n  two  \n',
      examples: '\n',
      body: 'Do it.\n',
    });
    assert.deepEqual(draft, {
      name: 'a-skill',
      title: null,
      description: 'Does a thing.',
      tags: ['one', 'two'],
      examples: null,
      body: 'Do it.\n',
    });
    assert.equal('preload' in draft, false);
  });
  test('a form is edited when what it would write differs, not when only its blank lines do', () => {
    const was = skillFormOf(detail());
    assert.equal(skillEdited({ ...was, tags: 'note\n\ndocs\n' }, was), false);
    assert.equal(skillEdited({ ...was, tags: 'note' }, was), true);
    assert.equal(skillEdited({ ...was, body: 'Write it well.\n' }, was), true);
  });
  test('the switch says what the other position would carry: on, the body every turn at four characters a token, cached', () => {
    assert.equal(preloadWords({ preload: false, listed: 12, body: 1500, perTurn: 12 }), 'On: about 1,500 more tokens a turn, cached.');
    assert.equal(preloadWords({ preload: true, listed: 12, body: 1500, perTurn: 1512 }), 'Off: loaded only when needed.');
  });
  test('the form follows the file read again while it holds nothing unsaved, and holds what it was drawn from while it does', () => {
    const was = detail();
    const now = detail({ version: 'v2', body: 'Changed by hand.\n' });
    assert.equal(drawnSkill(was, now, false), now, 'nothing unsaved: the form is drawn again from the file');
    assert.equal(drawnSkill(was, now, true), was, 'unsaved words: the form keeps them, and the page says the file moved');
    const same = detail();
    assert.equal(drawnSkill(was, same, true), same, 'the same version read again is the read, unsaved words or not');
    const other = detail({ skill: row({ name: 'other', dir: '/store/workflows/skills/other' }), version: 'v9' });
    assert.equal(drawnSkill(was, other, true), other, 'another skill is never held for this one');
  });
});

test('a description is made one line with no closing period, which lineOf is proved over: breaks and runs of spaces are one space', () => {
  assert.equal(oneLineOf('Writes the notes\n  of a change.\r\n'), 'Writes the notes of a change');
  assert.equal(oneLineOf('Use when a decision is open...'), 'Use when a decision is open');
  assert.equal(oneLineOf(' \n. '), null, 'nothing left is none');
  assert.equal(oneLineOf(null), null);
});

test('a missing row is offered by the Add box, and a found one, or one adding does not mend, is held as listed', () => {
  assert.deepEqual(
    listedNamesOf([
      { name: 'tidy', missing: false, workflowOnly: false },
      { name: 'gone', missing: true, workflowOnly: false },
      { name: 'read-the-stats', missing: true, workflowOnly: true },
    ]),
    ['tidy', 'read-the-stats'],
  );
});

describe("a step's skills: line", () => {
  const file = (line: string) =>
    `---\n# who builds it\nagent: grace   # the builder\n${line}effort: high\n---\n\nskills: are named above.\n---\n`;
  const rows: readonly [string, string, string, boolean, string][] = [
    ['a second skill joins the line', file('skills: look\n'), 'browse', true, file('skills: look, browse\n')],
    ['a comment beside the line stays', file('skills: look   # eyes\n'), 'browse', true, file('skills: look, browse   # eyes\n')],
    ['a bracketed list stays bracketed', file('skills: [look, "effect"]\n'), 'browse', true, file('skills: [look, effect, browse]\n')],
    ['a comment on an empty line stays a comment', file('skills: # none yet\n'), 'browse', true, file('skills: browse # none yet\n')],
    ['a value quoted whole stays quoted', file('skills: "look, effect"\n'), 'browse', true, file('skills: "look, effect, browse"\n')],
    ['one name in quotes is one', file("skills: 'look'\n"), 'look', true, file("skills: 'look'\n")],
    ['the name with its volume is written so', file('skills: look\n'), 'browse@web', true, file('skills: look, browse@web\n')],
    ['a name with its volume is the skill', file('skills: look@web\n'), 'look', true, file('skills: look@web\n')],
    ['and is taken back with it', file('skills: look@web, browse\n'), 'look', false, file('skills: browse\n')],
    ['an empty line is filled', file('skills:\n'), 'browse', true, file('skills: browse\n')],
    ['one of two is taken back', file('skills: look, browse\n'), 'look', false, file('skills: browse\n')],
    ['the last one takes its line out', file('skills: browse\n'), 'browse', false, file('')],
    ['a name already there changes nothing', file('skills:  look,browse\n'), 'look', true, file('skills:  look,browse\n')],
    ['a name not there takes nothing back', file(''), 'look', false, file('')],
    ['a name inside another is not it', file('skills: look-again\n'), 'look', true, file('skills: look-again, look\n')],
    [
      'with no line, one is written last',
      '---\nagent: grace\n---\nBuild.\n',
      'look',
      true,
      '---\nagent: grace\nskills: look\n---\nBuild.\n',
    ],
    ['line ends are kept', '---\r\nagent: a\r\n---\r\nB\r\n', 'look', true, '---\r\nagent: a\r\nskills: look\r\n---\r\nB\r\n'],
    ['a file with nothing below it', '---\nskills: a\n---', 'look', true, '---\nskills: a, look\n---'],
  ];
  test.each(rows)('%s', (_, text, skill, given, wanted) => assert.equal(withSkillsLine(text, skill, given), wanted));

  test.each([
    ['a list below its key', file('skills:\n  - look\n')],
    ['a list below its key, not indented', file('skills:\n- look\n')],
    ['brackets over two lines', file('skills: [look,\n  effect]\n')],
    ['no frontmatter', 'Build.\n'],
    ['two rules lower down are no frontmatter', 'Build.\n---\nagent: a\n---\n'],
  ])('refused: %s', (_, text) => assert.throws(() => withSkillsLine(text, 'browse', true)));
});
