/**
 * Which queued tasks a pass admits: a ceiling on the sessions at work in each pool, the machine's memory beside it (the requests of
 * what holds a slot against its total, and what has no process yet against what is available now, each less a floor), and the order
 * waiting tasks are given a free slot — and why each other one waits.
 * Pure: the pass hands it the views it built off its one observation (`tick` in `engine/engine.ts`) and one reading of the machine,
 * and journals what it returns.
 */
import type {
  AdmissionPass,
  AdmissionWait,
  AdmitOne,
  Holder,
  MachineMemory,
  PassWait,
  PoolCeiling,
} from '../../contracts/admission.contract.ts';
import type { RunsUnder, Sizing } from '../../contracts/runs-under.contract.ts';
import { RUNS_IN, type TaskPhase } from './session.ts';
import type { TaskResources } from './domain.ts';
import { memoryBytesOf } from './memory.ts';
import { SMALL_NEED_BYTES } from './small-need.ts';

export type {
  AdmissionPass,
  AdmissionWait,
  Admitted,
  Holder,
  MachineMemory,
  PoolCeiling,
  Waiter,
} from '../../contracts/admission.contract.ts';
export type { RunsUnder } from '../../contracts/runs-under.contract.ts';

/**
 * What is left of the floor to keep off the memory available now, in bytes: the floor less what the daemon and the machine use already,
 * which the kernel took off the available memory itself, so a floor they fill is not kept twice. What they use is what is used outside
 * the slice (the total less the available and the slice's working set), and the slice is what tells it from what the engine's own tasks
 * use: with no slice read, the whole floor.
 * @param m The machine's memory as the pass read it.
 */
const floorLeft = (m: MachineMemory) => {
  if (m.slice === undefined) return m.reservedBytes;
  const outside = m.totalBytes - m.availableBytes - m.slice.usedBytes;
  return outside <= 0 ? m.reservedBytes : Math.max(0, m.reservedBytes - outside);
};

/**
 * The room the machine has for newcomers before a pass admits any, in bytes: the lesser of its total less the floor and what every
 * holder needs (what is promised), and what is available now less what is left of the floor (`floorLeft`) and what the holders with no
 * process yet need (what the kernel does not see yet). Where the machine names the slice its scopes are made in (`slice`), the lesser too
 * of the slice's ceiling less what every holder needs, and what the slice has left now (its ceiling less its working set) less what the
 * holders with no process yet need, no floor taken off either. Below nothing where the machine is already past either. Exported only for
 * the tests that import it.
 * @param m The machine's memory as the pass read it, and the floor kept off it.
 * @param holders The tasks holding a slot, each with its need and whether its process is there.
 */
export const roomOf = (m: MachineMemory, holders: readonly Holder[]) => {
  let promised = 0;
  let unseen = 0;
  for (const h of holders) {
    promised += h.needBytes;
    if (!h.running) unseen += h.needBytes;
  }
  const machine = Math.min(m.totalBytes - m.reservedBytes - promised, m.availableBytes - floorLeft(m) - unseen);
  const slice = m.slice;
  return slice === undefined ? machine : Math.min(machine, slice.maxBytes - promised, slice.maxBytes - slice.usedBytes - unseen);
};

/**
 * The most memory any room could give a waiter, in bytes, once what holds a slot ends: the room before the pass and every holder's
 * need, within the machine's total less the floor and the slice's ceiling where it names one. A need above it is never held for a
 * waiter, or it would hold every lower turn back for good, with nothing running to end and free it: the memory the runtime does not
 * hold (the daemon, other processes) is not its to wait for.
 * @param m The machine's memory as the pass read it.
 * @param room The room before the pass, from `roomOf`.
 * @param holders The tasks holding a slot.
 */
const couldFree = (m: MachineMemory, room: number, holders: readonly Holder[]) => {
  let freed = room;
  for (const h of holders) freed += h.needBytes;
  const machine = m.totalBytes - m.reservedBytes;
  return Math.min(freed, m.slice === undefined ? machine : Math.min(machine, m.slice.maxBytes));
};

