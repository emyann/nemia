/**
 * Each skill a step's tries were offered, loaded or due to load, as the stats count it (agent-orchestrator, src/stats/discipline.ts,
 * `skillRowsOf`): off each try's skills offered — the names its session was filed with (the runtime task's `enabledSkills`), its own,
 * its factory home's and each added folder's — the skills it loaded, and the skills whose `applies:` paths it touched.
 *
 * So a skill offered and never loaded has a row of its own, with no load, and the janitor sees it: before, a skill neither loaded nor
 * touched had none, and three offered skills went unseen for a month. A try whose offered skills were not measured (a harness that keeps
 * its own set, `'default'`, or a record from before) is never counted as one that was not offered a skill.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One skill that declares the paths of its work (`applies:`), on one try: whether the try touched one of them. */
export type DueSkill = { readonly skill: string; readonly touched: boolean };

/**
 * One try as the rows read it: the skills it was offered, each once, null where not measured; the skills it loaded, one per load, null
 * where not measured; and the skills it was due to load, null where its files were not measured.
 */
export type SkillTry = {
  readonly offered: readonly string[] | null;
  readonly skills: readonly string[] | null;
  readonly due: readonly DueSkill[] | null;
};

/**
 * One skill over a set of tries: its loads (`count`), the tries that loaded it (`tries`), the tries offered it (`offered`, null where no
 * try's offered skills were measured), and, over the tries whose files were measured, those that touched a path it declares (`touched`)
 * and those of them that loaded it (`loadedWhenTouched`), each null where it declares none on a measured try.
 */
export type SkillRow = {
  readonly skill: string;
  readonly count: number;
  readonly tries: number;
  readonly offered: number | null;
  readonly touched: number | null;
  readonly loadedWhenTouched: number | null;
};

const offeredIn = (t: SkillTry, skill: string) => t.offered !== null && t.offered.includes(skill);
const loadedIn = (t: SkillTry, skill: string) => t.skills !== null && t.skills.includes(skill);
const touchedIn = (t: SkillTry, skill: string) => t.due !== null && t.due.some((d) => d.skill === skill && d.touched);
const rowOf = (rows: readonly SkillRow[], skill: string) => rows.find((r) => r.skill === skill);

const skillRowsSpec = spec<(tries: readonly SkillTry[]) => SkillRow[]>({
  ensures: {
    anOfferedSkillHasARow: {
      description: 'A skill a try was offered has a row, loaded or not: an unused skill is seen',
      condition: ({ input: [tries], output }) => tries.every((t) => (t.offered ?? []).every((s) => rowOf(output, s) !== undefined)),
    },
    aLoadedSkillHasARow: {
      description: 'A skill a try loaded has a row',
      condition: ({ input: [tries], output }) => tries.every((t) => (t.skills ?? []).every((s) => rowOf(output, s) !== undefined)),
    },
    aTouchedSkillHasARow: {
      description: 'A skill whose paths a try touched has a row, loaded or not',
      condition: ({ input: [tries], output }) =>
        tries.every((t) => (t.due ?? []).every((d) => !d.touched || rowOf(output, d.skill) !== undefined)),
    },
    noRowWithoutAReason: {
      description: 'A row is of a skill some try was offered, loaded or touched the paths of: none is made up',
      condition: ({ input: [tries], output }) =>
        output.every((r) => tries.some((t) => offeredIn(t, r.skill) || loadedIn(t, r.skill) || touchedIn(t, r.skill))),
    },
    oneRowASkill: {
      description: 'Each skill has one row',
      condition: ({ output }) => output.every((r, i) => !output.slice(0, i).some((o) => o.skill === r.skill)),
    },
    offeredCountsTheTriesOffered: {
      description: "A row's offered is the count of tries offered the skill, where any try's offered skills were measured",
      condition: ({ input: [tries], output }) =>
        output.every((r) =>
          tries.some((t) => t.offered !== null)
            ? r.offered === tries.filter((t) => offeredIn(t, r.skill)).length
            : r.offered === null,
        ),
    },
    neverLoadedIsZero: {
      description: 'A skill no try loaded has no load and no try that loaded it',
      condition: ({ input: [tries], output }) =>
        output.every((r) => tries.some((t) => loadedIn(t, r.skill)) || (r.count === 0 && r.tries === 0)),
    },
    loadsAreCounted: {
      description: "A row's tries is the count of tries that loaded the skill at least once",
      condition: ({ input: [tries], output }) => output.every((r) => r.tries === tries.filter((t) => loadedIn(t, r.skill)).length),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type SkillRowsOf = Implementation<typeof skillRowsSpec>;
