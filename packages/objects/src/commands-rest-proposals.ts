/**
 * The words of judging a proposal: `nemia proposals approve` and `nemia proposals decline`. The api serves each endpoint with a handler
 * of its own and judges who calls: an approval by the caller's roles and the changes the proposal makes, a decline by its roles. Both
 * link their endpoint, so the MCP port has their tools and Nemia's shell its allow. Pure.
 */
import type { CommandWords, Flag, Spec } from './command.ts';

/** What judges a proposal: approve or decline. */
type Judgement = 'approve' | 'decline';

/** How `nemia proposals <judgement>` is typed, as its refusals end on it. */
const shapeOf = (judgement: Judgement) => `nemia proposals ${judgement} <name> [-n <factory>]`;

/** `-n` and `--namespace`, the factory the proposal is in, refused in the words of `judgement`. */
const namespaceFlags = (judgement: Judgement) =>
  ['-n', '--namespace'].map(
    (flag) =>
      ({
        flag,
        kind: 'name',
        key: 'namespace',
        takes: `${flag} takes the factory the proposal is in: ${shapeOf(judgement)}.`,
        twice: `nemia proposals ${judgement} takes -n once: one factory.`,
      }) satisfies Flag,
  );

/** The words a judgement of a proposal parses: its name, and the factory it is in. */
const judgeSpec = (judgement: Judgement) =>
  ({
    positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
    flags: namespaceFlags(judgement),
    unknown: (arg) =>
      arg.startsWith('-')
        ? `nemia proposals ${judgement} does not take ${arg}: ${shapeOf(judgement)}.`
        : `nemia proposals ${judgement} takes one proposal, and ${arg} is one more: ${shapeOf(judgement)}, once per proposal.`,
    missing: `nemia proposals ${judgement} takes the proposal's name: ${shapeOf(judgement)}; list them with nemia get proposals -n <factory>.`,
  }) satisfies Spec;

/** `nemia proposals approve <name> [-n <factory>]`: a waiting proposal approved, and applied as it says. */
export const PROPOSALS_APPROVE_WORDS = {
  name: 'proposals approve',
  usage: '<name> [-n <factory>]',
  help: [
    'approve a waiting proposal, where your roles grant it: it applies',
    'once approved, or once its run has succeeded. Prints its name, its phase',
    'and whether it widens access; nemia get proposals -n <factory> lists them',
  ],
  spec: judgeSpec('approve'),
  writes: true,
  class: 'act',
  served: [{ endpoint: 'proposals.approve' }],
} as const satisfies CommandWords;

/** `nemia proposals decline <name> [-n <factory>]`: a waiting proposal declined, nothing of it applied. */
export const PROPOSALS_DECLINE_WORDS = {
  name: 'proposals decline',
  usage: '<name> [-n <factory>]',
  help: [
    'decline a waiting proposal, where your roles grant it: nothing of it is',
    'applied, and who declined it is recorded. Prints its name and its phase',
  ],
  spec: judgeSpec('decline'),
  writes: true,
  class: 'act',
  served: [{ endpoint: 'proposals.decline' }],
} as const satisfies CommandWords;

/** The proposal commands' words, in the order the help lists them. */
export const REST_PROPOSAL_WORDS = [PROPOSALS_APPROVE_WORDS, PROPOSALS_DECLINE_WORDS] as const satisfies readonly CommandWords[];