/**
 * A wait for memory: the need, the room left to the waiter at least nothing, and the kept memory withheld from it where any is.
 * @param needBytes What the waiter needs.
 * @param left The room left to it, below nothing where the machine is past it.
 * @param withheld The kept memory withheld from it.
 */
const memoryWait = (needBytes: number, left: number, withheld: number) => {
  const roomBytes = left < 0 ? 0 : left;
  return withheld > 0
    ? ({ for: 'memory', needBytes, roomBytes, keptBytes: withheld } satisfies PassWait)
    : ({ for: 'memory', needBytes, roomBytes } satisfies PassWait);
};

/**
 * The kept memory left once a need is counted against it, down to nothing.
 * @param kept The kept memory still free.
 * @param need The need counted.
 */
const keptLeft = (kept: number, need: number) => (need >= kept ? 0 : kept - need);

/**
 * What a pass decides of one waiter, in turn: a turn that may take kept room takes a kept place of its pool while one is free, any other
 * a place under the ceiling, and one with neither waits for a slot; one that needs more than the room left to it — the room the machine
 * has left, less the kept memory still free where its turn may not take kept room and it is not lent to it, and, where its need is above
 * `SMALL_NEED_BYTES`, the memory held for the waiters ahead of it — waits for memory, told its need, that room and the kept memory
 * withheld; any other is admitted, its need taken off the room (and off the kept memory, for a turn that may take kept room, never for a
 * waiter it is lent to) and its place counted. A waiter that needs nothing always fits, and with no reading of the machine only the places
 * decide.
 * Proved by `contracts/admission.contract.ts`.
 * @param one The waiter: its pool, need, whether it may take kept room and whether the kept memory is lent to it, the ceiling, its
 * pool's count under the ceiling and kept places free, the room left (null with no reading) and the kept memory free.
 * @public
 */
export const admitOne: AdmitOne = (one) => {
  const keptPlace = one.kept && one.keptSlots > 0;
  if (!keptPlace && one.ceiling !== null && one.inPool >= one.ceiling) return { for: 'slot', pool: one.pool, ceiling: one.ceiling };
  const room = one.roomBytes;
  const withheld = one.kept || one.lent ? 0 : one.keptBytes;
  const heldBack = one.needBytes <= SMALL_NEED_BYTES ? 0 : one.aheadBytes;
  if (room !== null && one.needBytes > 0 && one.needBytes > room - withheld - heldBack) {
    return memoryWait(one.needBytes, room - withheld - heldBack, withheld);
  }
  const keptBytes = one.kept ? keptLeft(one.keptBytes, one.needBytes) : one.keptBytes;
  return {
    for: 'admitted',
    roomBytes: room === null ? null : room - one.needBytes,
    inPool: keptPlace ? one.inPool : one.inPool + 1,
    keptSlots: keptPlace ? one.keptSlots - 1 : one.keptSlots,
    keptBytes,
  };
};

/** The need of a waiter that waits for memory, held against the waiters behind it of a lower priority than its own. */
type Held = { readonly priority: number; readonly needBytes: number };

/**
 * The memory held against a waiter of `priority`: the sum of the needs held for the waiters ahead of it of a higher priority.
 * @param held What the waiters before it hold, each with its priority.
 * @param priority The waiter's priority.
 */
const heldAgainst = (held: readonly Held[], priority: number) => {
  let sum = 0;
  for (const h of held) if (h.priority > priority) sum += h.needBytes;
  return sum;
};

/**
 * What the holders of a higher priority than `priority` give back as they end, in bytes: memory a waiter ahead can take without any of
 * the room free now. A long-lived holder is not waited for, and a kept holder's memory goes back to the kept room, which not every
 * waiter may take, so neither counts.
 * @param holders The tasks holding a slot.
 * @param priority The waiter's priority.
 */
