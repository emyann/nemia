/**
 * The calls a try was refused, the skills it loaded and was due to load, and the rules it kept and broke (`discipline.ts`), as tables:
 * every call of every ended attempt, one per call, measured only where each ended attempt says its denials; every skill of every ended
 * attempt, measured only where each ended attempt says; the skills whose paths a try
 * touched; and a rule broken by a call the try was denied that one of its `breaks` matches, as a `disallowedTools:` rule matches a call,
 * kept otherwise, and counted on no try whose denials were not measured.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  deniedCallsOf,
  denialRowsOf,
  filesTouchedOf,
  inLoadOrder,
  ruleRowsOf,
  rulesOfTry,
  skillRowsOf,
  skillsDueOf,
  skillsLoadedOf,
  skillsOfferedOf,
} from './discipline.ts';
import type { SkillRule } from '../skills/skills.ts';

const write = { tool: 'Write', what: '/x' };
const push = { tool: 'Bash', what: 'git push' };

const DENIED: Array<{ name: string; view: Parameters<typeof deniedCallsOf>[0]; calls: unknown[] | null }> = [
  {
    name: 'every ended attempt gives each call it was denied, one per call, in order; an attempt not ended gives none',
    view: {
      state: {
        attempts: [
          { ended: 'succeeded', denials: [write] },
          { ended: 'failed', denials: [write, push] },
          { ended: null, denials: [push] },
        ],
      },
    },
    calls: [write, write, push],
  },
  {
    name: 'a denial on one end is counted, beside an end denied nothing',
    view: {
      state: {
        attempts: [
          { ended: 'failed', denials: [] },
          { ended: 'succeeded', denials: [push] },
        ],
      },
    },
    calls: [push],
  },
  {
    name: 'every end says none denied: measured, an empty list',
    view: { state: { attempts: [{ ended: 'succeeded', denials: [] }] } },
    calls: [],
  },
  { name: 'an end that does not say its denials: not measured', view: { state: { attempts: [{ ended: 'succeeded' }] } }, calls: null },
  {
    name: 'one end that does not say, beside one that does: the task is not measured',
    view: { state: { attempts: [{ ended: 'failed', denials: [push] }, { ended: 'succeeded' }] } },
    calls: null,
  },
  { name: 'no attempt ended: not measured yet', view: { state: { attempts: [{ ended: null, denials: [push] }] } }, calls: null },
  { name: 'no view', view: undefined, calls: null },
];

describe('`deniedCallsOf`: the calls a session was denied, measured only where each ended attempt says them', () => {
  for (const row of DENIED) test(row.name, () => assert.deepEqual(deniedCallsOf(row.view), row.calls));
});

const ended = (more: object = {}) => ({ ended: 'succeeded', ...more });
const viewOf = (...attempts: object[]) =>
  ({ state: { attempts } }) as Parameters<typeof filesTouchedOf>[0] & Parameters<typeof skillsLoadedOf>[0];

const LOADED: Array<{ name: string; view: Parameters<typeof skillsLoadedOf>[0]; given?: string[]; skills: string[] | null }> = [
  {
    name: 'every ended attempt gives each skill it loaded, one per load, in order; an attempt not ended gives none',
    view: viewOf({ ended: 'failed', skills: ['look'] }, ended({ skills: ['look', 'effect'] }), { ended: null, skills: ['x'] }),
    skills: ['look', 'look', 'effect'],
  },
  { name: 'a session that loaded none is a measured empty list', view: viewOf(ended({ skills: [] }), { ended: null }), skills: [] },
  {
    name: "a loaded skill is counted under the name the step's line writes it, one named with its folder too",
    view: viewOf(ended({ skills: ['y', 'look', 'other', 'y'] })),
    given: ['app:y', 'look'],
    skills: ['app:y', 'look', 'other', 'app:y'],
  },
  { name: 'one the step did not give, as loaded', view: viewOf(ended({ skills: ['y', 'look'] })), skills: ['y', 'look'] },
  {
    name: 'one end without the key: not measured, never its others alone',
    view: viewOf({ ended: 'failed', skills: ['look'] }, ended()),
    skills: null,
  },
  { name: 'no attempt ended: not measured', view: viewOf({ ended: null, skills: ['look'] }), given: ['look'], skills: null },
  { name: 'no attempt: not measured', view: viewOf(), skills: null },
  { name: 'no view: not measured', view: undefined, given: ['app:y'], skills: null },
];

const TOUCHED: Array<{ name: string; view: Parameters<typeof filesTouchedOf>[0]; files: string[] | null }> = [
  {
    name: "a task's files are each file its ended attempts touched, once, in the order first touched",
    view: viewOf(ended({ files: ['b.ts', 'a.ts'] }), ended({ files: ['a.ts', 'c.ts'] }), { ended: null, files: ['d.ts'] }),
    files: ['b.ts', 'a.ts', 'c.ts'],
  },
  { name: 'a session that touched no file', view: viewOf(ended({ files: [] })), files: [] },
  { name: 'an end that does not say its files: unmeasured', view: viewOf(ended({ files: ['a.ts'] }), ended()), files: null },
  { name: 'no attempt ended: unmeasured', view: viewOf({ ended: null, files: ['a.ts'] }), files: null },
  { name: 'no view: unmeasured', view: undefined, files: null },
  {
    name: 'a session in its workspace: a file inside is relative, one outside is left out',
    view: { state: { cwd: '/w', attempts: [ended({ files: ['a.ts', '/w/b.ts', '/elsewhere/c.ts'] })] } },
    files: ['a.ts', 'b.ts'],
  },
  {
    name: "a session started in the home, working in the workspace the filing named: the workspace's files are relative to it, the home's are left out",
    view: {
      state: {
        cwd: '/h',
        config: { env: { WF_WORKSPACE: '/w' } },
        attempts: [ended({ files: ['/w/apps/web/a.tsx', '.claude/skills/x/SKILL.md', '/elsewhere/c.ts'] })],
      },
    },
    files: ['apps/web/a.tsx'],
  },
];

describe('`skillsLoadedOf` and `filesTouchedOf`: what a session loaded and touched, measured only where every ended attempt says', () => {
  for (const row of LOADED) test(`skills: ${row.name}`, () => assert.deepEqual(skillsLoadedOf(row.view, row.given ?? []), row.skills));
  for (const row of TOUCHED) test(`files: ${row.name}`, () => assert.deepEqual(filesTouchedOf(row.view), row.files));
});

const APPLIES = [
  { skill: 'change-the-board', globs: ['apps/web/**'] },
  { skill: 'look', globs: [] },
  { skill: 'effect', globs: ['apps/api/src/**', 'packages/agent-runtime/src/**'] },
];

const DUE: Array<{ name: string; files: string[] | null; due: ReturnType<typeof skillsDueOf> }> = [
  {
    name: 'a skill that declares paths is due on a try that touched one, in the order declared; one that declares none is never due',
    files: ['apps/web/src/a.tsx', 'README.md'],
    due: [
      { skill: 'change-the-board', touched: true },
      { skill: 'effect', touched: false },
    ],
  },
  {
    name: 'a try that touched no file touched none of them',
    files: [],
    due: [
      { skill: 'change-the-board', touched: false },
      { skill: 'effect', touched: false },
    ],
  },
  {
    name: "any of a skill's paths makes it touched",
    files: ['apps/api/src/main.ts'],
    due: [
      { skill: 'change-the-board', touched: false },
      { skill: 'effect', touched: true },
    ],
  },
  { name: 'none where the files were not measured', files: null, due: null },
];

/** A try as `skillRowsOf` reads it: what it was offered, what it loaded, and what it was due, each null where unmeasured. */
type Loaded = Parameters<typeof skillRowsOf>[0][number];

