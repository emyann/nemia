/**
 * The words of judging a proposal: `nemia proposals approve` and `nemia proposals decline`. The api serves each endpoint with a handler
 * of its own and judges who calls: an approval by the caller's roles and the changes the proposal makes, a decline by its roles, with the
 * words that say why where some are given. Both
 * link their endpoint, so the MCP port has their tools and Nemia's shell its allow. Pure.
 */
import type { Args, CommandWords, Flag, Spec } from './command.ts';
import { DECIDED_HELP, DECIDED_USAGE, decidedBoth, decidedFlags } from './commands-decided.ts';
import { DECLINE_WORDS_MOST, declineWordsRefusal } from './proposal.ts';

/** What judges a proposal: approve or decline. */
type Judgement = 'approve' | 'decline';

/** What each judgement is typed with, after its name: a decline takes the words that say why. */
const USAGE = {
  approve: `<name> [-n <factory>] ${DECIDED_USAGE}`,
  decline: `<name> [-n <factory>] [--message <words>] ${DECIDED_USAGE}`,
} as const satisfies Record<Judgement, string>;

/** How `nemia proposals <judgement>` is typed, as its refusals end on it. */
const shapeOf = (judgement: Judgement) => `nemia proposals ${judgement} ${USAGE[judgement]}`;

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

/** `--message`, why the proposal is declined, given once. */
const MESSAGE_FLAG = {
  flag: '--message',
  kind: 'text',
  key: 'message',
  takes: `--message takes why it is declined: ${shapeOf('decline')}.`,
  twice: 'nemia proposals decline takes --message once: say it all in one.',
} as const satisfies Flag;

/** Why the words of a decline are refused before it is sent, as the api would refuse them; null where they are taken or not given. */
const messageRefused = ({ message }: Args) =>
  typeof message === 'string' ? (declineWordsRefusal(message, DECLINE_WORDS_MOST) ?? null) : null;

/** `--own` and `--word-of`, whose decision the judgement was, as its refusals say them. */
const decidedOf = (judgement: Judgement) => decidedFlags(`nemia proposals ${judgement}`, `nemia proposals ${judgement} <name>`);

/** The words a judgement of a proposal parses: its name, the factory it is in, and the flags it takes `besides`. */
const judgeSpec = (judgement: Judgement, besides: readonly Flag[] = []) =>
  ({
    positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
    flags: [...namespaceFlags(judgement), ...besides],
    unknown: (arg) =>
      arg.startsWith('-')
        ? `nemia proposals ${judgement} does not take ${arg}: ${shapeOf(judgement)}.`
        : `nemia proposals ${judgement} takes one proposal, and ${arg} is one more: ${shapeOf(judgement)}, once per proposal.`,
    missing: `nemia proposals ${judgement} takes the proposal's name: ${shapeOf(judgement)}; list them with nemia get proposals -n <factory>.`,
  }) satisfies Spec;

/** `nemia proposals approve <name> [-n <factory>]`: a waiting proposal approved, and applied as it says. */
export const PROPOSALS_APPROVE_WORDS = {
  name: 'proposals approve',
  usage: USAGE.approve,
  help: [
    'approve a waiting proposal, where your roles grant it: it applies',
    'once approved, or once its run has succeeded. Prints its name, its phase',
    'and whether it widens access; nemia get proposals -n <factory> lists them.',
    ...DECIDED_HELP,
  ],
  spec: judgeSpec('approve', decidedOf('approve')),
  check: decidedBoth,
  writes: true,
  class: 'act',
  served: [{ endpoint: 'proposals.approve' }],
} as const satisfies CommandWords;

/**
 * `nemia proposals decline <name> [-n <factory>] [--message <words>] [--own | --word-of <user>]`: a waiting proposal declined, nothing of
 * it applied.
 */
export const PROPOSALS_DECLINE_WORDS = {
  name: 'proposals decline',
  usage: USAGE.decline,
  help: [
    'decline a waiting proposal, where your roles grant it: nothing of it is',
    'applied, and who declined it is recorded, with why where --message says',
    'it, which its proposer reads on it and on the feed. Prints its name and',
    'its phase.',
    ...DECIDED_HELP,
  ],
  spec: judgeSpec('decline', [MESSAGE_FLAG, ...decidedOf('decline')]),
  check: (args) => messageRefused(args) ?? decidedBoth(args),
  writes: true,
  class: 'act',
  served: [{ endpoint: 'proposals.decline' }],
} as const satisfies CommandWords;

/** The proposal commands' words, in the order the help lists them. */
export const REST_PROPOSAL_WORDS = [PROPOSALS_APPROVE_WORDS, PROPOSALS_DECLINE_WORDS] as const satisfies readonly CommandWords[];