const comingBack = (holders: readonly Holder[], priority: number) => {
  let sum = 0;
  for (const h of holders) if (h.ends && !h.kept && h.priority > priority) sum += h.needBytes;
  return sum;
};

/**
 * Which waiters a pass admits, in turn, and why each other waits: `admitOne` taken at each waiter, handed its pool's count under the
 * ceiling, its pool's kept places still free, the room and the kept memory the waiters before it left. The kept holders of a pool
 * fill its kept places first, so its count under the ceiling is its holders less those in a kept place; the kept holders' needs use
 * up the kept memory first. A waiter that waits never stops the ones after it of its own priority or above, as a scheduler goes on to the
 * next Pod: a smaller one behind it may fit. A waiter that waits for memory, though, holds its need against every waiter after it of
 * a lower priority (`aheadBytes`), unless no room could give that need even once every holder ended (`couldFree`), and less what the
 * holders of a higher priority than that waiter give back as they end (`comingBack`), so a task of a lower priority takes the room free
 * now only where the higher one's need still fits once those have ended, and never keeps it waiting. What is held does not hold back a
 * waiter of a small need (`SMALL_NEED_BYTES`), which takes the room free now. The laws of the whole pass, which
 * sum over its waiters, are held by `test/admission.test.ts`.
 * @param pass The ceiling, the pools' own ceilings (none for a pool that has none), the room kept, the machine's memory (null
 * where it was not read), the holders of a slot and the waiters in
 * turn.
 */
export const admitting = (pass: AdmissionPass) => {
  let room = pass.machine === null ? null : roomOf(pass.machine, pass.holders);
  const held = new Map<string, number>();
  const keptHeld = new Map<string, number>();
  let keptBytes = pass.kept.bytes;
  for (const h of pass.holders) {
    held.set(h.pool, (held.get(h.pool) ?? 0) + 1);
    if (!h.kept) continue;
    keptHeld.set(h.pool, (keptHeld.get(h.pool) ?? 0) + 1);
    keptBytes = keptLeft(keptBytes, h.needBytes);
  }
  const inPool = new Map<string, number>();
  const keptSlots = new Map<string, number>();
  for (const [pool, n] of held) {
    const inKept = Math.min(keptHeld.get(pool) ?? 0, pass.kept.slots);
    inPool.set(pool, n - inKept);
    keptSlots.set(pool, pass.kept.slots - inKept);
  }
  const admit: string[] = [];
  const waits: { id: string; wait: AdmissionWait }[] = [];
  const most = pass.machine === null || room === null ? null : couldFree(pass.machine, room, pass.holders);
  const heldFor: Held[] = [];
  for (const w of pass.waiting) {
    const aheadBytes = Math.max(0, heldAgainst(heldFor, w.priority) - comingBack(pass.holders, w.priority));
    const answer = admitOne({
      ceiling: Object.hasOwn(pass.ceilings, w.pool) ? (pass.ceilings[w.pool] ?? null) : pass.ceiling,
      inPool: inPool.get(w.pool) ?? 0,
      keptSlots: keptSlots.get(w.pool) ?? pass.kept.slots,
      roomBytes: room,
      keptBytes,
      aheadBytes,
      needBytes: w.needBytes,
      pool: w.pool,
      kept: w.kept,
      lent: w.lent,
    });
    if (answer.for !== 'admitted') {
      waits.push({ id: w.id, wait: answer });
      if (answer.for === 'memory' && most !== null && w.needBytes <= most) heldFor.push({ priority: w.priority, needBytes: w.needBytes });
      continue;
    }
    room = answer.roomBytes;
    keptBytes = answer.keptBytes;
    inPool.set(w.pool, answer.inPool);
    keptSlots.set(w.pool, answer.keptSlots);
    admit.push(w.id);
  }
  return { admit, waits };
};

/**
 * The part of a task's view admission reads.
 * Exported only for the tests that import it.
 */
