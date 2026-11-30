/**
 * Whether two followers of one parent can never both run in one run (agent-orchestrator, src/workspace/workspace.ts, `routedApart`):
 * each runs on a route of the same condition (`when:`, the one condition in its `after:`), and no route is one both run on. A run takes
 * one route of a condition, so such followers are never siblings at work beside each other, and the one taken continues its parent's line
 * of work as an only follower would (`ranShape`, `workspacePlan`): build's `implement` (`when: spec`) and `start-parts` (`when: cut`)
 * after `next`. A follower that runs on every route (no `when:`), or after another condition, may run beside any, and is never apart.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A follower as its routing reads: the condition in its `after:` (null where it waits on none), and the routes of it it runs on (its
 * `when:`, null where it names none and runs on every route).
 */
export type Routed = { readonly condition: string | null; readonly when: readonly string[] | null };

/** Whether both follow one and the same condition. */
const sameCondition = (a: Routed, b: Routed) => a.condition !== null && a.condition === b.condition;

/** Whether some route is one both run on, where both name their routes. */
const shareRoute = (a: readonly string[], b: readonly string[]) => a.some((route) => b.includes(route));

const routedApartSpec = spec<(a: Routed, b: Routed) => boolean>({
  ensures: {
    apartOnlyAfterOneCondition: {
      description: 'Two followers are apart only where both run on routes of one and the same condition',
      condition: ({ input: [a, b], output }) => !output || sameCondition(a, b),
    },
    neverApartFromEveryRoute: {
      description: 'A follower that runs on every route of its condition (no `when:`) is apart from none',
      condition: ({ input: [a, b], output }) => !output || (a.when !== null && b.when !== null),
    },
    apartExactlyWhenNoRouteShared: {
      description:
        'Two followers of one condition that each name their routes are apart exactly when no route is one both run on: one run takes one route',
      condition: ({ input: [a, b], output }) =>
        !(sameCondition(a, b) && a.when !== null && b.when !== null) || output === !shareRoute(a.when, b.when),
    },
  },
});

/** `routedApart`'s type, which `src/workspace/workspace.ts` takes. */
export type RoutedApart = Implementation<typeof routedApartSpec>;