const SKILL_ROWS: Array<{ name: string; tries: Loaded[]; rows: ReturnType<typeof skillRowsOf> }> = [
  {
    name: 'each skill loaded, its loads and tries, most loads first and then by name; no path declared is touched null, none offered measured null',
    tries: [
      { offered: null, skills: ['look', 'write-a-spec', 'effect'], due: null },
      { offered: null, skills: ['write-a-spec'], due: null },
      { offered: null, skills: null, due: null },
    ],
    rows: [
      { skill: 'write-a-spec', count: 2, tries: 2, offered: null, touched: null, loadedWhenTouched: null },
      { skill: 'effect', count: 1, tries: 1, offered: null, touched: null, loadedWhenTouched: null },
      { skill: 'look', count: 1, tries: 1, offered: null, touched: null, loadedWhenTouched: null },
    ],
  },
  {
    name: 'the tries that touched its paths, and how many of them loaded it, over the tries whose files were measured',
    tries: [
      { offered: null, skills: [], due: [{ skill: 'b', touched: true }] },
      { offered: null, skills: ['b', 'c'], due: [{ skill: 'b', touched: true }] },
      { offered: null, skills: ['b'], due: null },
      { offered: null, skills: [], due: [{ skill: 'b', touched: false }] },
    ],
    rows: [
      { skill: 'b', count: 2, tries: 2, offered: null, touched: 2, loadedWhenTouched: 1 },
      { skill: 'c', count: 1, tries: 1, offered: null, touched: null, loadedWhenTouched: null },
    ],
  },
  {
    name: 'a skill touched and never loaded has a row of its own',
    tries: [{ offered: null, skills: [], due: [{ skill: 'look', touched: true }] }],
    rows: [{ skill: 'look', count: 0, tries: 0, offered: null, touched: 1, loadedWhenTouched: 0 }],
  },
  {
    name: 'a skill offered and never loaded has a row with no load, and the tries offered it are counted where any try measured its offer',
    tries: [
      { offered: ['look', 'react-aria'], skills: ['look'], due: null },
      { offered: ['look'], skills: [], due: null },
      { offered: null, skills: ['look'], due: null },
    ],
    rows: [
      { skill: 'look', count: 2, tries: 2, offered: 2, touched: null, loadedWhenTouched: null },
      { skill: 'react-aria', count: 0, tries: 0, offered: 1, touched: null, loadedWhenTouched: null },
    ],
  },
  {
    name: 'one declared and neither touched nor loaded nor offered has none',
    tries: [{ offered: null, skills: [], due: [{ skill: 'look', touched: false }] }],
    rows: [],
  },
];