export type AdmissionView = {
  id: string;
  phase: TaskPhase;
  admission?: 'queued' | 'admitted';
  state: {
    harness?: string;
    filedAt?: string;
    priority?: number;
    restartPolicy?: 'Always';
    inputs?: readonly { at?: string; priority?: number }[];
    resources?: TaskResources;
    attempts?: readonly { ended: unknown; resources?: TaskResources }[];
  };
};

/**
 * What the engine admits under: `ceiling`, the sessions at work at once in each pool; `unschedulable`, asked on every pass of each pool a
 * task waits in, true while the engine admits nothing into it, as a node marked `unschedulable` takes no new Pod but those that tolerate
 * it; `poolOf`, the pool a harness's sessions count against; and `machine`, asked once per pass, the machine's memory and the floor kept
 * off it (`MachineMemory`), or `undefined` where it could not be read — absent, or answering nothing, the ceiling alone admits. No
 * ceiling admits nothing: a task filed `queued` then waits for `admit`.
 */
export type AdmissionRule = {
  ceiling?: number;
  /** The pools that have a ceiling of their own, in place of `ceiling`, or none (null): a pool with none never waits for a slot. */
  ceilings?: Readonly<Record<string, PoolCeiling>>;
  unschedulable?: (pool: string) => boolean;
  poolOf: (harness: string | undefined) => string;
  machine?: () => MachineMemory | undefined;
  /**
   * The engine's defaults for a task of `harness` that names no resources of its own, as it holds them now, as a LimitRange's: asked
   * at each admission and at each attempt's start (`runsUnder`), so a resize reaches every task not yet started. Absent, or answering
   * `undefined` (a remote agent's task, whose process no cgroup of ours holds), a task with none runs under none.
   */
  defaultsOf?: (harness: string | undefined) => TaskResources | undefined;
  /**
   * The room kept for the turns of `priority` or higher, as the engine holds it now, asked once per pass: `slots` places in each pool
   * beyond its ceiling and `bytes` of the machine's room, which no turn below `priority` is admitted into, but that a task of a pool
   * `memoryLentTo` names may start in those bytes, never in a kept place (absent: lent to none). Absent, or answering `undefined`,
   * none is kept.
   */
  kept?: () =>
    | { readonly priority: number; readonly slots: number; readonly bytes: number; readonly memoryLentTo?: readonly string[] }
    | undefined;
  /**
   * What a long wait raises a queued task to: one that has waited `afterMs` or more takes its turn at `priority`, where its own is lower,
   * so a stream of higher ones never keeps it waiting for good. Absent: a task waits at its own priority however long.
   */
  raised?: { readonly priority: number; readonly afterMs: number };
};

/**
 * What a task's process tree runs under, and so what admission counts it at: an attempt in flight keeps what its `starting` entry
 * recorded (one an older runtime started recorded none, and runs under its filing); with none in flight, the task's own resources,
 * else the engine's defaults in force now, as a LimitRange's land on a Pod only when it is created; a task that names a memory request
 * and no memory limit takes the engine's default limit beside its request, as a LimitRange's default limit lands. Proved by
 * `contracts/runs-under.contract.ts`.
 */
export const runsUnder: RunsUnder = ({ filed, inFlight, defaults }: Sizing) => {
  if (inFlight !== null) return inFlight.resources ?? filed;
  const request = filed?.requests?.memory;
  const limit = defaults?.limits?.memory;
  if (request === undefined || filed?.limits?.memory !== undefined || limit === undefined) return filed ?? defaults;
  return { limits: { memory: limit }, requests: { memory: request } };
};

/** The attempt of a task's view still in flight, its last while it has not ended, or `null`. */
const inFlightOf = (view: AdmissionView) => {
  const last = view.state.attempts?.at(-1);
  return last === undefined || last.ended !== null ? null : { resources: last.resources };
};

