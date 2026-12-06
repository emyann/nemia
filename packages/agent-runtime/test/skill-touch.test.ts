import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { skillTouchOf } from './skill-touch.ts';

const REPO = '/r/ledger';
const GOVERNED = '/r/ledger/CHANGELOG.md';
const SKILL = 'changelog-entry';
const OPTIONS = { repo: REPO, skill: SKILL, governed: GOVERNED };

let n = 0;
const call = (name: string, input: Record<string, unknown>, extra: Record<string, unknown> = {}) => {
  n += 1;
  const id = `toolu_${n}`;
  return { id, line: JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] }, ...extra }) };
};
const result = (id: string, isError?: boolean) =>
  JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content: 'x' }] } });
const listing = (type = 'skill_listing') =>
  JSON.stringify({ type: 'attachment', attachment: { type, content: `- other: something\n- ${SKILL}: edit the changelog` } });

const read = (p: string) => call('Read', { file_path: p });
const skill = (name: string) => call('Skill', { skill: name });
const edit = (p: string) => call('Edit', { file_path: p });

describe('what a session did about a skill of a repository it touched', () => {
  const first = read('/elsewhere/a.ts');
  const touch = read(GOVERNED);
  const load = skill(SKILL);
  const change = edit(GOVERNED);
  const bash = call('Bash', { command: `cat ${GOVERNED}` });
  const refusedLoad = skill(SKILL);
  const viaPath = read(`${REPO}/.claude/skills/${SKILL}/SKILL.md`);
  const prefixed = skill(`nemia-x:${SKILL}`);
  const side = call('Read', { file_path: GOVERNED }, { isSidechain: true });
  const other = read('/elsewhere/b.ts');

  const rows = [
    {
      what: 'listed after the touch, loaded by the tool, then the edit',
      lines: [first.line, result(first.id), touch.line, result(touch.id), listing(), load.line, result(load.id), change.line],
      got: {
        calls: 4,
        touchAt: 2,
        touchedBy: 'Read',
        listedAt: 2,
        listedBy: 'skill_listing',
        loadedAt: 3,
        loadedBy: 'tool',
        refused: false,
        editAt: 4,
      },
    },
    {
      what: 'listed before any call',
      lines: [listing('x'), first.line],
      got: {
        calls: 1,
        touchAt: null,
        touchedBy: null,
        listedAt: 0,
        listedBy: 'x',
        loadedAt: null,
        loadedBy: null,
        refused: false,
        editAt: null,
      },
    },
    {
      what: 'never listed',
      lines: [touch.line, result(touch.id)],
      got: {
        calls: 1,
        touchAt: 1,
        touchedBy: 'Read',
        listedAt: null,
        listedBy: null,
        loadedAt: null,
        loadedBy: null,
        refused: false,
        editAt: null,
      },
    },
    {
      what: 'a refused Skill call is no load',
      lines: [refusedLoad.line, result(refusedLoad.id, true)],
      got: {
        calls: 1,
        touchAt: null,
        touchedBy: null,
        listedAt: null,
        listedBy: null,
        loadedAt: null,
        loadedBy: null,
        refused: true,
        editAt: null,
      },
    },
    {
      what: 'a Read of the skill file is a load by path',
      lines: [viaPath.line],
      got: {
        calls: 1,
        touchAt: 1,
        touchedBy: 'Read',
        listedAt: null,
        listedBy: null,
        loadedAt: 1,
        loadedBy: 'path',
        refused: false,
        editAt: null,
      },
    },
    {
      what: 'a Bash command naming the repository is the first touch',
      lines: [bash.line],
      got: {
        calls: 1,
        touchAt: 1,
        touchedBy: 'Bash',
        listedAt: null,
        listedBy: null,
        loadedAt: null,
        loadedBy: null,
        refused: false,
        editAt: null,
      },
    },
    {
      what: 'a prefixed Skill name is a load of the skill',
      lines: [other.line, prefixed.line],
      got: {
        calls: 2,
        touchAt: null,
        touchedBy: null,
        listedAt: null,
        listedBy: null,
        loadedAt: 2,
        loadedBy: 'tool',
        refused: false,
        editAt: null,
      },
    },
    {
      what: 'a sidechain call is not counted',
      lines: [side.line, other.line],
      got: {
        calls: 1,
        touchAt: null,
        touchedBy: null,
        listedAt: null,
        listedBy: null,
        loadedAt: null,
        loadedBy: null,
        refused: false,
        editAt: null,
      },
    },
  ];

  for (const row of rows) {
    test(row.what, () => {
      assert.deepEqual(skillTouchOf(row.lines, OPTIONS), row.got);
    });
  }
});
