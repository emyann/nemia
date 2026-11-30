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
const declaresIn = (t: SkillTry, skill: string) => t.due !== null && t.due.some((d) => d.skill === skill);
const touchedIn = (t: SkillTry, skill: string) => t.due !== null && t.due.some((d) => d.skill === skill && d.touched);
const mentioned = (tries: readonly SkillTry[], skill: string) =>
  tries.some((t) => offeredIn(t, skill) || loadedIn(t, skill) || touchedIn(t, skill));
const hasRow = (rows: readonly SkillRow[], skill: string) => rows.some((r) => r.skill === skill);

const distinctSpec = spec<(names: readonly string[]) => string[]>({
  ensures: {
    keepsEachName: {
      description: 'Each name given is in the result',
      condition: ({ input: [names], output }) => names.every((n) => output.some((o) => o === n)),
    },
    makesUpNone: {
      description: 'Each name in the result was given',
      condition: ({ input: [names], output }) => output.every((o) => names.some((n) => n === o)),
    },
    eachOnce: {
      description: 'No name is in the result twice',
      condition: ({ output }) => output.every((o, i) => !output.slice(0, i).some((p) => p === o)),
    },
  },
});

/** The names once each, which the code takes: it then imports nothing of tsverify. */
export type Distinct = Implementation<typeof distinctSpec>;

const skillCountsSpec = spec<(tries: readonly SkillTry[], skill: string) => Omit<SkillRow, 'skill'>>({
  ensures: {
    offeredIsSeen: {
      description:
        "The row's offered is null where no try's offered skills were measured, else positive exactly when some try was offered the skill",
      condition: ({ input: [tries, skill], output }) =>
        tries.some((t) => t.offered !== null)
          ? output.offered !== null && output.offered > 0 === tries.some((t) => offeredIn(t, skill))
          : output.offered === null,
    },
    neverLoadedIsZero: {
      description: 'A skill no try loaded has no load and no try that loaded it',
      condition: ({ input: [tries, skill], output }) => tries.some((t) => loadedIn(t, skill)) || (output.count === 0 && output.tries === 0),
    },
    touchedIsSeen: {
      description: "The row's touched is null where no try declares a path of the skill, else positive exactly when some try touched one",
      condition: ({ input: [tries, skill], output }) =>
        tries.some((t) => declaresIn(t, skill))
          ? output.touched !== null && output.touched > 0 === tries.some((t) => touchedIn(t, skill))
          : output.touched === null,
    },
    loadedWhenTouchedIsSeen: {
      description: "The row's loadedWhenTouched is null exactly where its touched is",
      condition: ({ output }) => (output.loadedWhenTouched === null) === (output.touched === null),
    },
    loadsAreSeen: {
      description: "The row's tries is positive exactly when some try loaded the skill",
      condition: ({ input: [tries, skill], output }) => output.tries > 0 === tries.some((t) => loadedIn(t, skill)),
    },
  },
});

/** One skill's counts over the tries, which the code takes: it then imports nothing of tsverify. */
export type SkillCounts = Implementation<typeof skillCountsSpec>;

const skillRowSpec = spec<(tries: readonly SkillTry[], skill: string) => SkillRow>({
  open: ['output.count', 'output.tries', 'output.offered', 'output.touched', 'output.loadedWhenTouched'],
  ensures: {
    isOfTheSkill: {
      description: 'The row is of the skill asked',
      condition: ({ input: [, skill], output }) => output.skill === skill,
    },
  },
});

/** One skill's row over the tries, which the code takes: it then imports nothing of tsverify. */
export type SkillRowFor = Implementation<typeof skillRowSpec>;

const offeredNamesSpec = spec<(tries: readonly SkillTry[]) => string[]>({
  ensures: {
    namesTheOffered: {
      description: 'Each skill a try was offered is named',
      condition: ({ input: [tries], output }) => tries.every((t) => t.offered === null || t.offered.every((s) => output.includes(s))),
    },
    namesNoOther: {
      description: 'A skill named was offered, loaded or touched the paths of by some try',
      condition: ({ input: [tries], output }) => output.every((o) => mentioned(tries, o)),
    },
  },
});

/** The skills the tries were offered, with repeats, which the code takes: it then imports nothing of tsverify. */
export type OfferedNames = Implementation<typeof offeredNamesSpec>;

const loadedNamesSpec = spec<(tries: readonly SkillTry[]) => string[]>({
  ensures: {
    namesTheLoaded: {
      description: 'Each skill a try loaded is named',
      condition: ({ input: [tries], output }) => tries.every((t) => t.skills === null || t.skills.every((s) => output.includes(s))),
    },
    namesNoOther: {
      description: 'A skill named was offered, loaded or touched the paths of by some try',
      condition: ({ input: [tries], output }) => output.every((o) => mentioned(tries, o)),
    },
  },
});

/** The skills the tries loaded, with repeats, which the code takes: it then imports nothing of tsverify. */
export type LoadedNames = Implementation<typeof loadedNamesSpec>;