/** What admission counts a task at, in bytes: what it runs under (`runsUnder`) as `rule` holds its defaults now (`needBytesOf`). */
const needOf = (view: AdmissionView, rule: AdmissionRule) =>
  needBytesOf(runsUnder({ filed: view.state.resources, inFlight: inFlightOf(view), defaults: rule.defaultsOf?.(view.state.harness) }));

/**
 * What a task needs of the machine's memory, in bytes, as admission counts it: its request (`resources.requests.memory`), else its
 * limit, which stands for its request as Kubernetes gives a container that names a limit and no request, else nothing.
 * @param resources What the task runs under, or undefined where it runs under none.
 */
const needBytesOf = (resources: TaskResources | undefined) => {
  const quantity = resources?.requests?.memory ?? resources?.limits?.memory;
  return (quantity === undefined ? undefined : memoryBytesOf(quantity)) ?? 0;
};

/**
 * The pool a harness counts against when the engine names none for it: its own name, and `default` for a task with no harness.
 * @param harness The task's harness, or undefined where it names none.
 */
export const ownPool = (harness: string | undefined) => harness ?? 'default';

/**
 * Whether a task in each phase holds a slot of its pool: a session at work (`working`, `quiescent`) and one spawned and not yet in the
 * harness's registry (`starting`) do. A session blocked on a person (`needs-human`), a task held open for an answer
 * (`input-required`), one open between turns (`idle`), one its harness respawns (`restarting`), one whose harness says it ended
 * (`ending`), one between attempts and one settled hold none: nobody is working on them, and a slot they held would be a slot nobody
 * used. A task asked to stop (`stopping`) holds its slot until it settles.
 */
const HOLDS_SLOT: Record<TaskPhase, boolean> = {
  pending: false,
  starting: true,
  working: true,
  quiescent: true,
  'needs-human': false,
  'input-required': false,
  idle: false,
  restarting: false,
  'between-attempts': false,
  ending: false,
  stopping: true,
  succeeded: false,
  failed: false,
  stopped: false,
};

/**
 * Whether a task holds a slot of its pool: by its phase (`HOLDS_SLOT`), or admitted and not yet started, which the next pass starts.
 * Exported only for the tests that import it.
 * @param view The task's phase and its admission mark.
 */
export const holdsSlot = (view: Pick<AdmissionView, 'phase' | 'admission'>) => view.admission === 'admitted' || HOLDS_SLOT[view.phase];

/** A filing time as a number to sort by; one that does not parse goes last. */
const filedMs = (view: AdmissionView) => {
  const ms = Date.parse(view.state.filedAt ?? '');
  return Number.isNaN(ms) ? Infinity : ms;
};

/**
 * The priority of a task's turn: its last answer's, where that answer gave one, else its filing's, else 0. A queued task held open
 * waits on its last answer's turn, and a turn is a process of its own, which carries a priority as a Pod does.
 * Exported only for the tests that import it.
 * @param view The task's filed priority and its answers.
 */
const turnPriority = (view: Pick<AdmissionView, 'state'>) => view.state.inputs?.at(-1)?.priority ?? view.state.priority ?? 0;

/**
 * The priority a queued task waits at now: its turn's (`turnPriority`), or `rule.raised`'s where that is higher and the turn has waited
 * long enough, counted from its last answer, else from its filing. A time that does not parse raises nothing.
 * @param view The queued task.
 * @param rule What the engine admits under.
 * @param nowMs The time of the pass, in milliseconds.
 */
const waitingPriority = (view: AdmissionView, rule: Pick<AdmissionRule, 'raised'>, nowMs: number) => {
  const own = turnPriority(view);
  const raised = rule.raised;
  if (raised === undefined || own >= raised.priority) return own;
  const since = Date.parse(view.state.inputs?.at(-1)?.at ?? view.state.filedAt ?? '');
  return nowMs - since >= raised.afterMs ? raised.priority : own;
};

/** A queued task with the priority it waits at in this pass. */
type Turn = { readonly view: AdmissionView; readonly priority: number };

