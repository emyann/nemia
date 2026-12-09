/**
 * What a factory's Agents page offers to add from your library and to remove (apps/web, src/lib/agents.ts, `agentAddOfferOf` and
 * `agentRemoveOf`).
 *
 * The Add box lists the agents of your library. For each it is:
 *
 * - `added`: the factory has added it already (its record, or what its workflows run while it has none), so its card is on the page;
 * - `refused`: its file does not read, so no step could run it;
 * - `shadowed`: the factory has an agent of its own of that name, which a step naming it finds first, so the add would resolve nothing;
 * - `add`: offered.
 *
 * An added agent has Remove, unless a step of the factory runs it: taking it off would leave that step with no agent. An add the
 * library no longer holds (`missing`) always has Remove, which is its fix. Pure.
 */
import { spec, type Implementation } from '@emyann/tsverify';
import type { LibraryAddStateWord } from 'objects';

/** An agent of your library as the Add box reads it: its name and why its file does not read. */
export type LibraryAgentChoice = {
  /** The agent's name, its file's. */
  readonly name: string;
  /** Why its file does not read, in the package's words; null where it reads. */
  readonly error: string | null;
};

/** What the Add box does with one agent of your library: offers it, or why not. */
export type AgentAddOffer =
  | { readonly kind: 'add' }
  | { readonly kind: 'added' }
  | { readonly kind: 'refused' }
  | { readonly kind: 'shadowed' };

/** An added agent as Remove reads it: what the add is in the factory, and whether a step of the factory runs it. */
export type AddedAgent = {
  /** What the add is in the factory: resolved, shadowed by the factory's own, or missing from the library. */
  readonly state: LibraryAddStateWord;
  /** Whether a step of the factory runs it (the factory is among those it fills a step in). */
  readonly runs: boolean;
};

/** Whether an added agent has Remove, or why it is kept: a step of the factory runs it. */
export type AgentRemove = { readonly kind: 'remove' } | { readonly kind: 'kept'; readonly why: 'runs' };

/** Whether an add is kept: the library still holds it, and a step of the factory runs it. */
const runsHeld = (row: AddedAgent) => row.runs && row.state !== 'missing';

const agentAddOfferSpec = spec<(agent: LibraryAgentChoice, added: readonly string[], own: readonly string[]) => AgentAddOffer>({
  ensures: {
    addedExactlyWhereTheFactoryHasIt: {
      description: 'An agent is said added exactly where the factory has added its name',
      condition: ({ input: [agent, added], output }) => (output.kind === 'added') === added.includes(agent.name),
    },
    refusedExactlyWhereItDoesNotRead: {
      description: 'An agent the factory has not added is refused exactly where its file does not read',
      condition: ({ input: [agent, added], output }) =>
        (output.kind === 'refused') === (!added.includes(agent.name) && agent.error !== null),
    },
    shadowedExactlyWhereTheFactoryHasItsName: {
      description: 'An agent that reads and is not added is shadowed exactly where the factory has an agent of its own of that name',
      condition: ({ input: [agent, added, own], output }) =>
        (output.kind === 'shadowed') === (!added.includes(agent.name) && agent.error === null && own.includes(agent.name)),
    },
    addExactlyWhereItReadsIsNotAddedAndIsFoundFirst: {
      description: 'An agent is offered exactly where it is not added, it reads, and the factory has none of its own of that name',
      condition: ({ input: [agent, added, own], output }) =>
        (output.kind === 'add') === (!added.includes(agent.name) && agent.error === null && !own.includes(agent.name)),
    },
  },
});

/** `agentAddOfferOf`'s type, which src/lib/agents.ts takes. */
export type AgentAddOfferOf = Implementation<typeof agentAddOfferSpec>;

const agentRemoveSpec = spec<(row: AddedAgent) => AgentRemove>({
  ensures: {
    removeExactlyWhereNoStepRunsIt: {
      description: 'Remove is offered exactly where no step of the factory runs the agent, or the library no longer holds it',
      condition: ({ input: [row], output }) => (output.kind === 'remove') === !runsHeld(row),
    },
    aMissingAddIsRemovable: {
      description: 'An add the library no longer holds always has Remove, its fix',
      condition: ({ input: [row], output }) => row.state !== 'missing' || output.kind === 'remove',
    },
    keptSaysAStepRunsIt: {
      description: 'An agent a step of the factory runs is kept, and says a step runs it',
      condition: ({ input: [row], output }) => !runsHeld(row) || (output.kind === 'kept' && output.why === 'runs'),
    },
  },
});

/** `agentRemoveOf`'s type, which src/lib/agents.ts takes. */
export type AgentRemoveOf = Implementation<typeof agentRemoveSpec>;
