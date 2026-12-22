/**
 * Who gets a skill of a factory (agent-orchestrator, src/skills/skills.ts): the factory's one written list of the skills it uses
 * (`factories/<name>/skills.json`), each row a skill's name and who gets it, read with where the skill is stored.
 *
 * `skillGetsOf`: who gets a skill, the row's choice where the list has one, else the starting value of where it is stored — the home's and
 * a shared folder's (its switch on) every run, a repository's and its dependencies' (its switch on) the runs in that repository, any other
 * only where named. The home's own settings (`skillOverrides`) turning it off win over both, since Claude Code reads them in every session
 * that starts in the home. Read by the factory's Skills page and by a run's start.
 *
 * `givenToRunOf`: whether a skill reaches the sessions of one run, by who gets it and the repository the run works in. A run's start
 * withholds a skill an offered folder holds and the run is not given (`skillsOff`, then `offeredNamesOf`), and copies a skill the run is
 * given and no offered folder holds into the run's plugin of given skills. What a step or its agent names rides its own plugin, which
 * neither reads: it is given whoever else is.
 *
 * `skillUseStateOf`: whether a skill is a row of the list, and whether that row is missing. Folder skills appear by themselves; a library
 * or Nemia's own skill is in the list once added. A skill only a built-in workflow holds is in it once that workflow's own steps alone
 * give it, since they find it with no row; no row takes it to anyone else, so a row of it or another's name for it reads missing. So does
 * a row someone wrote, or a name an agent or a step gives, whose skill is found nowhere.
 *
 * `skillUseRefusal`: what a write of a row is refused as. Its kind is the api's answer; its words are nobody's law.
 *
 * `offeredNamesOf`: the names a step's session is offered, without those its run withholds.
 *
 * Each spec exports its type under the function's name, and the code takes it.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { SkillGets, SkillHeldIn } from 'objects';

/** A skill as who gets it is judged: where it is stored, its volume's skills switch, the list's row, and the home's own settings. */
export type SkillGetsInput = {
  /** Where it is stored. */
  readonly storedIn: SkillHeldIn;
  /** Whether its volume's skills switch is on; read only for a skill a volume holds. */
  readonly switchedOn: boolean;
  /** Who gets it by the factory's list, or null where the list has no row of it. */
  readonly chosen: SkillGets | null;
  /** Whether the home's own settings turn it off. */
  readonly homeOff: boolean;
};

/** Whether a skill is stored by a volume, whose switch gives its starting value. */
const byVolume = (h: SkillHeldIn) => h === 'repository' || h === 'dependency' || h === 'shared';

/** Whether a skill is stored where nothing offers it to start with: it is only ever named until its row says otherwise. */
const onlyNamed = (h: SkillHeldIn) => h === 'factory' || h === 'library' || h === 'builtin';

/** Whether a skill is stored outside the factory's folders: it is a row of the list only once added. */
const outside = (h: SkillHeldIn) => h === 'library' || h === 'builtin';

