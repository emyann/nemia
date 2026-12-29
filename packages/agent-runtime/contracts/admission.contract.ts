/**
 * Which queued tasks a pass admits, and why each other one waits (agent-runtime, src/core/admission.ts, `admitOne`, what
 * `admitting` decides of each waiter in turn): the per-pool ceiling (`maxConcurrent`, or a pool's own, `poolCeilings`, which may be
 * none: a pool no ceiling bounds, whose tasks never wait for a slot, as a namespace with no ResourceQuota on its pods is bounded by
 * its node's allocatable alone), and beside it the machine's memory, as
 * Kubernetes' scheduler admits a Pod on a node only while the requests of what runs there fit the node's allocatable memory. A task's
 * need is its memory request, `resources.requests.memory`, else its limit (Kubernetes gives a container that names a limit and no
 * request a request equal to its limit), else nothing.
 *
 * Two readings of the machine bound what is admitted, both off one reading per pass (`MachineMemory`), the floor kept for the daemon
 * and the machine (`reservedBytes`) taken off each, the second less what they use of it already:
 *
 * - the requests: what every task holding a slot needs, and what this pass admits, within the machine's total less the floor — what
 *   is promised, so a session at work that has not yet grown to its request is counted at it;
 * - the memory available now: what this pass admits, and what holds a slot with no process yet (admitted, or starting), within the
 *   memory the kernel says is available less what is left of the floor — what the machine has, so a process the runtime did not start is
 *   counted. The daemon's own memory is off the available memory already, so where a slice tells the tasks' memory from the rest, what is
 *   used outside it fills the floor first, and only the floor's remainder is kept off; with no slice, the whole floor.
 *
 * Room is kept for the turns of a priority or higher (`KeptRoom`, the engine's `keptRoom`): places beyond each pool's ceiling and
 * memory within the room, which a waiter below that priority is never admitted into, as a ResourceQuota scoped to a PriorityClass
 * bounds what the pods of the other classes consume. Kubernetes keeps such capacity free by placeholder pods it preempts
 * (overprovisioning); the runtime stops nothing that runs, so the room is kept by admission alone, never taken back. A waiter that may
 * take kept room (`kept`) takes a kept place before a place under the ceiling, so the work below it keeps the ceiling's full count while
 * no more of them run than there are kept places; one beyond them counts under the ceiling like any other.
 *
 * The kept memory, never a kept place, may be lent to the tasks of the pools the engine names (`lent`, `keptRoom.memoryLentTo`): short
 * work that gives it back as it ends. A lent waiter takes a place under its own pool's ceiling and may start in the kept memory, which
 * is not counted as used by it: the waiters it is withheld from still see the whole of it kept, so they never fill what the lent task
 * gives back, and a turn that may take kept room, of a higher priority, holds its need against the lent waiters behind it, but one of a
 * small need (`SMALL_NEED_BYTES` or less), which may start in the kept memory even then.
 *
 * Where the engine makes its tasks' scopes in a slice (`cgroupParent`), the slice the kernel holds them to bounds them too, as the
 * kubelet holds every Pod together to the node's allocatable memory: the requests of what holds a slot within the slice's ceiling, and
 * the newcomers with what holds a slot and has no process yet within what the slice has left now (its ceiling less its working set,
 * the kubelet's `memory.available`), no floor taken off either, since the ceiling is already what the slice may take.
 *
 * A waiter that waits for memory keeps its turn: the memory it needs is held for it against every waiter after it of a lower
 * priority, as Kubernetes' scheduler tracks the resources reserved for a Pod it has nominated, so a smaller task of a lower priority
 * never takes, one pass after another, the room a higher one waits for. What the holders of a higher priority than the later waiter
 * give back as they end comes off what is held, since the waiter ahead can take that instead: the later one then takes room free now
 * only where the need ahead still fits once they have ended. A holder that never ends (a long-lived task) gives nothing back. A waiter of
 * the same priority may still pass it where it fits, as a scheduler goes on to the next Pod. A need no room could give even once every
 * holder ended (above the room before the pass and the holders' needs, the machine's total less the floor, or the slice's ceiling) holds
 * nothing, or it would hold every lower turn back for good. A waiter of a small need (`SMALL_NEED_BYTES` or less) is not held back by what
 * is held: it starts in the room free now, less the kept memory it may not take, since the waiter ahead is
 * still judged first on every pass, and such tasks delay it only by the memory they have at work, which they give back soon (why, and how
 * much at a high ceiling, is said at the bound). Which needs are held for a waiter is the pass's to sum (`aheadBytes`); what one waiter
 * does with them is the law here.
 *
 * Pure: the pass hands it the tasks holding a slot and the queued tasks in the order a free slot goes to them (`byTurn`), and journals
 * what it returns. Nothing is carried between passes: the next pass reads the machine again.
 *
 * The laws are `admitOne`'s, each a fact of one waiter: a law of the whole pass sums over its waiters, which the verifier proves only
 * through a loop's invariant written in the code, and the code imports nothing of the verifier. What the whole pass keeps is held by
 * `test/admission.test.ts`, on passes the test builds.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import { SMALL_NEED_BYTES } from '../src/core/small-need.ts';

/**
 * The slice the engine's scopes are made in, as one pass read it, in bytes: its ceiling (`memory.max`) and its working set
 * (`memory.current` less the `inactive_file` of its `memory.stat`, the file-backed memory the kernel reclaims first, as the kubelet
 * leaves it out of `memory.available`).
 */
