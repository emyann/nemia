/**
 * The Skill door's contract (`SkillDoor`, `src/skills/skill-door.store.ts`), as walks (`door-walks.ts`): every method's rows, run on the
 * files by `src/skills/skill-door.store.test.ts` and on the memory stand-in by `src/skills/skill-memory.store.test.ts`. A skill written is
 * listed, there at a version, read back as its card entry and its text, found before a builtin skill of its name, changed at its
 * version — whole, or its `preload:` alone — and copied whole into the library; its other text files (`others`) read back at any depth,
 * replaced whole by a write that gives them, and left by one that gives none; and the write check: a stale version, a new skill at a
 * name taken, a name that is no skill's, a version of one gone, no description and one with a line break, a file at a path out of the
 * skill or given twice, a copy onto a name taken and of a skill the source has not, are each refused with nothing written.
 *
 * Each walk is on a side of its own: a fresh store, or a fresh stand-in. A skill planted outside the store's library — a repository's two
 * places, a source to copy from — is written there with `{ anywhere: true }`, as the copy of an agent writes. A link, the staged copy and
 * the default door's root are the files' alone: `skill-door.store.test.ts` holds them.
 */
import path from 'node:path';
import type { DoorSide, DoorWalk } from './door-walks.ts';
import { act, done, refusal } from './door-walks.ts';
import type { SkillDoorShape } from '../src/skills/skill-door.store.ts';
import { SkillName } from '../src/agents/agents.model.ts';
import { renderSkill, type SkillDraft } from '../src/skills/index.ts';
import type { SkillChange } from '../src/skills/skills.store.ts';
import { BUILTIN_SKILLS } from '../src/skills/read.store.ts';
import { WorkflowError } from '../src/step/step.ts';

type Walk = DoorWalk<SkillDoorShape>;
type Side = DoorSide<SkillDoorShape>;

/** A skill drafted as the board's form sends one: `tidy-notes` unless named, with a description and instructions. */
export const aSkill = (name = 'tidy-notes', more: Partial<SkillDraft> = {}) =>
  ({
    name,
    title: 'Tidy notes',
    description: 'Rewrites a folder of notes, one fact a line.',
    tags: ['notes'],
    body: '# Tidy notes\n\nRead each note, then write it again.',
    ...more,
  }) satisfies SkillDraft;

/** The store's library on a side: `<root>/workflows/skills`, where a skill of yours is written. */
const libraryOn = ({ root }: Side) => `${root}/workflows/skills`;

/** `name`, as the door takes it. */
const named = (name: string) => SkillName.read(name) satisfies SkillName;

/** A skill's other text files, as a write gives them: one two folders down, one beside its SKILL.md. */
const OTHERS = [
  { path: 'notes/deep/how.md', text: 'One fact a line.\n' },
  { path: 'run.sh', text: 'echo ok\n' },
];

/** `draft` made in the library of a side (or in `at`, anywhere), at the version its write answered. */
const made = (side: Side, draft: SkillChange & SkillDraft = aSkill(), at = libraryOn(side)) =>
  done(side.door.skills.write(named(draft.name), draft, undefined, at, { anywhere: at !== libraryOn(side) })).version;

/** What a refused act leaves of the library: the skills it holds. */
const left = (side: Side) => done(side.door.skills.list(libraryOn(side))) satisfies readonly string[];

/** The other text files of the skill `name` of the library on a side. */
const othersOf = (side: Side, name = 'tidy-notes') => done(side.door.skills.others(named(name), libraryOn(side)));

/** What a refused write of `draft` (`version`, none for a new one) answers, and what it leaves of the library. */
const refusedWrite = (side: Side, draft: SkillChange, version?: string) => ({
  write: act(side.door.skills.write(named(draft.name), draft, version, libraryOn(side))),
  left: left(side),
});

/** A found skill as a walk compares it: its folder, or `refused` for a name the package refuses to choose for. */
const shown = (at: string | WorkflowError | undefined) => (at instanceof WorkflowError ? { refused: at._tag } : at) satisfies unknown;

