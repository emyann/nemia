/**
 * What a skill of a factory's library reaches (agent-orchestrator): which sessions it is offered to, by where it is held and the switches
 * over it (`skillReachOf`), read by the factory's skills page; and the names a step's session is offered once the factory has turned some
 * off (`offeredNamesOf`), read by the filing. A skill turned off is offered to no session, and a step that names it still gets it: what a
 * step or its agent names rides its own plugin, which neither function reads.
 *
 * Each spec exports its type under the function's name, and the code takes it. The two words below are served on the Skill object: once
 * `objects` holds them (`SKILL_HELD_IN`, `SKILL_REACHES` in its words), this file imports them from there by `import type` and declares
 * them no more, which changes no law.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Where a skill of the factory's library is held: the factory's home (`home`), the factory's own tree, its template's render
 * (`factory`), a repository the factory works on (`repository`), the skills that repository's dependencies ship (`dependency`), a
 * read-only volume the factory shares with every run (`shared`), the store's library, added to the factory (`library`), or Nemia's own
 * (`builtin`).
 */
export type SkillHeldIn = 'home' | 'factory' | 'repository' | 'dependency' | 'shared' | 'library' | 'builtin';

/**
 * Which sessions a skill is offered to: every run's (`every-run`), the runs that work in the repository that holds it (`its-repository`),
 * or none, so only a step or an agent that names it gets it (`named`).
 */
export type SkillReach = 'every-run' | 'its-repository' | 'named';

/** A skill as its reach is judged: where it is held, its volume's skills switch, and whether the factory turned it off. */
export type SkillReachInput = {
  /** Where it is held. */
  readonly heldIn: SkillHeldIn;
  /** Whether its volume's skills switch is on; read only for a skill a volume holds. */
  readonly switchedOn: boolean;
  /** Whether the factory turned it off. */
  readonly off: boolean;
};

/** Whether a skill is held by a volume, whose switch decides whether it is offered. */
const byVolume = (h: SkillHeldIn) => h === 'repository' || h === 'dependency' || h === 'shared';

/** Whether a skill is held where nothing offers it: it is only ever named. */
const onlyNamed = (h: SkillHeldIn) => h === 'factory' || h === 'library' || h === 'builtin';

const skillReachSpec = spec<(skill: SkillReachInput) => SkillReach>({
  ensures: {
    offIsNamed: {
      description: 'A skill the factory turned off is offered to no session: only a step or an agent that names it gets it',
      condition: ({ input: [s], output }) => !s.off || output === 'named',
    },
    homeEveryRun: {
      description: "The factory's home's skills are offered to every run, with no switch",
      condition: ({ input: [s], output }) => s.heldIn !== 'home' || s.off || output === 'every-run',
    },
    sharedEveryRun: {
      description: "A shared read-only volume's skills are offered to every run where its switch is on",
      condition: ({ input: [s], output }) => s.heldIn !== 'shared' || !s.switchedOn || s.off || output === 'every-run',
    },
    repositoryItsRuns: {
      description:
        "A repository's skills, and those its dependencies ship, are offered to the runs that work in it where its switch is on",
      condition: ({ input: [s], output }) =>
        (s.heldIn !== 'repository' && s.heldIn !== 'dependency') || !s.switchedOn || s.off || output === 'its-repository',
    },
    switchedOffNamed: {
      description: "A volume's skills are offered to no session where its switch is off",
      condition: ({ input: [s], output }) => !byVolume(s.heldIn) || s.switchedOn || output === 'named',
    },
    elsewhereNamed: {
      description: "The factory's tree's, the library's and Nemia's own skills are never offered: they are named",
      condition: ({ input: [s], output }) => !onlyNamed(s.heldIn) || output === 'named',
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type SkillReachOf = Implementation<typeof skillReachSpec>;

const offeredNamesSpec = spec<(names: readonly string[], off: readonly string[]) => readonly string[]>({
  ensures: {
    noneOff: {
      description: 'No skill the factory turned off is offered',
      condition: ({ input: [, off], output }) => output.every((n) => !off.includes(n)),
    },
    onlyListed: {
      description: 'Every skill offered is one the offered folders list',
      condition: ({ input: [names], output }) => output.every((n) => names.includes(n)),
    },
    restOffered: {
      description: 'Every skill the offered folders list and the factory did not turn off is offered',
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
