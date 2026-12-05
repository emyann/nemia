/**
 * Which of a factory's permission rules a step's session runs under (agent-orchestrator): the settings file of the factory's home, of a
 * repository volume or of a shared read-only volume, each read by which sessions (`rulesReadByOf`), as the factory's permissions page
 * says it beside each file; and whether a file's rules hold for a step's session, by where that session starts (`rulesHoldOf`), as the
 * page says it of each step. Claude Code reads permission rules from the project folder a session starts in, and an added folder's
 * settings give it none: a session starts in the run's home where the factory has one, the step runs here and its harness adds a writable
 * folder (`sessionStart`, `session-home.contract.ts`), and in the run's repository otherwise, with every other volume added beside it.
 *
 * Each spec exports its type under the function's name, and the code takes it. The three words are served on the factory's permissions
 * read, and `objects` holds them (`RULES_HELD_IN`, `RULES_READ_BY`, `SESSION_STARTS_IN` in its words): until it does, they are declared
 * here, and implement replaces each declaration with an `import type` from `objects` of the same words, which changes no law.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where a settings file is held: the factory's home, a volume the runs work in (a repository), or a volume shared read-only with every run. */
export type RulesHeldIn = 'home' | 'repository' | 'shared';

/** Where a step's session starts: in the run's home, or in its workspace, the run's repository. */
export type SessionStartsIn = 'home' | 'workspace';

/**
 * Which sessions read a settings file's rules: those that start in the home, those that start in that repository (a run on it whose
 * factory has no home, or a step there that cannot start in the home), or none.
 */
export type RulesReadBy = 'sessions-in-home' | 'sessions-in-repository' | 'no-session';

const rulesReadBySpec = spec<(held: RulesHeldIn) => RulesReadBy>({
  ensures: {
    homeInHome: {
      description: "The home's rules are read by the sessions that start in the home",
      condition: ({ input: [held], output }) => held !== 'home' || output === 'sessions-in-home',
    },
    repositoryInIt: {
      description: "A repository's rules are read by the sessions that start in that repository",
      condition: ({ input: [held], output }) => held !== 'repository' || output === 'sessions-in-repository',
    },
    sharedByNone: {
      description: "A shared read-only volume's rules are read by no session: it is only ever added beside the folder a session starts in",
      condition: ({ input: [held], output }) => held !== 'shared' || output === 'no-session',
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type RulesReadByOf = Implementation<typeof rulesReadBySpec>;

const rulesHoldSpec = spec<(held: RulesHeldIn, startsIn: SessionStartsIn) => boolean>({
  ensures: {
    homeWhereItStarts: {
      description: "The home's rules hold for a step's session exactly where it starts in the home",
      condition: ({ input: [held, startsIn], output }) => held !== 'home' || output === (startsIn === 'home'),
    },
    repositoryWhereItStarts: {
      description: "The run's repository's rules hold for a step's session exactly where it starts in that repository, its workspace",
      condition: ({ input: [held, startsIn], output }) => held !== 'repository' || output === (startsIn === 'workspace'),
    },
    sharedNever: {
      description: "A shared read-only volume's rules hold for no step's session, wherever it starts",
      condition: ({ input: [held], output }) => held !== 'shared' || !output,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type RulesHoldOf = Implementation<typeof rulesHoldSpec>;
