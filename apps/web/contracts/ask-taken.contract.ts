/**
 * Whether the run's page may offer a step an answer (apps/web, src/lib/asks.ts, `askTaken`, read by `offersOf`): a retry, or a loop's work
 * taken as it stands. The api names the steps that wait on a person (`waitingOnYou`), and names none on a run whose worktree was given
 * back, though such a run takes a person's ask, which brings the worktree back from its branch (the orchestrator's `takesAsks`,
 * packages/agent-orchestrator/contracts/honours-asks.contract.ts). There the step's own state says it waits.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What is read of a run and one step of it. */
export type AskFacts = {
  /** Whether the run was called off. */
  readonly calledOff: boolean;
  /** Whether a person holds the run. */
  readonly held: boolean;
  /** Whether the run's worktrees were given back (`pruned` is there). */
  readonly tornDown: boolean;
  /** Whether the run's files were removed too (`pruned.artifacts` is there). */
  readonly filesGone: boolean;
  /** Whether the api names the step among those that wait on a person (`waitingOnYou`). */
  readonly named: boolean;
  /** Whether the step's own state is one that waits on a person (`waitsOnPerson`). */
  readonly waits: boolean;
};

const askTakenSpec = spec<(facts: AskFacts) => boolean>({
  ensures: {
    noneCalledOffOrHeld: {
      description: 'A run called off or held is offered no answer: the api refuses every one',
      condition: ({ input: [facts], output }) => !(facts.calledOff || facts.held) || !output,
    },
    noneOnceItsFilesAreGone: {
      description: 'A torn-down run whose files were removed too is offered no answer: what its steps handed on cannot be made again',
      condition: ({ input: [facts], output }) => !(facts.tornDown && facts.filesGone) || !output,
    },
    aTornDownRunIsAnswered: {
      description: 'A torn-down run that kept its files is offered an answer exactly for a step whose own state waits on a person',
      condition: ({ input: [facts], output }) =>
        facts.calledOff || facts.held || !facts.tornDown || facts.filesGone || output === (facts.named || facts.waits),
    },
    aStandingRunIsAnsweredAsNamed: {
      description: 'Any other run is offered an answer exactly for a step the api says waits on a person',
      condition: ({ input: [facts], output }) => facts.calledOff || facts.held || facts.tornDown || output === facts.named,
    },
  },
});
export type AskTaken = Implementation<typeof askTakenSpec>;