describe('`skillsDueOf` and `skillRowsOf`: the skills a try was due to load by the paths it touched, and their rows over a set of tries', () => {
  for (const row of DUE) test(`due: ${row.name}`, () => assert.deepEqual(skillsDueOf(row.files, APPLIES), row.due));
  for (const row of SKILL_ROWS) test(`rows: ${row.name}`, () => assert.deepEqual(inLoadOrder(skillRowsOf(row.tries)), row.rows));
});

const readWithRead: SkillRule = { id: 'read-with-read', says: 'Read a file with Read', breaks: ['Bash(cat:*)', 'Bash(head:*)'] };
const noPush: SkillRule = { id: 'no-push', says: 'Never push', breaks: ['Bash(git:*)'] };
const declared = new Map([['write-a-spec', [readWithRead, noPush]]]);
const declaredTwo = new Map([
  ['b-skill', [{ id: 'z', says: 'z', breaks: ['Bash(cat:*)'] }]],
  ['a-skill', [{ id: 'y', says: 'y', breaks: ['Bash(rm:*)'] }]],
]);

/** Whether the one rule `breaks` is broken by a try denied `call`. */
const broken = (call: string, breaks: string[]) => rulesOfTry([call], new Map([['s', [{ id: 'r', says: 'x', breaks }]]]))?.[0].broken;

const RULES: Array<{ name: string; check: () => void }> = [
  {
    name: 'a denied call that a rule breaks on breaks that rule, each call that did named; every other rule is kept',
    check: () =>
      assert.deepEqual(rulesOfTry(['Bash(cat)', 'Bash(npm)', 'Bash(cat)'], declared), [
        { skill: 'write-a-spec', rule: 'read-with-read', says: 'Read a file with Read', broken: true, by: ['Bash(cat)', 'Bash(cat)'] },
        { skill: 'write-a-spec', rule: 'no-push', says: 'Never push', broken: false, by: [] },
      ]),
  },
  {
    name: 'a command by its first word: another that starts with the same letters is no match',
    check: () => assert.equal(broken('Bash(cats)', ['Bash(cat:*)']), false),
  },
  { name: 'a path under a pattern matches', check: () => assert.equal(broken('Read(/etc/passwd)', ['Read(//etc/**)']), true) },
  { name: 'a path outside the pattern does not', check: () => assert.equal(broken('Read(/srv/x)', ['Read(//etc/**)']), false) },
  { name: 'a write is matched against an Edit rule', check: () => assert.equal(broken('Write(/x/y)', ['Edit(//x/**)']), true) },
  { name: 'a bare tool matches its name', check: () => assert.equal(broken('WebFetch', ['WebFetch']), true) },
  { name: 'a try whose denials were not measured keeps and breaks nothing', check: () => assert.equal(rulesOfTry(null, declared), null) },
  {
    name: 'one denied nothing keeps every rule',
    check: () =>
      assert.deepEqual(
        rulesOfTry([], declared)?.map((r) => [r.rule, r.broken]),
        [
          ['read-with-read', false],
          ['no-push', false],
        ],
      ),
  },
  { name: 'a step given no skill that declares a rule has none', check: () => assert.deepEqual(rulesOfTry(['Bash(cat)'], new Map()), []) },
  {
    name: 'the rows total each skill and rule over the measured tries, most broken first, then by skill and rule',
    check: () =>
      assert.deepEqual(
        ruleRowsOf([
          { rules: rulesOfTry(['Bash(rm)'], declaredTwo) },
          { rules: rulesOfTry(['Bash(rm)', 'Bash(cat)'], declaredTwo) },
          { rules: rulesOfTry([], declaredTwo) },
          { rules: null },
        ]),
        [
          { skill: 'a-skill', rule: 'y', says: 'y', kept: 1, broken: 2 },
          { skill: 'b-skill', rule: 'z', says: 'z', kept: 2, broken: 1 },
        ],
      ),
  },
  {
    name: 'the most broken first, before the name of its skill',
    check: () =>
      assert.deepEqual(
        ruleRowsOf([{ rules: rulesOfTry(['Bash(cat)'], declaredTwo) }]).map((r) => [r.skill, r.broken]),
        [
          ['b-skill', 1],
          ['a-skill', 0],
        ],
      ),
  },
  {
    name: 'as broken as each other, by skill: the declaration lists b-skill first',
    check: () =>
      assert.deepEqual(
        ruleRowsOf([{ rules: rulesOfTry([], declaredTwo) }]).map((r) => r.skill),
        ['a-skill', 'b-skill'],
      ),
  },
  {
    name: 'by rule within a skill, whatever order the file has',
    check: () => {
      for (const order of [
        [noPush, readWithRead],
        [readWithRead, noPush],
      ])
        assert.deepEqual(
          ruleRowsOf([{ rules: rulesOfTry([], new Map([['s', order]])) }]).map((r) => r.rule),
          ['no-push', 'read-with-read'],
        );
    },
  },
  {
    name: 'nothing measured or declared is no row, never a row of zeros',
    check: () => assert.deepEqual(ruleRowsOf([{ rules: null }, { rules: [] }]), []),
  },
];

