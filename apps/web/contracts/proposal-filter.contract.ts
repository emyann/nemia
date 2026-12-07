/**
 * What the board decides of a factory's proposals when a person filters them (apps/web, src/lib/proposals.ts): whether one proposal is
 * shown under the choices the page's address holds (`proposalShown`), the rail's five groups each holding at most one choice, the
 * groups combined.
 *
 * Status is the proposal's phase, or `widens`, a proposal that widens access; Proposer is who proposed it, the user's name (`owner`
 * where the record names none) or the agent's; Workflow, Agent and Factory are the names of the objects of that kind it changes.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ProposalPhase } from 'objects';

/** The Status group's choices: one phase, or `widens`, the proposals that widen access. */
export type ProposalStatusChoice = ProposalPhase | 'widens';

/** The rail's five groups, by the key each has in the page's address. */
export type ProposalFilterGroup = 'status' | 'proposer' | 'workflow' | 'agent' | 'factory';

/** What the filter reads of a proposal: its phase, whether it widens access, who proposed it, and the objects of each kind it changes. */
export type ProposalFilterFacts = {
  readonly phase: ProposalPhase;
  readonly widens: boolean;
  readonly proposer: string;
  readonly workflows: readonly string[];
  readonly agents: readonly string[];
  readonly factories: readonly string[];
};

/** The choices the page's address holds: at most one a group, absent where the group shows everything. */
export type ProposalFilterChoice = {
  readonly status?: ProposalStatusChoice;
  readonly proposer?: string;
  readonly workflow?: string;
  readonly agent?: string;
  readonly factory?: string;
};

/** Whether `facts` holds the Status choice `status`: its phase, or, for `widens`, that it widens access. */
const statusHolds = (facts: ProposalFilterFacts, status: ProposalStatusChoice) =>
  status === 'widens' ? facts.widens : facts.phase === status;

/** Whether `facts` holds every group `choice` chooses in. */
const everyChoiceHolds = (facts: ProposalFilterFacts, choice: ProposalFilterChoice) =>
  (choice.status === undefined || statusHolds(facts, choice.status)) &&
  (choice.proposer === undefined || facts.proposer === choice.proposer) &&
  (choice.workflow === undefined || facts.workflows.includes(choice.workflow)) &&
  (choice.agent === undefined || facts.agents.includes(choice.agent)) &&
  (choice.factory === undefined || facts.factories.includes(choice.factory));

const proposalShownSpec = spec<(facts: ProposalFilterFacts, choice: ProposalFilterChoice) => boolean>({
  ensures: {
    nothingChosenShowsAll: {
      description: 'With no choice in any group, every proposal is shown',
      condition: ({ input: [, choice], output }) =>
        !(
          choice.status === undefined &&
          choice.proposer === undefined &&
          choice.workflow === undefined &&
          choice.agent === undefined &&
          choice.factory === undefined
        ) || output,
    },
    otherPhaseHidden: {
      description: 'A phase chosen under Status hides a proposal in another phase',
      condition: ({ input: [facts, choice], output }) =>
        !(choice.status !== undefined && choice.status !== 'widens' && facts.phase !== choice.status) || !output,
    },
    narrowHiddenUnderWidens: {
      description: 'Widens chosen under Status hides a proposal that does not widen access, whatever its phase',
      condition: ({ input: [facts, choice], output }) => !(choice.status === 'widens' && !facts.widens) || !output,
    },
    otherProposerHidden: {
      description: 'A proposer chosen hides a proposal someone else proposed',
      condition: ({ input: [facts, choice], output }) =>
        !(choice.proposer !== undefined && facts.proposer !== choice.proposer) || !output,
    },
    workflowNotChangedHidden: {
      description: 'A workflow chosen hides a proposal that changes no workflow of that name',
      condition: ({ input: [facts, choice], output }) =>
        !(choice.workflow !== undefined && !facts.workflows.includes(choice.workflow)) || !output,
    },
    agentNotChangedHidden: {
      description: 'An agent chosen hides a proposal that changes no agent of that name',
      condition: ({ input: [facts, choice], output }) =>
        !(choice.agent !== undefined && !facts.agents.includes(choice.agent)) || !output,
    },
    factoryNotChangedHidden: {
      description: 'A factory chosen hides a proposal that changes no factory of that name',
      condition: ({ input: [facts, choice], output }) =>
        !(choice.factory !== undefined && !facts.factories.includes(choice.factory)) || !output,
    },
    shownWhereEveryChoiceHolds: {
      description: 'A proposal that holds the choice of every group chosen in is shown: the groups combine, and nothing else hides it',
      condition: ({ input: [facts, choice], output }) => !everyChoiceHolds(facts, choice) || output,
    },
  },
});
export type ProposalShown = Implementation<typeof proposalShownSpec>;