/** What the store's own lookup finds, a workflow of yours being started: `<root>/workflows/dev`, the store its home. */
const foundOn = (side: Side) => done(side.door.skills.found({ dir: `${side.root}/workflows/dev`, places: { home: side.root } }));

/** A source to copy from on a side, outside the store's library: `<root>/source/skills`, holding `tidy-notes`. */
const sourceOn = (side: Side) => {
  const at = `${side.root}/source/skills`;
  made(side, aSkill(), at);
  return at;
};

export const SKILL_WALKS: Readonly<Record<string, readonly Walk[]>> = {
  'skills.found': [
    {
      name: 'a name none holds is none, where every root was looked in, and the builtin skills last',
      walk: (side) => {
        const found = foundOn(side);
        return { nothing: shown(found.at.get('nothing')), looked: found.looked };
      },
      says: {
        nothing: undefined,
        looked: ['<root>/workflows/skills', BUILTIN_SKILLS],
      },
    },
    {
      name: 'a builtin skill of Nemia no root holds, found last; a skill of yours of its name comes first',
      walk: (side) => {
        const builtin = shown(foundOn(side).at.get('grilling'));
        made(side, aSkill('grilling'));
        return { builtin, yours: shown(foundOn(side).at.get('grilling')) };
      },
      says: { builtin: path.join(BUILTIN_SKILLS, 'grilling'), yours: '<root>/workflows/skills/grilling' },
    },
    {
      name: 'REFUSED: a name in both places of one repository is refused, never chosen',
      walk: (side) => {
        const repo = `${side.root}/repo`;
        made(side, aSkill(), `${repo}/workflows/skills`);
        made(side, aSkill(), `${repo}/.claude/skills`);
        const found = done(side.door.skills.found({ dir: `${repo}/workflows/dev`, places: { repo } }));
        return shown(found.at.get('tidy-notes'));
      },
      says: { refused: 'Invalid' },
    },
  ],
  'skills.list': [
    { name: 'none in an empty store', walk: (side) => left(side), says: [] },
    {
      name: 'each written, by name, sorted',
      walk: (side) => {
        made(side, aSkill('zeta'));
        made(side, aSkill('alpha'));
        return left(side);
      },
      says: ['alpha', 'zeta'],
    },
    {
      name: 'REFUSED: a holder that is no whole path is Invalid',
      walk: (side) => act(side.door.skills.list('workflows/skills')),
      says: { refused: 'Invalid' },
    },
  ],
  'skills.read': [
    {
      name: 'its card entry, its cost, its text as written, at the version it is there at',
      walk: (side) => {
        made(side);
        const { entry, error, preload, cost, text, version } = done(side.door.skills.read(named('tidy-notes'), libraryOn(side)));
        const there = done(side.door.skills.there(named('tidy-notes'), libraryOn(side)));
        return { entry, error, preload, listed: (cost?.listed ?? 0) > 0, text, at: there.kind === 'held' && there.version === version };
      },
      says: {
        entry: { id: 'tidy-notes', name: 'Tidy notes', description: 'Rewrites a folder of notes, one fact a line.', tags: ['notes'] },
        error: null,
        preload: false,
        listed: true,
        text: renderSkill(aSkill()),
        at: true,
      },
    },
    {
      name: 'none there: no entry, no cost, no text nor version, and why',
      walk: (side) => {
        const { entry, error, cost, text, version } = done(side.door.skills.read(named('tidy-notes'), libraryOn(side)));
        return { entry, said: error !== null, cost, text, version };
      },
      says: { entry: null, said: true, cost: null, text: '', version: null },
    },
  ],
  'skills.there': [
    {
      name: 'nothing before it is written',
      walk: (side) => done(side.door.skills.there(named('tidy-notes'), libraryOn(side))),
      says: { kind: 'none' },
    },
    {
      name: 'held at the version its write answered',
      walk: (side) => {
        const version = made(side);
        const there = done(side.door.skills.there(named('tidy-notes'), libraryOn(side)));
        return there.kind === 'held' && there.version === version;
      },
      says: true,
    },
  ],
  'skills.write': [
    {
      name: 'a new skill: made, its SKILL.md as rendered',
      walk: (side) => {
        const { dir, name, written } = done(side.door.skills.write(named('tidy-notes'), aSkill(), undefined, libraryOn(side)));
        return { dir, name, written, text: done(side.door.skills.read(named('tidy-notes'), libraryOn(side))).text };
      },
      says: { dir: '<root>/workflows/skills/tidy-notes', name: 'tidy-notes', written: ['SKILL.md'], text: renderSkill(aSkill()) },
    },
    {
      name: 'changed at its version: its text and its version move',
      walk: (side) => {
        const version = made(side);
        const changed = done(
          side.door.skills.write(named('tidy-notes'), aSkill('tidy-notes', { body: 'New body.' }), version, libraryOn(side)),
        );
        return {
          moved: changed.version !== version,
          text: done(side.door.skills.read(named('tidy-notes'), libraryOn(side))).text,
        };
      },
      says: { moved: true, text: renderSkill(aSkill('tidy-notes', { body: 'New body.' })) },
    },
    {
      name: 'a change of its preload: alone, at its version: that one line written, and read',
      walk: (side) => {
        const version = made(side);
        done(side.door.skills.write(named('tidy-notes'), { name: 'tidy-notes', preload: true }, version, libraryOn(side)));
        const { preload, text } = done(side.door.skills.read(named('tidy-notes'), libraryOn(side)));
        return { preload, text };
      },
      says: { preload: true, text: renderSkill(aSkill('tidy-notes', { preload: true })) },
    },
    {
      name: 'REFUSED: at a version it moved on from is a Conflict, the skill as it was',
      walk: (side) => {
        const version = made(side);
        const now = done(side.door.skills.write(named('tidy-notes'), aSkill('tidy-notes', { body: 'Second.' }), version, libraryOn(side)));
        const write = refusal(
          side.door.skills.write(named('tidy-notes'), aSkill('tidy-notes', { body: 'Lost.' }), version, libraryOn(side)),
        );
        const kept = done(side.door.skills.there(named('tidy-notes'), libraryOn(side)));
        return { write, kept: kept.kind === 'held' && kept.version === now.version };
      },
      says: { write: { refused: 'Conflict', details: { kind: 'Skill', name: 'tidy-notes' } }, kept: true },
    },
    {
      name: 'REFUSED: a new skill at a name taken is AlreadyExists, the skill as it was',
      walk: (side) => {
        made(side);
        return {
          write: refusal(side.door.skills.write(named('tidy-notes'), aSkill('tidy-notes', { body: 'Other.' }), undefined, libraryOn(side))),
          text: done(side.door.skills.read(named('tidy-notes'), libraryOn(side))).text,
        };
      },
      says: { write: { refused: 'AlreadyExists', details: { kind: 'Skill', name: 'tidy-notes' } }, text: renderSkill(aSkill()) },
    },
    {
      name: 'REFUSED: a name that is no skill’s is Invalid, nothing written',
      walk: (side) => ['../escape', 'Upper', 'two words', ''].map((name) => refusedWrite(side, aSkill(name))),
      says: ['../escape', 'Upper', 'two words', ''].map(() => ({ write: { refused: 'Invalid' }, left: [] })),
    },
    {
      name: 'REFUSED: given a version of one gone, NotFound, nothing written',
      walk: (side) => refusedWrite(side, aSkill(), 'v1'),
      says: { write: { refused: 'NotFound' }, left: [] },
    },
    {
      name: 'REFUSED: no description is Invalid, nothing written',
      walk: (side) => [
        refusedWrite(side, aSkill('tidy-notes', { description: null })),
        refusedWrite(side, aSkill('tidy-notes', { description: '  ' })),
      ],
      says: [
        { write: { refused: 'Invalid' }, left: [] },
        { write: { refused: 'Invalid' }, left: [] },
      ],
    },
    {
      name: 'REFUSED: a description with a line break is Invalid, nothing written',
      walk: (side) => refusedWrite(side, aSkill('tidy-notes', { description: 'one\npreload: true' })),
      says: { write: { refused: 'Invalid' }, left: [] },
    },
    {
      name: 'REFUSED: a file at a path out of the skill — climbing out, absolute, empty — its SKILL.md, or one given twice, Invalid, nothing written',
      walk: (side) =>
        [
          [{ path: '../escape.md', text: 'x' }],
          [{ path: 'notes/../../escape.md', text: 'x' }],
          [{ path: '/etc/escape.md', text: 'x' }],
          [{ path: '', text: 'x' }],
          [{ path: 'notes//how.md', text: 'x' }],
          [{ path: 'SKILL.md', text: 'x' }],
          [
            { path: 'run.sh', text: 'a' },
            { path: 'run.sh', text: 'b' },
          ],
        ].map((files) => refusedWrite(side, { ...aSkill(), files })),
      says: Array.from({ length: 7 }, () => ({ write: { refused: 'Invalid' }, left: [] })),
    },
    {
      name: 'REFUSED: a change giving a file out of the skill, Invalid, its files as they were',
      walk: (side) => {
        const version = made(side, { ...aSkill(), files: OTHERS });
        const files = [{ path: '../escape.md', text: 'x' }];
        return {
          write: act(side.door.skills.write(named('tidy-notes'), { ...aSkill(), files }, version, libraryOn(side))),
          others: othersOf(side),
        };
      },
      says: { write: { refused: 'Invalid' }, others: OTHERS },
    },
    {
      name: 'REFUSED: a change of preload: alone where no skill is, Invalid, nothing written',
      walk: (side) => ({
        write: act(side.door.skills.write(named('tidy-notes'), { name: 'tidy-notes', preload: true }, undefined, libraryOn(side))),
        left: left(side),
      }),
      says: { write: { refused: 'Invalid' }, left: [] },
    },
    {
      name: 'REFUSED: into a folder that is no skills/ beside the workflows, Invalid, nothing written',
      walk: (side) => ({
        write: act(side.door.skills.write(named('tidy-notes'), aSkill(), undefined, `${side.root}/workflows/elsewhere`)),
        there: done(side.door.skills.there(named('tidy-notes'), `${side.root}/workflows/elsewhere`)),
      }),
      says: { write: { refused: 'Invalid' }, there: { kind: 'none' } },
    },
  ],
  'skills.others': [
    {
      name: 'none for a skill written with no other file, and none where no skill is',
      walk: (side) => {
        const none = othersOf(side);
        made(side);
        return { none, made: othersOf(side) };
      },
      says: { none: [], made: [] },
    },
    {
      name: 'a skill made with its other files: each read back by its path in the folder, at any depth, sorted',
      walk: (side) => {
        made(side, { ...aSkill(), files: [...OTHERS].reverse() });
        return othersOf(side);
      },
      says: OTHERS,
    },
    {
      name: 'changed giving its files: the set replaced whole, one left out gone, the version moved by the files alone',
      walk: (side) => {
        const version = made(side, { ...aSkill(), files: OTHERS });
        const files = [
          { path: 'run.sh', text: 'echo two\n' },
          { path: 'ref/new.md', text: 'New.\n' },
        ];
        const changed = done(side.door.skills.write(named('tidy-notes'), { ...aSkill(), files }, version, libraryOn(side)));
        return { others: othersOf(side), moved: changed.version !== version };
      },
      says: {
        others: [
          { path: 'ref/new.md', text: 'New.\n' },
          { path: 'run.sh', text: 'echo two\n' },
        ],
        moved: true,
      },
    },
    {
      name: 'changed giving no files, whole or its preload: alone: its files left as they are',
      walk: (side) => {
        const version = made(side, { ...aSkill(), files: OTHERS });
        const whole = done(side.door.skills.write(named('tidy-notes'), aSkill('tidy-notes', { body: 'New.' }), version, libraryOn(side)));
        done(side.door.skills.write(named('tidy-notes'), { name: 'tidy-notes', preload: true }, whole.version, libraryOn(side)));
        return othersOf(side);
      },
      says: OTHERS,
    },
  ],
  'skills.copy': [
    {
      name: 'a skill with other files copied with them',
      walk: (side) => {
        const from = `${side.root}/source/skills`;
        made(side, { ...aSkill(), files: OTHERS }, from);
        const { written } = done(side.door.skills.copy(named('tidy-notes'), from, libraryOn(side)));
        return { written, others: othersOf(side) };
      },
      says: { written: ['SKILL.md', 'notes/deep/how.md', 'run.sh'], others: OTHERS },
    },
    {
      name: 'copied whole into the library, under its name, as the source holds it',
      walk: (side) => {
        const from = sourceOn(side);
        const copied = done(side.door.skills.copy(named('tidy-notes'), from, libraryOn(side)));
        return { ...copied, text: done(side.door.skills.read(named('tidy-notes'), libraryOn(side))).text };
      },
      says: { dir: '<root>/workflows/skills/tidy-notes', name: 'tidy-notes', written: ['SKILL.md'], text: renderSkill(aSkill()) },
    },
    {
      name: 'REFUSED: over a version the library no longer has is a Conflict, the library as it was',
      walk: (side) => {
        const from = sourceOn(side);
        made(side, aSkill('tidy-notes', { body: 'Mine.' }));
        return {
          copy: refusal(side.door.skills.copy(named('tidy-notes'), from, libraryOn(side), { over: 'stale' })),
          text: done(side.door.skills.read(named('tidy-notes'), libraryOn(side))).text,
        };
      },
      says: {
        copy: { refused: 'Conflict', details: { kind: 'Skill', name: 'tidy-notes' } },
        text: renderSkill(aSkill('tidy-notes', { body: 'Mine.' })),
      },
    },
    {
      name: 'REFUSED: onto a name the library has is AlreadyExists, the library as it was',
      walk: (side) => {
        const from = sourceOn(side);
        made(side, aSkill('tidy-notes', { body: 'Mine.' }));
        return {
          copy: refusal(side.door.skills.copy(named('tidy-notes'), from, libraryOn(side))),
          text: done(side.door.skills.read(named('tidy-notes'), libraryOn(side))).text,
        };
      },
      says: {
        copy: { refused: 'AlreadyExists', details: { kind: 'Skill', name: 'tidy-notes' } },
        text: renderSkill(aSkill('tidy-notes', { body: 'Mine.' })),
      },
    },
    {
      name: 'REFUSED: a skill the source does not have is NotFound, nothing written',
      walk: (side) => ({ copy: act(side.door.skills.copy(named('no-such-skill'), sourceOn(side), libraryOn(side))), left: left(side) }),
      says: { copy: { refused: 'NotFound' }, left: [] },
    },
    {
      name: 'REFUSED: a name that is no skill’s is Invalid, nothing written',
      walk: (side) => ({ copy: act(side.door.skills.copy(named('../agents'), sourceOn(side), libraryOn(side))), left: left(side) }),
      says: { copy: { refused: 'Invalid' }, left: [] },
    },
  ],
  'skills.remove': [
    {
      name: 'removed at its version: its folder gone whole, the library left without it',
      walk: (side) => {
        const version = made(side, { ...aSkill(), files: OTHERS });
        const removed = done(side.door.skills.remove('tidy-notes', libraryOn(side), version));
        return { ...removed, left: left(side) };
      },
      says: { dir: '<root>/workflows/skills/tidy-notes', name: 'tidy-notes', left: [] },
    },
    {
      name: 'REFUSED: at a version the skill no longer has is a Conflict, the skill kept',
      walk: (side) => {
        made(side);
        return { remove: act(side.door.skills.remove('tidy-notes', libraryOn(side), 'v-stale')), left: left(side) };
      },
      says: { remove: { refused: 'Conflict' }, left: ['tidy-notes'] },
    },
    {
      name: 'REFUSED: a skill the library does not hold is NotFound',
      walk: (side) => ({ remove: act(side.door.skills.remove('no-such-skill', libraryOn(side), 'v-1')), left: left(side) }),
      says: { remove: { refused: 'NotFound' }, left: [] },
    },
  ],
};