describe('`rulesOfTry` and `ruleRowsOf`: a rule broken by a denied call as a fence matches it, kept otherwise, totalled over measured tries', () => {
  for (const row of RULES) test(row.name, row.check);
});

describe('`skillsOfferedOf` reads the skills a task was filed with, as the step writes them', () => {
  const viewOf = (enabledSkills: string[] | 'default') => ({ state: { config: { enabledSkills } } });
  test("a plugin's prefix is taken off and the step's written name given back; a home skill keeps its bare name; each once", () => {
    assert.deepEqual(
      skillsOfferedOf(viewOf(['nemia-implementer:write-a-spec', 'nemia-implementer:look', 'a-home-skill', 'look']), [
        'app:look',
        'write-a-spec',
      ]),
      ['write-a-spec', 'app:look', 'a-home-skill'],
    );
  });
  test("a harness's own set, no list and no view are not measured", () => {
    assert.equal(skillsOfferedOf(viewOf('default'), []), null);
    assert.equal(skillsOfferedOf({ state: {} }, []), null);
    assert.equal(skillsOfferedOf(undefined, []), null);
  });
  test('a closed list that names none is measured: []', () => assert.deepEqual(skillsOfferedOf(viewOf([]), []), []));
});

describe('`denialRowsOf` counts each refused call, the runs it came back in and its most frequent commands', () => {
  test('runs are distinct, calls are most refused first, and a call keeps its three most frequent commands', () => {
    const tries = [
      {
        run: 'a',
        denied: ['Bash(cd)', 'Bash(cd)', 'Write(/x)'],
        deniedCommands: [
          { call: 'Bash(cd)', command: 'cd /r' },
          { call: 'Bash(cd)', command: 'cd /r' },
        ],
      },
      { run: 'b', denied: ['Bash(cd)'], deniedCommands: [{ call: 'Bash(cd)', command: 'cd /q' }] },
      {
        run: 'c',
        denied: ['Bash(cd)'],
        deniedCommands: [
          { call: 'Bash(cd)', command: 'cd /p' },
          { call: 'Bash(cd)', command: 'cd /o' },
        ],
      },
      { run: 'd', denied: null, deniedCommands: null },
    ];
    const [cd, write] = denialRowsOf(tries);
    assert.deepEqual([cd?.call, cd?.count, cd?.runs], ['Bash(cd)', 4, 3]);
    assert.deepEqual(cd?.commands, [
      { command: 'cd /r', count: 2, runs: 1 },
      { command: 'cd /o', count: 1, runs: 1 },
      { command: 'cd /p', count: 1, runs: 1 },
    ]);
    assert.deepEqual(write, { call: 'Write(/x)', count: 1, runs: 1, commands: [] });
  });
});
