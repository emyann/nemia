/**
 * What a step's page says of a node that decides or waits (src/lib/nodeFacts.ts), read from the run's graph and the served codes, never
 * from a sentence or a name: how each step a condition's routes may start stands against the route the condition answered
 * (`routeResult`), and when a route was answered or a wait stood (`nodeClock`). No clock is served for either, so an instant that is not
 * known is null and is never guessed.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepRoute } from 'objects';

/**
 * How what a route leads to stands: `taken`, by the route the condition took; `proposed`, by the one it proposes at its gate; `skipped`, by
 * another route than the one taken; `open`, while the condition has taken none.
 */
export type RouteResult = 'taken' | 'proposed' | 'skipped' | 'open';

const routeResultSpec = spec<(routes: readonly string[], said: StepRoute | null) => RouteResult>({
  ensures: {
    takenByItsRoute: {
      description: 'What one of its routes leads to is taken exactly where the condition took that route',
      condition: ({ input: [routes, said], output }) =>
        (output === 'taken') === (said !== null && said.kind === 'took' && routes.includes(said.route)),
    },
    proposedAtTheGate: {
      description: 'It is proposed exactly where the condition proposes that route at its gate, and is not taken yet',
      condition: ({ input: [routes, said], output }) =>
        (output === 'proposed') === (said !== null && said.kind === 'proposes' && routes.includes(said.route)),
    },
    skippedByAnotherRoute: {
      description: 'It is skipped exactly where the condition took another route, or was itself passed by',
      condition: ({ input: [routes, said], output }) =>
        (output === 'skipped') === (said !== null && (said.kind === 'skipped' || (said.kind === 'took' && !routes.includes(said.route)))),
    },
  },
});

/** `routeResult`'s type, which src/lib/nodeFacts.ts takes. */
export type RouteResultOf = Implementation<typeof routeResultSpec>;

/** What is known of when a node decided or waited, each instant in milliseconds since the epoch. */
export type NodeTimes = {
  /** A condition that answers a route, at once, or a wait, which stands until its conditions are written. */
  readonly kind: 'route' | 'wait';
  /** Whether it is over: its route is taken or proposed, or its wait passed or failed. */
  readonly over: boolean;
  /** When what stands before it was done; null where that is not known, or it is not reached. */
  readonly ready: number | null;
  /** Whether it began as it was ready: not a later try, nor a route a person gave by hand, whose instants nothing serves. */
  readonly began: boolean;
  /** When a condition of it last changed; null for a route, and where none was written. */
  readonly changed: number | null;
};

/** When it ran or waited: `start` null where it is not known, `end` null while it waits or where it is not known. */
export type NodeClock = { readonly start: number | null; readonly end: number | null };

/** When it began, where that is known. */
const beganAt = (times: NodeTimes) => (times.began ? times.ready : null);

const nodeClockSpec = spec<(times: NodeTimes) => NodeClock>({
  /** Instants are whole milliseconds. */
  requires: ({ input: [{ ready, changed }] }) =>
    (ready === null || Number.isSafeInteger(ready)) && (changed === null || Number.isSafeInteger(changed)),
  ensures: {
    aRouteIsOneInstant: {
      description: 'A route answered began and ended as what stands before it was done, where that is known',
      condition: ({ input: [times], output }) =>
        times.kind !== 'route' || !times.over || (output.start === beganAt(times) && output.end === beganAt(times)),
    },
    anUnansweredRouteHasNone: {
      description: 'A route not answered yet has no time',
      condition: ({ input: [times], output }) => times.kind !== 'route' || times.over || (output.start === null && output.end === null),
    },
    aWaitBeginsWhenReady: {
      description: 'A wait began as what stands before it was done, and its beginning is not said where that is not known',
      condition: ({ input: [times], output }) => times.kind !== 'wait' || output.start === beganAt(times),
    },
    aStandingWaitHasNoEnd: {
      description: 'A wait that is not over has no end',
      condition: ({ input: [times], output }) => times.kind !== 'wait' || times.over || output.end === null,
    },
    aWaitEndsAtItsLastChange: {
      description: 'A wait that is over ended as its last condition changed, or as it began where they had all changed before',
      condition: ({ input: [times], output }) => {
        if (times.kind !== 'wait' || !times.over) return true;
        const { changed } = times;
        const start = beganAt(times);
        if (changed === null) return output.end === null;
        return output.end === (start !== null && start > changed ? start : changed);
      },
    },
  },
});

/** `nodeClock`'s type, which src/lib/nodeFacts.ts takes. */
export type NodeClockOf = Implementation<typeof nodeClockSpec>;