export type SliceMemory = { readonly maxBytes: number; readonly usedBytes: number };

/**
 * The machine as one pass read it: its total memory and the memory the kernel says is available (MemTotal, MemAvailable), the
 * floor the engine keeps for the daemon and the machine (`reservedBytes`, kubelet's system-reserved), each in bytes, and the slice its
 * scopes are made in (`slice`), absent where the engine names none, the slice has no ceiling, or its files could not be read.
 */
export type MachineMemory = {
  readonly totalBytes: number;
  readonly availableBytes: number;
  readonly reservedBytes: number;
  readonly slice?: SliceMemory;
};

/**
 * The room kept for the turns of a priority or higher, as one pass holds it: the places kept in each pool beyond its ceiling
 * (`slots`) and the memory kept within the machine's room (`bytes`), each nothing where none is kept. The tasks that may take it are
 * the pass's to tell (`Holder.kept`, `Waiter.kept`).
 */
export type KeptRoom = { readonly slots: number; readonly bytes: number };

/**
 * A task holding a slot (`holdsSlot`): its pool, its need in bytes, whether its process is there to be counted in what is
 * available, whether its turn may take kept room (`kept`), so it holds a kept place and its need is counted against the kept
 * memory first, its turn's priority (`priority`), and whether it ends and gives its memory back (`ends`), which a long-lived task does not.
 */
export type Holder = {
  readonly pool: string;
  readonly needBytes: number;
  readonly running: boolean;
  readonly kept: boolean;
  readonly priority: number;
  readonly ends: boolean;
};

/**
 * A queued task waiting for its turn: its id, its pool, its need in bytes, whether its turn may take kept room, whether the kept
 * memory, and no kept place, is lent to it (`lent`), and its turn's priority (`priority`), by which the memory a waiter before it waits
 * for is held against it.
 */
export type Waiter = {
  readonly id: string;
  readonly pool: string;
  readonly needBytes: number;
  readonly kept: boolean;
  readonly lent: boolean;
  readonly priority: number;
};

/**
 * The ceiling of one pool as a pass holds it: the sessions at work at once in it, a whole number from 1, or null where no ceiling
 * bounds the pool, its tasks then admitted by the machine's memory alone.
 */
export type PoolCeiling = number | null;

/**
 * What one pass is handed: the ceiling of every pool (`ceiling`) and the pools that have their own (`ceilings`, by the pool's name, a
 * pool named there taking its own in place of `ceiling`), the room kept beyond it and within the machine's room, the machine (null
 * where it was not read), the holders, and the waiters in turn.
 */
