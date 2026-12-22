/**
 * Whether a step ticks the engine again before it ends, rather than wait for a wake (agent-orchestrator, src/tick/tick.verb.ts,
 * `passMoved`): exactly when the step moved something whose next move only another engine tick makes. The runtime acted on a task
 * (`TickReport.actions`), which may have freed a slot; a run filed a task, which the runtime's next tick admits; or the runtime admitted
 * a task, which its next tick starts, the store paused or not, since a pause holds admission alone. The hand-off a filed task makes —
 * filed, then admitted, then started — is one step and two ticks, with no floor between them; past the step's bound on ticks
 * (`ENGINE_AGAIN`), the controller ticks it after its floor.
 *
 * It decides when the engine ticks, never what it does: a tick read again at once reads the store afresh and decides on that alone.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a pass moved, as the run controller reads it off the pass: the runtime's actions that did something, the tasks it reported
 * admitted and not yet started, less those whose move it refused, and the tasks the runs filed.
 */
export type PassMoves = {
  readonly actions: number;
  readonly admitted: number;
  readonly filed: number;
};

const passMovedSpec = spec<(moves: PassMoves) => boolean>({
  requires: ({ input: [m] }) => m.actions >= 0 && m.admitted >= 0 && m.filed >= 0,
  ensures: {
    actedPassesAgain: {
      description: 'A pass in which the runtime acted on a task is followed at once by another, which reads what the act left',
      condition: ({ input: [m], output }) => (m.actions > 0 ? output : true),
    },
    filedPassesAgain: {
      description: 'A pass that filed a task is followed at once by the one whose runtime pass admits it',
      condition: ({ input: [m], output }) => (m.filed > 0 ? output : true),
    },
    admittedPassesAgain: {
      description: 'A pass that left a task admitted is followed at once by the one that starts it',
      condition: ({ input: [m], output }) => (m.admitted > 0 ? output : true),
    },
    quietWaits: {
      description: 'A pass that moved nothing waits for a write or its backstop',
      condition: ({ input: [m], output }) => (m.actions === 0 && m.filed === 0 && m.admitted === 0 ? !output : true),
    },
  },
});

/** `passMoved`'s type, which `src/tick/tick.verb.ts` takes. */
export type PassMovedOf = Implementation<typeof passMovedSpec>;
