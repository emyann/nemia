/**
 * The Agents tab of a factory's Stats page: which agent its panel shows, and the day each agent was last edited in the range
 * (`agentShownOf` and `editedOnOf`, apps/web, src/lib/statsAgents.ts). The tab draws a card per agent the `agents` view answers, in its
 * order; the panel shows the agent the address's `row` names, or the first card where the address names none the view has (a stale link,
 * an agent that ran no step in this range), and none where no agent ran. An agent was edited in the range where a mark of the view says
 * so (`kind: 'agent'`, `name` the agent); a card says the latest such day, and `not edited` where there is none.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StatsMark } from 'objects';

/** Whether `name` is one of the agents the view answered. */
const has = (agents: readonly string[], name: string) => agents.some((one) => one === name);

/** Whether `mark` says that `agent` was edited. */
const edits = (mark: StatsMark, agent: string) => mark.kind === 'agent' && mark.name === agent;

/** Whether `day` comes no earlier than `other`: of two UTC days written YYYY-MM-DD, the later sorts last. */
const noEarlier = (day: string, other: string) => [day, other].sort().at(1) === day;

const agentShownOfSpec = spec<(agents: readonly string[], row: string | undefined) => string | null>({
  ensures: {
    noneWithoutAgents: {
      description: 'Where no agent ran, the panel shows none',
      condition: ({ input: [agents], output }) => agents.length > 0 || output === null,
    },
    oneOfTheCards: {
      description: 'Where agents ran, the panel shows one of them',
      condition: ({ input: [agents], output }) => agents.length === 0 || (output !== null && has(agents, output)),
    },
    theAddressKeepsTheChoice: {
      description: 'An agent the address names that ran is the one shown',
      condition: ({ input: [agents, row], output }) => row === undefined || !has(agents, row) || output === row,
    },
    elseTheFirst: {
      description: 'With no choice in the address among the agents that ran, the panel shows the first card',
      condition: ({ input: [agents, row], output }) =>
        (row !== undefined && has(agents, row)) || agents.length === 0 || output === agents.at(0),
    },
  },
});

/** `agentShownOf`'s type, which src/lib/statsAgents.ts takes. */
export type AgentShownOf = Implementation<typeof agentShownOfSpec>;

const editedOnOfSpec = spec<(marks: readonly StatsMark[], agent: string) => string | null>({
  ensures: {
    notEditedWithoutAMark: {
      description: 'An agent no mark says was edited reads as not edited',
      condition: ({ input: [marks, agent], output }) => marks.some((mark) => edits(mark, agent)) || output === null,
    },
    editedWhereAMarkSaysSo: {
      description: 'An agent a mark says was edited reads as edited',
      condition: ({ input: [marks, agent], output }) => !marks.some((mark) => edits(mark, agent)) || output !== null,
    },
    aDayItWasEdited: {
      description: 'The day said is the day of a mark that says the agent was edited',
      condition: ({ input: [marks, agent], output }) =>
        output === null || marks.some((mark) => edits(mark, agent) && mark.day === output),
    },
    theLatest: {
      description: 'The day said is the latest the agent was edited on',
      condition: ({ input: [marks, agent], output }) =>
        output === null || marks.every((mark) => !edits(mark, agent) || noEarlier(output, mark.day)),
    },
  },
});

/** `editedOnOf`'s type, which src/lib/statsAgents.ts takes. */
export type EditedOnOf = Implementation<typeof editedOnOfSpec>;
