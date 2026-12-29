/**
 * The MCP servers named on `mcp:` lines that a factory does not hold (agent-orchestrator, src/factory/servers/named/named.ts): what refuses
 * a write that names one, the removal of a server steps still name, an upgrade that brings a step naming one, a start, and a try; and
 * what keeps a pass from filing a step whose server was taken off after its run started.
 *
 * `named` is the names in the order they are met, a name as often as a step gives it. `held` is every name a session of the factory can
 * be handed once the write is made: its own record's and those of the library servers it added. No file of a checkout or of a home counts.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const unheldServersSpec = spec<(named: readonly string[], held: readonly string[]) => string[]>({
  ensures: {
    aHeldServerIsNeverRefused: {
      description: 'No server the factory holds is said to be missing',
      condition: ({ input: [, held], output }) => output.every((name) => !held.includes(name)),
    },
    noMissingServerIsLeftOut: {
      description: 'Every server named that the factory does not hold is said, so one refusal tells a person all there is to record',
      condition: ({ input: [named, held], output }) => named.every((name) => held.includes(name) || output.includes(name)),
    },
    onlyWhatIsNamed: {
      description: 'Only a server some line names is said to be missing',
      condition: ({ input: [named], output }) => output.every((name) => named.includes(name)),
    },
    theFirstNamedIsSaidFirst: {
      description: 'The first server said is the first one named that the factory does not hold, so one write always reads one refusal',
      condition: ({ input: [named, held], output }) => named.find((name) => !held.includes(name)) === output.at(0),
    },
  },
});

/** The servers of `named` that `held` has not, which refuse the write, the start or the filing that names them; none where it has all. */
export type UnheldServers = Implementation<typeof unheldServersSpec>;
