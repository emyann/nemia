/**
 * Whether two followers of one parent can never both run in one run (agent-orchestrator, src/workspace/workspace.ts, `routedApart`):
 * each is started by a route of the same condition (its `routes:`, which names each node a route starts), and no route starts both. A run
 * takes one route of a condition, so such followers are never siblings at work beside each other, and the one taken continues its parent's
 * line of work as an only follower would (`ranShape`, `workspacePlan`): build's `implement` (started on `spec`) and `start-parts` (started
 * on `cut`) after `next`. A follower no condition starts may run beside any, and is never apart.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A follower as its routing reads: the condition whose routes start it (null where none does), and the routes of that condition that
 * start it (null where none does).
 */
export type Routed = { readonly condition: string | null; readonly routes: readonly string[] | null };

/** Whether both are started by one and the same condition. */
const sameCondition = (a: Routed, b: Routed) => a.condition !== null && a.condition === b.condition;

/** Whether some route starts both. */
const shareRoute = (a: readonly string[], b: readonly string[]) => a.some((route) => b.includes(route));

const routedApartSpec = spec<(a: Routed, b: Routed) => boolean>({
  ensures: {
    apartOnlyAfterOneCondition: {
      description: 'Two followers are apart only where routes of one and the same condition start both',
      condition: ({ input: [a, b], output }) => !output || sameCondition(a, b),
    },
    neverApartWithoutARoute: {
      description: 'A follower no route starts is apart from none',
      condition: ({ input: [a, b], output }) => !output || (a.routes !== null && b.routes !== null),
    },
    apartExactlyWhenNoRouteShared: {
      description:
        'Two followers started by routes of one condition are apart exactly when no route starts both: one run takes one route',
      condition: ({ input: [a, b], output }) =>
        !(sameCondition(a, b) && a.routes !== null && b.routes !== null) || output === !shareRoute(a.routes, b.routes),
    },
  },
});

/** `routedApart`'s type, which `src/workspace/workspace.ts` takes. */
export type RoutedApart = Implementation<typeof routedApartSpec>;