export type AdmissionPass = {
  readonly ceiling: number;
  readonly ceilings: Readonly<Record<string, PoolCeiling>>;
  readonly kept: KeptRoom;
  readonly machine: MachineMemory | null;
  readonly holders: readonly Holder[];
  readonly waiting: readonly Waiter[];
};

/**
 * Why a pass did not admit a waiter it judged: its pool has no place left to it (`slot`), or its need does not fit the room left to it
 * (`memory`), with the need and that room, in bytes, at least nothing, and the kept memory withheld from it (`keptBytes`, present
 * exactly when it may not take kept room, the kept memory is not lent to it, and some is kept free).
 */
export type PassWait =
  | { readonly for: 'slot'; readonly pool: string; readonly ceiling: number }
  | { readonly for: 'memory'; readonly needBytes: number; readonly roomBytes: number; readonly keptBytes?: number };

/**
 * Why a queued task was not admitted on a pass: what the pass judged of it (`PassWait`), or the engine admitting nothing into its pool
 * while it is `unschedulable`, as a node marked so takes no new Pod but those that tolerate it, said of every queued task of the pool and
 * judged of none.
 */
export type AdmissionWait = PassWait | { readonly for: 'unschedulable' };

/** What a pass admits, in turn, and why each other waiter waits. */
export type Admitted = {
  readonly admit: readonly string[];
  readonly waits: readonly { readonly id: string; readonly wait: AdmissionWait }[];
};

/** The most bytes the laws speak of: a pebibyte, so that no sum of a few of them rounds. */
const MOST = 2 ** 50;

/** A whole number of bytes from nothing to `MOST`. */
const bytes = (n: number) => Number.isInteger(n) && n >= 0 && n <= MOST;

/**
 * One waiter as a pass meets it, in turn: its pool's ceiling (null where none bounds it), how many tasks of its pool hold a place
 * under the ceiling by then
 * (`inPool`: the holders and those this pass admitted before it, less those in a kept place), the kept places of its pool still free
 * by then (`keptSlots`), the room the machine has left by then (`roomBytes`: the room before the pass less what it admitted before this
 * one, below nothing where the machine is already past it; null where the machine was not read), the kept memory still free by then
 * (`keptBytes`: the kept memory less what the kept holders and the kept waiters admitted before it need, at least nothing), the memory
 * held for the waiters before it of a higher priority that wait for memory (`aheadBytes`: the sum of their needs, each one some room
 * could give, less what the holders of a higher priority than its own give back as they end, at least nothing), its need, its pool,
 * whether its turn may take kept room (`kept`), and whether the kept memory is lent to it (`lent`). A pass asks this of each of its
 * waiters in order, each one's counts and room what the waiters before it left.
 */
export type OneWaiter = {
  readonly ceiling: PoolCeiling;
  readonly inPool: number;
  readonly keptSlots: number;
  readonly roomBytes: number | null;
  readonly keptBytes: number;
  readonly aheadBytes: number;
  readonly needBytes: number;
  readonly pool: string;
  readonly kept: boolean;
  readonly lent: boolean;
};

/**
 * A waiter admitted: the room left once its need is counted (null where the machine was not read), its pool's count under the
 * ceiling, the kept places of its pool still free, and the kept memory still free, each with it.
 */
export type Admit = {
  readonly for: 'admitted';
  readonly roomBytes: number | null;
  readonly inPool: number;
  readonly keptSlots: number;
  readonly keptBytes: number;
};

/** Whether the waiter may take a kept place of its pool: its turn may take kept room, and one is still free. */
const keptPlace = (one: OneWaiter) => one.kept && one.keptSlots > 0;

/** Whether its pool has a place under its ceiling for the waiter: always where no ceiling bounds the pool, else below the ceiling. */
const underCeiling = (one: OneWaiter) => one.ceiling === null || one.inPool < one.ceiling;