const touchedNamesSpec = spec<(tries: readonly SkillTry[]) => string[]>({
  ensures: {
    namesTheTouched: {
      description: 'Each skill whose paths a try touched is named',
      condition: ({ input: [tries], output }) =>
        tries.every((t) => t.due === null || t.due.every((d) => !d.touched || output.includes(d.skill))),
    },
    namesNoOther: {
      description: 'A skill named was offered, loaded or touched the paths of by some try',
      condition: ({ input: [tries], output }) => output.every((o) => mentioned(tries, o)),
    },
  },
});

/** The skills whose paths the tries touched, with repeats, which the code takes: it then imports nothing of tsverify. */
export type TouchedNames = Implementation<typeof touchedNamesSpec>;

const joinSpec = spec<(first: readonly string[], second: readonly string[]) => string[]>({
  ensures: {
    keepsTheFirst: {
      description: 'Each name of the first list is in the result',
      condition: ({ input: [first], output }) => first.every((s) => output.includes(s)),
    },
    keepsTheSecond: {
      description: 'Each name of the second list is in the result',
      condition: ({ input: [, second], output }) => second.every((s) => output.includes(s)),
    },
    joinsOnly: {
      description: 'Each name in the result is of the first list or the second',
      condition: ({ input: [first, second], output }) => output.every((o) => first.includes(o) || second.includes(o)),
    },
  },
});

/** Two lists of names, one after the other, which the code takes: it then imports nothing of tsverify. */
export type JoinNames = Implementation<typeof joinSpec>;

const seenNamesSpec = spec<(tries: readonly SkillTry[]) => string[]>({
  ensures: {
    namesTheOffered: {
      description: 'Each skill a try was offered is named',
      condition: ({ input: [tries], output }) => tries.every((t) => t.offered === null || t.offered.every((s) => output.includes(s))),
    },
    namesTheLoaded: {
      description: 'Each skill a try loaded is named',
      condition: ({ input: [tries], output }) => tries.every((t) => t.skills === null || t.skills.every((s) => output.includes(s))),
    },
    namesNoOther: {
      description: 'A skill named was offered, loaded or touched the paths of by some try',
      condition: ({ input: [tries], output }) => output.every((o) => mentioned(tries, o)),
    },
  },
});

/** The skills the tries were offered or loaded, with repeats, which the code takes: it then imports nothing of tsverify. */
export type SeenNames = Implementation<typeof seenNamesSpec>;

const namesSpec = spec<(tries: readonly SkillTry[]) => string[]>({
  ensures: {
    namesTheOffered: {
      description: 'Each skill a try was offered is named',
      condition: ({ input: [tries], output }) => tries.every((t) => t.offered === null || t.offered.every((s) => output.includes(s))),
    },
    namesTheLoaded: {
      description: 'Each skill a try loaded is named',
      condition: ({ input: [tries], output }) => tries.every((t) => t.skills === null || t.skills.every((s) => output.includes(s))),
    },
    namesTheTouched: {
      description: 'Each skill whose paths a try touched is named',
      condition: ({ input: [tries], output }) =>
        tries.every((t) => t.due === null || t.due.every((d) => !d.touched || output.includes(d.skill))),
    },
    namesNoOther: {
      description: 'A skill named was offered, loaded or touched the paths of by some try',
      condition: ({ input: [tries], output }) => output.every((o) => mentioned(tries, o)),
    },
  },
});

/** The skills the tries mention, with repeats, which the code takes: it then imports nothing of tsverify. */
export type SkillNames = Implementation<typeof namesSpec>;

const skillRowsSpec = spec<(tries: readonly SkillTry[]) => SkillRow[]>({
  ensures: {
    anOfferedSkillHasARow: {
      description: 'A skill a try was offered has a row, loaded or not: an unused skill is seen',
      condition: ({ input: [tries], output }) => tries.every((t) => t.offered === null || t.offered.every((s) => hasRow(output, s))),
    },
    aLoadedSkillHasARow: {
      description: 'A skill a try loaded has a row',
      condition: ({ input: [tries], output }) => tries.every((t) => t.skills === null || t.skills.every((s) => hasRow(output, s))),
    },
    aTouchedSkillHasARow: {
      description: 'A skill whose paths a try touched has a row, loaded or not',
      condition: ({ input: [tries], output }) =>
        tries.every((t) => t.due === null || t.due.every((d) => !d.touched || hasRow(output, d.skill))),
    },
    noRowWithoutAReason: {
      description: 'A row is of a skill some try was offered, loaded or touched the paths of: none is made up',
      condition: ({ input: [tries], output }) => output.every((r) => mentioned(tries, r.skill)),
    },
    oneRowASkill: {
      description: 'Each skill has one row',
      condition: ({ output }) => output.every((r, i) => !output.slice(0, i).some((o) => o.skill === r.skill)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type SkillRowsOf = Implementation<typeof skillRowsSpec>;
