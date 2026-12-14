/**
 * What the Skills tab of a factory's Stats page reads, typed by `objects`: a week of skills with the figures of the round-2 target, a
 * range in which no skill was loaded, the places the factory's skills are read from (which the tab links their names by), and the
 * handlers that answer `GET /api/stats`.
 */
import { http, HttpResponse } from 'msw';
import type { StatsSkills } from 'objects';
import type { SkillPlace, SkillRow } from '@/lib/api/skills';
import { refusal } from './refusal';

/** A skill of the week that was loaded: where it was offered, its counts now and before, and its rules. */
const loadedRow = (
  skill: string,
  steps: string[],
  offered: number,
  loaded: number,
  before: { offered: number; loaded: number },
  more: Partial<StatsSkills['skills'][number]> = {},
) =>
  ({
    skill,
    steps,
    offered,
    loaded,
    loads: loaded,
    loadRate: loaded / offered,
    listed: 65,
    perTurn: null,
    rules: [],
    before,
    ...more,
  }) satisfies StatsSkills['skills'][number];

/** A skill that was offered and never loaded. */
const neverRow = (skill: string, offered: number, listed: number, before: number) =>
  ({
    skill,
    steps: ['design', 'implement', 'review'],
    offered,
    loaded: 0,
    loads: 0,
    loadRate: 0,
    listed,
    perTurn: null,
    rules: [],
    before: { offered, loaded: before },
  }) satisfies StatsSkills['skills'][number];

/** The skills of a week, 5 to 11 December 2026, as the target draws them: nine loaded, eight never. */
export const statsSkillsWeek = {
  view: 'skills',
  from: '2026-12-05',
  to: '2026-12-11',
  filters: { factory: 'nemia' },
  unreadable: [],
  before: { from: '2026-11-28', to: '2026-12-04' },
  skills: [
    loadedRow('review-a-change', ['review'], 143, 135, { offered: 156, loaded: 150 }, {
      rules: [
        { rule: 'findings-name-lines', says: 'Name the file and line of each finding', kept: 143, broken: 0 },
        { rule: 'say-how-it-fails', says: 'Say how it fails', kept: 143, broken: 0 },
        { rule: 'never-edit', says: 'Never change the code yourself', kept: 143, broken: 0 },
      ],
    }),
    loadedRow('land-a-branch', ['land'], 82, 79, { offered: 91, loaded: 87 }),
    loadedRow('write-a-spec', ['design'], 64, 64, { offered: 70, loaded: 70 }, {
      rules: [
        { rule: 'bare-checks', says: 'Run each check bare', kept: 47, broken: 17 },
        { rule: 'read-in-reach', says: 'Read within reach', kept: 62, broken: 2 },
        { rule: 'read-tools', says: 'Read with Read, Grep, Glob', kept: 64, broken: 0 },
      ],
    }),
    loadedRow('grilling', ['intake'], 13, 13, { offered: 9, loaded: 9 }),
    loadedRow('implement-a-change', ['implement'], 349, 86, { offered: 421, loaded: 174 }),
    loadedRow('change-a-contract', ['design', 'implement', 'review'], 662, 58, { offered: 660, loaded: 60 }),
    loadedRow('tsverify', ['design', 'implement'], 662, 44, { offered: 660, loaded: 33 }),
    loadedRow('change-the-board', ['design', 'implement', 'intake', 'review'], 662, 36, { offered: 656, loaded: 63 }),
    loadedRow('look', ['design', 'implement', 'review'], 662, 16, { offered: 661, loaded: 41 }),
    neverRow('code-review', 556, 120, 0),
    neverRow('git', 600, 80, 4),
    neverRow('react-aria', 610, 90, 0),
    neverRow('see-a-dashboard', 620, 100, 0),
    neverRow('shadcn', 630, 110, 0),
    neverRow('ds-build', 640, 90, 12),
    neverRow('ds-spec', 650, 120, 0),
    neverRow('ds-theme', 662, 110, 0),
  ],
  marks: [{ day: '2026-12-08', kind: 'skill', name: 'implement-a-change', run: 'r-1', since: 'r-0' }],
} satisfies StatsSkills;

/** A range in which no skill was loaded: the same skills, each offered and none loaded, no window before. */
export const statsSkillsNone = {
  ...statsSkillsWeek,
  before: null,
  skills: statsSkillsWeek.skills.map((row) => ({ ...row, loaded: 0, loads: 0, loadRate: 0, rules: [], before: null })),
  marks: [],
} satisfies StatsSkills;

/** A skill as the factory's skill list holds it. */
const placed = (name: string, from: SkillRow['from']) => ({
  name,
  from,
  dir: `/places/${from}/${name}`,
  entry: { id: name, name, description: `What ${name} is for.`, tags: [] },
  error: null,
  preload: false,
  cost: null,
  usedBy: [],
  found: null,
}) satisfies SkillRow;

/** The places the factory's skills are read from: its own, the repository's, and Nemia's builtin one. */
export const statsSkillPlaces: SkillPlace[] = [
  {
    from: 'factory',
    dir: '/places/factory',
    skills: ['review-a-change', 'land-a-branch', 'write-a-spec', 'implement-a-change'].map((name) => placed(name, 'factory')),
  },
  {
    from: 'repo',
    dir: '/places/repo',
    skills: ['change-a-contract', 'tsverify', 'change-the-board', 'look', 'code-review', 'git', 'react-aria', 'see-a-dashboard', 'shadcn', 'ds-build', 'ds-spec', 'ds-theme'].map((name) => placed(name, 'repo')),
  },
  { from: 'builtin', dir: '/places/builtin', skills: [placed('grilling', 'builtin')] },
];

/** A UTC day, `YYYY-MM-DD`, moved by `days` days. */
const shifted = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * `skills` as it reads for the range a request asks: its range, its window before and its marks moved by the days the request's last
 * day is from the fixture's, so the page's window (worked out from the clock) holds the days the fixture draws.
 */
const askedFor = (skills: StatsSkills, from: string | null, to: string | null) => {
  const by = to === null ? 0 : Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${skills.to}T00:00:00Z`)) / 86_400_000);
  return {
    ...skills,
    from: from ?? skills.from,
    to: to ?? skills.to,
    before: skills.before === null ? null : { from: shifted(skills.before.from, by), to: shifted(skills.before.to, by) },
    marks: skills.marks.map((mark) => ({ ...mark, day: shifted(mark.day, by) })),
  } satisfies StatsSkills;
};

/** What a story's stats read does: answers `answer`, never answers (`'out'`), or is refused with a 500 (`'refused'`). */
export type StatsSkillsAnswer = StatsSkills | 'out' | 'refused';

/**
 * The handler of the Skills tab's read: `GET /api/stats` answered as `answer` says.
 * @param answer What the stats read does.
 */
export const statsSkillsHandlers = (answer: StatsSkillsAnswer) => [
  http.get('/api/stats', ({ request }) => {
    const asked = new URL(request.url).searchParams;
    return answer === 'out'
      ? new Promise<never>(() => {})
      : answer === 'refused'
        ? HttpResponse.json(refusal(500, 'the store could not be read: run nemia doctor'), { status: 500 })
        : HttpResponse.json(askedFor(answer, asked.get('from'), asked.get('to')));
  }),
];
