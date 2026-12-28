/**
 * A condition and a wait of a made-up workflow, in each place they stand, as their parts are told them (`ViewContext.data`): read off a
 * graph and served checks by the board's own reading (`lib/nodeFacts`), so a story draws what a page would.
 */
import type { StepRoute } from 'objects';
import type { RunDetail } from '../../src/lib/runView';
import { conditionsShownOf, routeShownOf } from '../../src/lib/nodeFacts';
import { SEVERAL } from './remedies';
import { CODES, conditionCheck, stepOf, tryOf, type ConditionSaid } from './steps';

/** The condition's name. */
export const CHOICE = 'choose';

/** What its routes start: `build` by one, `split` by another, `notes` by both, and the run's end by a third. */
export const CHOICE_GRAPH = {
  roots: ['design'],
  edges: [
    { from: 'design', to: CHOICE, kind: 'after' },
    { from: CHOICE, to: 'build', kind: 'route', route: 'small' },
    { from: CHOICE, to: 'notes', kind: 'route', route: 'small' },
    { from: CHOICE, to: 'split', kind: 'route', route: 'large' },
    { from: CHOICE, to: 'notes', kind: 'route', route: 'large' },
  ],
  nodes: [
    { name: 'design', kind: 'step' },
    { name: CHOICE, kind: 'condition', ends: ['nothing'] },
    { name: 'build', kind: 'step' },
    { name: 'notes', kind: 'step' },
    { name: 'split', kind: 'workflow', workflow: 'parts' },
  ],
} satisfies RunDetail['graph'];

/** The condition as it stands with `route`, none answered where null. */
export const choiceAt = (route: StepRoute | null) => {
  const codes = route === null ? CODES.come : CODES.succeeded;
  const message = route === null ? 'waiting' : `routed: ${route.route}`;
  return { ...stepOf(codes, [{ ...tryOf(1, codes, true, null), taskId: null, attempts: { count: 0, latest: null }, message }]), name: CHOICE, taskId: null, filed: null, message, ...(route && { route }) };
};

/** The route its part is told, for a condition that says `route`. */
export const routeTold = (route: StepRoute | null) => ({ step: CHOICE, route: routeShownOf({ graph: CHOICE_GRAPH }, choiceAt(route)) });

const BUILD = { subject: 'build 142', link: 'https://builds.example.com/acme/shop/builds/142' };

/** Each condition of a wait a story draws, by its name: its status, and what its writer said. */
const CONDITIONS = {
  turn: ['True', { reason: 'Free', message: 'Nothing else is in the way.' }],
  tests: ['True', { reason: 'Passed', message: 'Every test of build 142 passed.', ...BUILD }],
  released: ['True', { reason: 'Released', message: `Build 142 is live: ${BUILD.link}`, ...BUILD }],
  announced: [null, undefined],
  signed: ['False', { reason: 'Refused', message: 'The signature of build 142 does not match its key.', blocker: SEVERAL }],
  deployed: [
    'Unknown',
    {
      reason: 'Queued',
      message: 'Third in the queue.',
      byHand: {
        reason: 'Down',
        program: 'deploy-watch',
        message: 'its last run failed: read why with the program',
        command: 'nemia condition shop-the-basket-keeps-its-items-lgll publish deployed --status True',
      },
    },
  ],
  'the-pages-of-every-storefront': [
    'Unknown',
    {
      reason: 'WaitingForTheSlowestOfTheRunners',
      subject: 'build 142 of the storefront on the release branch',
      link: `${BUILD.link}/attempts/3/logs/the-storefront-and-the-basket-and-the-checkout`,
      message:
        'The pages of the basket, the checkout and the account are drawn at four widths, and each is compared with the one a person said yes to.\n\nTwo runners are done; the third still draws the account, which holds the most pages, and says nothing of how long it needs.',
    },
  ],
} as const satisfies Record<string, readonly ['True' | 'False' | 'Unknown' | null, ConditionSaid | undefined]>;

/** A condition of `CONDITIONS`, by its name. */
export type ConditionName = keyof typeof CONDITIONS;

/** The conditions the part of a wait on `names` is told, each as it stands in `CONDITIONS`. */
export const conditionsTold = (names: readonly ConditionName[]) => {
  const step = stepOf(CODES.checking, [tryOf(1, CODES.checking, false, null)]);
  const checks = names.map((name) => conditionCheck(name, CONDITIONS[name][0], CONDITIONS[name][1]));
  return { step: 'publish', conditions: conditionsShownOf({ ...step, checking: 'condition', name: 'publish', spec: { waitsFor: [...names] } as never, checks }) };
};