/** Whether its pool has a place for the waiter: one under the ceiling, or a kept one it may take. */
const hasPlace = (one: OneWaiter) => underCeiling(one) || keptPlace(one);

/** The kept memory withheld from the waiter: none for a turn that may take kept room or one it is lent to, else what is still kept free. */
const withheld = (one: OneWaiter) => (one.kept || one.lent ? 0 : one.keptBytes);

/** The memory held ahead that the waiter must leave: none for a small need, else all that is held for the waiters ahead of it. */
const heldBack = (one: OneWaiter) => (one.needBytes <= SMALL_NEED_BYTES ? 0 : one.aheadBytes);

/**
 * The room left to the waiter: the room the machine has left less the kept memory withheld from it and the memory held ahead that it
 * must leave, or null with no reading.
 */
const roomFor = (one: OneWaiter) => (one.roomBytes === null ? null : one.roomBytes - withheld(one) - heldBack(one));

/** Whether the room left to the waiter takes its need: a need of nothing always fits, and with no reading only the places decide. */
const fits = (one: OneWaiter) => {
  const room = roomFor(one);
  return room === null || one.needBytes === 0 || one.needBytes <= room;
};

/**
 * `admitOne`'s laws: the whole of what a pass decides of one waiter. Each law of a pass is a law of one waiter kept at every waiter in
 * turn: the ceiling is kept because a waiter is admitted under it only below it and counted at once, and a kept place goes only to a
 * turn that may take it; what is admitted fits the machine, and leaves the kept memory free of any turn that may not take it, because
 * each need fits the room left to it, and the room left falls by exactly that need; a wait says the truth of the places or the room as
 * the waiter met them.
 */
