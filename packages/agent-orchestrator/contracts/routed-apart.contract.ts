/**
 * Whether two followers of one parent can never work beside each other in one run (agent-orchestrator, src/workspace/workspace.ts,
 * `routedApart`). Either one of them works in no workspace (a card, a workflow or a wait node), so it is no line of work and the other is
 * its parent's only one: a card node that files cards beside a step takes no branch from it. Or
 * each is started by a route of the same condition (its `routes:`, which names each node a route starts), and no route starts both. A run
 * takes one route of a condition, so such followers are never siblings at work beside each other, and the one taken continues its parent's
 * line of work as an only follower would (`ranShape`, `workspacePlan`): build's `implement` (started on `spec`) and `start-parts` (started
 * on `cut`) after `next`. Of two that each work in a workspace, one no condition starts may run beside the other, and is not apart.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A follower as its routing reads: whether it works in a workspace (a session or a command does), the condition whose routes start it
 * (null where none does), and the routes of that condition that start it (null where none does).
 */
export type Routed = { readonly works: boolean; readonly condition: string | null; readonly routes: readonly string[] | null };

/** Whether both are started by one and the same condition. */
const sameCondition = (a: Routed, b: Routed) => a.condition !== null && a.condition === b.condition;

/** Whether some route starts both. */
const shareRoute = (a: readonly string[], b: readonly string[]) => a.some((route) => b.includes(route));

/** Whether both work in a workspace. */
const bothWork = (a: Routed, b: Routed) => a.works && b.works;

const routedApartSpec = spec<(a: Routed, b: Routed) => boolean>({
  ensures: {
    apartWhereOneWorksNowhere: {
      description: 'A follower that works in no workspace is apart from every other: it is no line of work beside it',
      condition: ({ input: [a, b], output }) => bothWork(a, b) || output,
    },
    apartOnlyAfterOneCondition: {
      description: 'Two followers that both work are apart only where routes of one and the same condition start both',
      condition: ({ input: [a, b], output }) => !(bothWork(a, b) && output) || sameCondition(a, b),
    },
    neverApartWithoutARoute: {
      description: 'Of two followers that both work, one no route starts is not apart from the other',
      condition: ({ input: [a, b], output }) => !(bothWork(a, b) && output) || (a.routes !== null && b.routes !== null),
    },
    apartExactlyWhenNoRouteShared: {
      description:
        'Two followers that both work, started by routes of one condition, are apart exactly when no route starts both: one run takes one route',
      condition: ({ input: [a, b], output }) =>
        !(bothWork(a, b) && sameCondition(a, b) && a.routes !== null && b.routes !== null) || output === !shareRoute(a.routes, b.routes),
    },
  },
});

/** `routedApart`'s type, which `src/workspace/workspace.ts` takes. */
export type RoutedApart = Implementation<typeof routedApartSpec>;