/** Two waiting tasks in the order a free slot goes to them: the higher priority, then the earlier filing, then the lower id. */
const byTurn = ({ view: a, priority: pa }: Turn, { view: b, priority: pb }: Turn) => {
  if (pa !== pb) return pb - pa;
  const ta = filedMs(a);
  const tb = filedMs(b);
  if (ta !== tb) return ta < tb ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

/** The room a rule keeps, as it answers it. */
type KeptNow = NonNullable<ReturnType<NonNullable<AdmissionRule['kept']>>>;

/** No room kept: what a pass holds where the rule keeps none. */
const NONE_KEPT = { priority: Infinity, slots: 0, bytes: 0 };

/**
 * The queued tasks to admit, and why each other one waits: the tasks holding a slot (`holdsSlot`), each with its pool, its need
 * (`needOf`, the engine's defaults now for one with none of its own and no attempt in flight), whether its process is there
 * (`working`, `quiescent`, or `stopping`, whose stop starts no process, so its memory is already in what the kernel reports
 * available), whether its turn may take kept room (`turnPriority` at or above `rule.kept`'s), its turn's priority and whether it ends
 * (a long-lived task's does not), and the waiting tasks
 * in turn (`byTurn`), each at the priority it waits at now (`waitingPriority`) and lent the kept memory where `rule.kept` lends it to
 * its pool, handed to `admitting` with the machine as
 * `rule.machine` reads it once and the room `rule.kept` keeps. Nothing
 * running is stopped for a waiting task. No ceiling admits nothing and says no wait. A queued task in a pool `rule.unschedulable` says
 * true of, asked once a pass of each, is not judged: it is said to wait for that (`unschedulable`), and holds no memory for its turn.
 * @param views Every task's view off the pass's one observation.
 * @param rule What the engine admits under: the ceiling, the pools, the machine's memory, the defaults, the room kept and what a long
 * wait raises a task to.
 * @param nowMs The time of the pass, in milliseconds, which a wait is measured to.
 */
export function toAdmit(views: readonly AdmissionView[], rule: AdmissionRule, nowMs: number) {
  const { ceiling, poolOf } = rule;
  if (ceiling === undefined) return { admit: [], waits: [] };
  const queued = views.filter((w) => w.admission === 'queued');
  const pools = new Set(queued.map((v) => poolOf(v.state.harness)));
  const closed = new Set([...pools].filter((pool) => rule.unschedulable?.(pool)));
  const isClosed = (v: AdmissionView) => closed.has(poolOf(v.state.harness));
  const wait: AdmissionWait = { for: 'unschedulable' };
  const unschedulable = queued.filter(isClosed).map((v) => ({ id: v.id, wait }));
  const kept: KeptNow = rule.kept?.() ?? NONE_KEPT;
  const holders = views.filter(holdsSlot).map((v) => ({
    pool: poolOf(v.state.harness),
    needBytes: needOf(v, rule),
    running: RUNS_IN[v.phase],
    kept: turnPriority(v) >= kept.priority,
    priority: turnPriority(v),
    ends: v.state.restartPolicy !== 'Always',
  }));
  const open = queued.filter((v) => !isClosed(v));
  const turns = open.map((view) => ({ view, priority: waitingPriority(view, rule, nowMs) }));
  const waiting = turns.sort(byTurn).map(({ view, priority }) => ({
    id: view.id,
    pool: poolOf(view.state.harness),
    needBytes: needOf(view, rule),
    kept: turnPriority(view) >= kept.priority,
    lent: kept.memoryLentTo?.includes(poolOf(view.state.harness)) ?? false,
    priority,
  }));
  const judged = admitting({
    ceiling,
    ceilings: rule.ceilings ?? {},
    kept: { slots: kept.slots, bytes: kept.bytes },
    machine: rule.machine?.() ?? null,
    holders,
    waiting,
  });
  return { admit: judged.admit, waits: [...unschedulable, ...judged.waits] };
}