const admitOneSpec = spec<(one: OneWaiter) => Admit | PassWait>({
  requires: ({ input: [one] }) => {
    const room = one.roomBytes;
    return (
      (one.ceiling === null || (bytes(one.ceiling) && one.ceiling >= 1)) &&
      bytes(one.inPool) &&
      bytes(one.keptSlots) &&
      bytes(one.keptBytes) &&
      bytes(one.aheadBytes) &&
      bytes(one.needBytes) &&
      (room === null || (Number.isInteger(room) && room >= -MOST && room <= MOST))
    );
  },
  ensures: {
    ceilingKept: {
      description:
        'A waiter is admitted into a place under the ceiling only while its pool holds fewer there than the ceiling, or no ceiling bounds its pool, counted there at once, and into a kept place only where its turn may take kept room and one is free, that place then taken',
      condition: ({ input: [one], output }) =>
        output.for !== 'admitted' ||
        (underCeiling(one) && output.inPool === one.inPool + 1 && output.keptSlots === one.keptSlots) ||
        (keptPlace(one) && output.inPool === one.inPool && output.keptSlots === one.keptSlots - 1),
    },
    keptPlaceFirst: {
      description:
        'A turn that may take kept room takes a kept place while one is free, and leaves the places under the ceiling to the others',
      condition: ({ input: [one], output }) =>
        output.for !== 'admitted' || !keptPlace(one) || (output.inPool === one.inPool && output.keptSlots === one.keptSlots - 1),
    },
    needFitsTheRoom: {
      description:
        'A waiter admitted on a machine read needs no more than the room left to it — the room the machine has left, less the kept memory still free where its turn may not take kept room and it is not lent to it, less the memory held for the waiters of a higher priority ahead of it where its need is not small — or nothing',
      condition: ({ input: [one], output }) => output.for !== 'admitted' || fits(one),
    },
    onlyAKeptOrALentTurnStartsInTheKeptMemory: {
      description:
        'A waiter whose pool has a place for it and whose need fits the machine only by taking kept memory is admitted exactly where its turn may take kept room or the kept memory is lent to it',
      condition: ({ input: [one], output }) => {
        const room = one.roomBytes;
        return (
          room === null ||
          !hasPlace(one) ||
          one.needBytes === 0 ||
          one.needBytes > room - heldBack(one) ||
          one.needBytes <= room - heldBack(one) - one.keptBytes ||
          (output.for === 'admitted') === (one.kept || one.lent)
        );
      },
    },
    theTurnsAheadKeepTheirMemory: {
      description:
        'A waiter of a lower priority whose need is above the small bound is never admitted into the memory a waiter ahead of it waits for: on a machine read, with memory held ahead, it is admitted only where its need fits beside all of it',
      condition: ({ input: [one], output }) =>
        output.for !== 'admitted' ||
        one.roomBytes === null ||
        one.aheadBytes === 0 ||
        one.needBytes <= SMALL_NEED_BYTES ||
        one.needBytes + one.aheadBytes <= one.roomBytes - withheld(one),
    },
    aSmallNeedIsNotHeldBack: {
      description:
        'A waiter whose need is at or under the small bound, and whose pool has a place for it, is admitted wherever the room the machine has left, less the kept memory withheld from it, takes its need, whatever is held for the waiters ahead of it',
      condition: ({ input: [one], output }) =>
        one.roomBytes === null ||
        !hasPlace(one) ||
        one.needBytes > SMALL_NEED_BYTES ||
        one.needBytes > one.roomBytes - withheld(one) ||
        output.for === 'admitted',
    },
    roomFallsByTheNeed: {
      description:
        'Admitting a waiter takes exactly its need off the room the machine has left, and no room is made up where none was read',
      condition: ({ input: [one], output }) => {
        const room = one.roomBytes;
        return output.for !== 'admitted' || (room === null ? output.roomBytes === null : output.roomBytes === room - one.needBytes);
      },
    },
    keptMemoryFallsByAKeptNeed: {
      description:
        'Admitting a turn that may take kept room takes its need off the kept memory still free, down to nothing, and admitting any other, one it is lent to among them, leaves it as it was',
      condition: ({ input: [one], output }) =>
        output.for !== 'admitted' ||
        output.keptBytes === (one.kept ? (one.needBytes >= one.keptBytes ? 0 : one.keptBytes - one.needBytes) : one.keptBytes),
    },
    slotWaitMeansNoPlace: {
      description:
        'A waiter waits for a slot exactly when its pool has no place for it — at the ceiling, and no kept place it may take — and is told its pool and the ceiling',
      condition: ({ input: [one], output }) =>
        (output.for === 'slot') === !hasPlace(one) &&
        (output.for !== 'slot' || (output.pool === one.pool && output.ceiling === one.ceiling)),
    },
    noCeilingNoSlotWait: {
      description:
        'A waiter whose pool no ceiling bounds never waits for a slot, however many of its pool are at work: it is admitted, or waits for memory',
      condition: ({ input: [one], output }) => one.ceiling !== null || output.for !== 'slot',
    },
    memoryWaitMeansItDidNotFit: {
      description:
        'A waiter waits for memory exactly when its pool has a place for it and its need is more than the room left to it on a machine read, and is told its need, that room — less the kept memory withheld and, where its need is not small, the memory held ahead — at least nothing, and the kept memory withheld from it where any is',
      condition: ({ input: [one], output }) => {
        const room = roomFor(one);
        const held = withheld(one);
        return (
          (output.for === 'memory') === (hasPlace(one) && !fits(one)) &&
          (output.for !== 'memory' ||
            (room !== null &&
              output.needBytes === one.needBytes &&
              output.roomBytes === (room < 0 ? 0 : room) &&
              output.roomBytes < output.needBytes &&
              output.keptBytes === (held > 0 ? held : undefined)))
        );
      },
    },
    unreadMachineAdmitsByThePlacesAlone: {
      description: 'With no reading of the machine, no waiter waits for memory: one whose pool has a place for it is admitted',
      condition: ({ input: [one], output }) => one.roomBytes !== null || output.for !== 'memory',
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type AdmitOne = Implementation<typeof admitOneSpec>;
