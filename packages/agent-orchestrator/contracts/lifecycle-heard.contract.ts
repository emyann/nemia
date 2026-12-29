/**
 * Whether one selector asks for a line of the feed by its name (agent-orchestrator, src/watch/selector.ts), asked of each selector beside
 * its clauses: a line written for a person is heard by any selector whose clauses hold of it, as ever; a lifecycle event, written for a
 * program, is heard only by one that names it, so nobody who reads the feed today reads the same news twice.
 *
 * A clause asks by name where it takes what it names (`=`, `in`, or the key alone), and never where it leaves it out (`!=`, `notin`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A clause of a selector as this asks of it: its key, whether it takes what it names, and the values it names, none for a key alone. */
export type AskingClause = { readonly key: string; readonly takes: boolean; readonly values: readonly string[] };

/** Whether `clause` takes the lifecycle events by their key. */
const takesLifecycle = (clause: AskingClause) => clause.takes && clause.key === 'lifecycle';

/** Whether `clause` takes the lines of `reason` by its code. */
const takesReason = (clause: AskingClause, reason: string) => clause.takes && clause.key === 'reason' && clause.values.includes(reason);

const lifecycleHeardSpec = spec<(lifecycle: boolean, reason: string, clauses: readonly AskingClause[]) => boolean>({
  ensures: {
    aPersonsLineIsAlwaysHeard: {
      description: 'A line that is no lifecycle event is heard by every selector',
      condition: ({ input: [lifecycle], output }) => lifecycle || output,
    },
    anEventAskedByNameIsHeard: {
      description: 'A lifecycle event is heard by a selector that takes the key lifecycle, or its own reason',
      condition: ({ input: [, reason, clauses], output }) => !clauses.some((c) => takesLifecycle(c) || takesReason(c, reason)) || output,
    },
    anEventNobodyNamedIsNotHeard: {
      description: 'A lifecycle event is not heard by a selector that names neither, one with no clause among them',
      condition: ({ input: [lifecycle, reason, clauses], output }) =>
        !lifecycle || clauses.some((c) => takesLifecycle(c) || takesReason(c, reason)) || !output,
    },
  },
});

/** `lifecycleHeard`'s type, which `src/watch/selector.ts` takes. */
export type LifecycleHeard = Implementation<typeof lifecycleHeardSpec>;