const skillGetsSpec = spec<(skill: SkillGetsInput) => SkillGets>({
  ensures: {
    homeOffNamed: {
      description: "A skill the home's own settings turn off is given to no session: only a step or an agent that names it gets it",
      condition: ({ input: [s], output }) => !s.homeOff || output === 'named',
    },
    chosenWins: {
      description: "The list's row says who gets a skill, wherever it is stored",
      condition: ({ input: [s], output }) => s.homeOff || s.chosen === null || output === s.chosen,
    },
    homeEveryRun: {
      description: "With no row, the factory's home's skills are given to every run",
      condition: ({ input: [s], output }) => s.homeOff || s.chosen !== null || s.storedIn !== 'home' || output === 'every-run',
    },
    sharedEveryRun: {
      description: "With no row, a shared read-only volume's skills are given to every run where its switch is on",
      condition: ({ input: [s], output }) =>
        s.homeOff || s.chosen !== null || s.storedIn !== 'shared' || !s.switchedOn || output === 'every-run',
    },
    repositoryItsRuns: {
      description:
        "With no row, a repository's skills, and those its dependencies ship, are given to the runs in it where its switch is on",
      condition: ({ input: [s], output }) =>
        s.homeOff ||
        s.chosen !== null ||
        (s.storedIn !== 'repository' && s.storedIn !== 'dependency') ||
        !s.switchedOn ||
        output === 'one-repository',
    },
    switchedOffNamed: {
      description: "With no row, a volume's skills are only named where its switch is off",
      condition: ({ input: [s], output }) => s.chosen !== null || !byVolume(s.storedIn) || s.switchedOn || output === 'named',
    },
    elsewhereNamed: {
      description: "With no row, the factory's own files', the library's and Nemia's own skills are only named",
      condition: ({ input: [s], output }) => s.chosen !== null || !onlyNamed(s.storedIn) || output === 'named',
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type SkillGetsOf = Implementation<typeof skillGetsSpec>;

/** A skill as whether one run gets it is judged. */
export type GivenToRunInput = {
  /** Who gets it (`skillGetsOf`). */
  readonly gets: SkillGets;
  /** The repository it is given to: its row's, else the volume that stores it where a repository does; null where neither names one. */
  readonly repository: string | null;
  /** The volume the run works in, by name; null where it works in none. */
  readonly runRepository: string | null;
};

const givenToRunSpec = spec<(skill: GivenToRunInput) => boolean>({
  ensures: {
    everyRunGiven: {
      description: 'A skill given to every run reaches the sessions of each run, whatever repository it works in',
      condition: ({ input: [s], output }) => s.gets !== 'every-run' || output,
    },
    namedNotGiven: {
      description: 'A skill only named reaches no run by the list: only a step or an agent that names it gets it',
      condition: ({ input: [s], output }) => s.gets !== 'named' || !output,
    },
    oneRepositoryItsRuns: {
      description: 'A skill given to one repository reaches exactly the runs that work in that repository',
      condition: ({ input: [s], output }) =>
        s.gets !== 'one-repository' || output === (s.repository !== null && s.repository === s.runRepository),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type GivenToRunOf = Implementation<typeof givenToRunSpec>;

/**
 * A skill's name as the list is drawn: where the factory's lookup finds it (a library or Nemia's own skill whether added or not), or null
 * where it finds it nowhere; whether the list has a row of it; whether an agent or a step of the factory gives it; whether a built-in
 * workflow holds it and every agent and step that gives it is of a built-in workflow, whose steps find it with nothing to add; and whether
 * it is found beside a built-in workflow alone, where no row reaches it.
 */
export type SkillUseInput = {
  readonly storedIn: SkillHeldIn | null;
  readonly remembered: boolean;
  readonly named: boolean;
  readonly byWorkflow: boolean;
  readonly workflowOnly: boolean;
};

/** Whether a name is a row of the list (`listed`), a row whose skill is missing (`missing`), or no row (`absent`). */
export type SkillUseShown = 'listed' | 'missing' | 'absent';

const skillUseStateSpec = spec<(skill: SkillUseInput) => SkillUseShown>({
  ensures: {
    folderListed: {
      description: "A skill of the factory's folders is in its list by itself",
      condition: ({ input: [s], output }) => s.storedIn === null || outside(s.storedIn) || output === 'listed',
    },
    outsideListedOnceAdded: {
      description: "A library or Nemia's own skill the list has a row of is listed, but one a built-in workflow alone holds",
      condition: ({ input: [s], output }) =>
        s.storedIn === null || !outside(s.storedIn) || !s.remembered || s.workflowOnly || output === 'listed',
    },
    outsideNamedUnaddedMissing: {
      description: "A library or Nemia's own skill an agent or a step gives, with no row and no built-in workflow holding it, is missing",
      condition: ({ input: [s], output }) =>
        s.storedIn === null || !outside(s.storedIn) || s.remembered || !s.named || s.byWorkflow || output === 'missing',
    },
    workflowsNamedListed: {
      description: "A skill found that a built-in workflow holds is listed, with no row, once that workflow's own steps alone give it",
      condition: ({ input: [s], output }) => s.storedIn === null || !s.byWorkflow || !s.named || output === 'listed',
    },
    workflowOnlyElsewhereMissing: {
      description: 'A skill a built-in workflow alone holds is missing where another agent or step gives it, or where only a row holds it',
      condition: ({ input: [s], output }) =>
        s.storedIn === null ||
        !outside(s.storedIn) ||
        !s.workflowOnly ||
        !(s.remembered || s.named) ||
        (s.named && s.byWorkflow) ||
        output === 'missing',
    },
    outsideUnaddedAbsent: {
      description: "A library or Nemia's own skill nobody added or names is no row",
      condition: ({ input: [s], output }) => s.storedIn === null || !outside(s.storedIn) || s.remembered || s.named || output === 'absent',
    },
    goneRememberedMissing: {
      description: 'A name the list has a row of, or that an agent or a step gives, whose skill is found nowhere, is missing',
      condition: ({ input: [s], output }) => s.storedIn !== null || !(s.remembered || s.named) || output === 'missing',
    },
    goneForgottenAbsent: {
      description: 'A skill found nowhere that nobody wrote a row of or names is no row: it leaves the list without a word',
      condition: ({ input: [s], output }) => s.storedIn !== null || s.remembered || s.named || output === 'absent',
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type SkillUseStateOf = Implementation<typeof skillUseStateSpec>;

/**
 * A write of a row of the list as it is judged: a put or a delete; where the factory's lookup finds the skill, or null where nowhere;
 * whether the list has a row of it; and, for a put, who gets it, the repository it names or null, and whether that repository is one the
 * factory works on.
 */
export type SkillUseWrite = {
  readonly does: 'put' | 'delete';
  readonly storedIn: SkillHeldIn | null;
  readonly remembered: boolean;
  readonly gets: SkillGets | null;
  readonly repository: string | null;
  readonly repositoryKnown: boolean;
};

/** A refusal of a write of a row: its kind, and its words. */
export type SkillUseRefused = { readonly kind: 'NotFound' | 'Invalid'; readonly message: string };

/** Whether a put names a repository the factory works on, where it names one, and names one only to give the skill to it. */
const repositoryHolds = (w: SkillUseWrite) => w.repository === null || (w.repositoryKnown && w.gets === 'one-repository');

/** Whether a put of `one-repository` says which repository: by naming one, or by the skill being stored by one. */
const repositorySaid = (w: SkillUseWrite) =>
  w.gets !== 'one-repository' || w.repository !== null || w.storedIn === 'repository' || w.storedIn === 'dependency';

const skillUseRefusalSpec = spec<(write: SkillUseWrite) => SkillUseRefused | null>({
  ensures: {
    putOfNothingIsNotFound: {
      description: 'A row of a skill found nowhere, in the factory or the library, is refused as NotFound',
      condition: ({ input: [w], output }) => !(w.does === 'put' && w.storedIn === null) || output?.kind === 'NotFound',
    },
    oneRepositorySaysWhich: {
      description: 'A row that gives a skill to one repository, of a skill no repository stores, names the repository or is Invalid',
      condition: ({ input: [w], output }) => !(w.does === 'put' && w.storedIn !== null && !repositorySaid(w)) || output?.kind === 'Invalid',
    },
    repositoryIsTheFactorys: {
      description: 'A row that names a repository the factory does not work on, or names one while not giving the skill to one, is Invalid',
      condition: ({ input: [w], output }) =>
        !(w.does === 'put' && w.storedIn !== null && !repositoryHolds(w)) || output?.kind === 'Invalid',
    },
    putGoes: {
      description: 'A row of a skill found, that says its repository where it gives it to one, is written, a row of it held already or not',
      condition: ({ input: [w], output }) =>
        !(w.does === 'put' && w.storedIn !== null && repositorySaid(w) && repositoryHolds(w)) || output === null,
    },
    deleteOfNoRowIsNotFound: {
      description: 'A removal of a name the list has no row of is NotFound',
      condition: ({ input: [w], output }) => !(w.does === 'delete' && !w.remembered) || output?.kind === 'NotFound',
    },
    deleteOfARowGoes: {
      description: 'A removal of a row goes on, whether its skill is still found or not, so a missing row can always be taken out',
      condition: ({ input: [w], output }) => !(w.does === 'delete' && w.remembered) || output === null,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type SkillUseRefusal = Implementation<typeof skillUseRefusalSpec>;

const offeredNamesSpec = spec<(names: readonly string[], off: readonly string[]) => readonly string[]>({
  ensures: {
    noneOff: {
      description: 'No skill the run withholds is offered',
      condition: ({ input: [, off], output }) => output.every((n) => !off.includes(n)),
    },
    onlyListed: {
      description: 'Every skill offered is one the offered folders list',
      condition: ({ input: [names], output }) => output.every((n) => names.includes(n)),
    },
    restOffered: {
      description: 'Every skill the offered folders list and the run does not withhold is offered',
      condition: ({ input: [names, off], output }) => names.every((n) => off.includes(n) || output.includes(n)),
    },
    once: {
      description: 'Each skill is offered once',
      condition: ({ output }) => output.every((n, i) => output.slice(i + 1).every((m) => m !== n)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type OfferedNamesOf = Implementation<typeof offeredNamesSpec>;
