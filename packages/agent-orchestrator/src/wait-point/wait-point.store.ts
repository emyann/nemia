/**
 * The wait point's effectful half: what completes a gate, a hold or a release, and takes a gate's approval back, through the Run door and
 * no other way (`test/wait-point.test.ts`). A `Context.Reference` as `RunDoor` is, whose default reads the Run door when a method runs, so
 * no program has to provide it and a test that gives `runDoorMemory()` reaches the wait point over that memory. Each completion writes the
 * record it wrote before the wait point, under the same key.
 */
import { Context, Effect } from 'effect';
import type { Actor } from 'objects';
import type { GateWait, HoldWait, ReleaseWait, WaitState, WaitToken } from '../../contracts/wait-point.contract.ts';
import { RunId } from '../record/record.model.ts';
import type { TakenBack } from '../record/record.ts';
import { RunDoor, type RunDoorShape } from '../runs/runs.store.ts';
import { stateOf, type Waited } from './wait-point.ts';

/** What completes a gate: when a person approved, the words they gave, the caps they set, and who they are, as the approval's file says. */
export type GateResult = { at: string; message?: string; budgets?: Record<string, number>; actor?: Actor };

/** What completes a hold: the moment of the hold lifted (one put again since stays), and who lifted it where known. */
export type HoldResult = { at: string; actor?: Actor };

/** What completes a release: who released the run's waiters, where known. */
export type ReleaseResult = { actor?: Actor };

type Door = RunDoorShape;

/** What \`use\` does of the Run door, read when it runs. */
const onDoor = <A, E, R>(use: (door: Door) => Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    return yield* use(yield* RunDoor);
  });

/** The wait point's shape: its read, its completions, the take-back of a gate and the fresh look at a hold. */
export type WaitPointShape = {
  /** Where a wait of a run stands, off the run the pass already read. */
  readonly state: (token: WaitToken, run: Waited) => Effect.Effect<WaitState>;
  /** Complete a gate with a person's approval: answers what writing it did (the ask `approve-<step>-<try>`). */
  readonly approve: (token: GateWait, value: GateResult) => ReturnType<Door['asks']['write']>;
  /** Complete a hold: lifted only while it stands as read, answered true once. */
  readonly lift: (token: HoldWait, value: HoldResult) => ReturnType<Door['holds']['lift']>;
  /** Complete a release, once: the release written, or null where one already stands. */
  readonly release: (token: ReleaseWait, value: ReleaseResult) => ReturnType<Door['released']['put']>;
  /** Take a gate's approval back, set aside as it is, never deleted: where it went, or null where it was spent since. */
  readonly takeBack: (token: GateWait, takenBack: TakenBack) => ReturnType<Door['asks']['takeBack']>;
  /** Whether a hold's file is still there, read as a hold or not: the fresh look a lift that lost a race makes. */
  readonly holdStands: (token: HoldWait) => ReturnType<Door['holds']['stands']>;
};

/**
 * The wait point, shaped as Effect's `DurableDeferred` (a named wait, a token, a result completed by code outside the run): a gate, a
 * hold and a release, each named by its token and completed by its result. Its default is over the Run door.
 */
export const WaitPoint = Context.Reference<WaitPointShape>('agent-orchestrator/WaitPoint', {
  defaultValue: () =>
    ({
      state: (token, run) => Effect.sync(() => stateOf(token, run)),
      approve: (token, value) =>
        onDoor((door) =>
          door.asks.write(RunId.read(token.run), { kind: 'approve', of: 'gate', ask: { step: token.step, try: token.try, ...value } }),
        ),
      lift: (token, value) => onDoor((door) => door.holds.lift(RunId.read(token.run), value.at, value.actor)),
      release: (token, value) => onDoor((door) => door.released.put(RunId.read(token.run), value.actor)),
      takeBack: (token, takenBack) =>
        onDoor((door) => door.asks.takeBack(RunId.read(token.run), { of: 'gate', step: token.step, n: token.try }, takenBack)),
      holdStands: (token) => onDoor((door) => door.holds.stands(RunId.read(token.run))),
    }) satisfies WaitPointShape,
});
