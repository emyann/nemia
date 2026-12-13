/**
 * How much work a machine takes (packages/agent-orchestrator, src/service/sizing.ts, `sizedFor`): the sessions at once
 * (`WF_MAX_CONCURRENT`), the memory limit each runs under where its step names none (`WF_MEMORY_LIMIT`), the memory each asks of the
 * machine where its step names none (`WF_MEMORY_REQUEST`, the request the runtime admits it by), and the floor kept for the daemon and
 * the machine (`WF_MEMORY_RESERVED`), and the memory a step's check asks where its step names none (`WF_CHECK_MEMORY_REQUEST`), read off
 * the machine's memory and CPUs when `nemia service install --size auto` writes its unit. The reference machine — 16 GiB and 8 vCPU —
 * runs 4 sessions at once, each asking 2.5 GiB and held under 8 GiB, with a check asking 3 GiB beside them and 2 GiB kept.
 *
 * Why a check beside them: a step's check is a task of its own, admitted by its request as a session is, after its session has ended.
 * Admission holds the rest back while memory is short, and holds a waiting check's memory against the newer sessions (the runtime's
 * `admission.contract.ts`), so what the machine must give at once is every session and one check: then no run's check waits for good.
 * A check asks 3 GiB: one of its commands at a time peaks at one to three gigabytes (a typecheck, a type-aware lint, a suite at two
 * workers held near 2 GB, the repository's `CLAUDE.md`), and several of them at once, with the sessions' own runs, took the machine.
 *
 * Why each: a session with its test suite and its browser holds about 1.4 GiB on average (seven held about 10 GB of 16 on the owner's
 * laptop), so each asks 2.5 GiB of the machine; one CPU is left to the daemon and the machine; a limit is a ceiling, not a reservation,
 * so each session may take half the machine before the kernel stops it, never the whole; and the requests of every session at once fit
 * what the machine allocates — its memory less the floor — as Kubernetes' scheduler admits a Pod only while the requests of what runs on
 * a node fit its capacity (six sessions under 7.6 GiB each, on 16 GB with no swap, took the machine).
 *
 * And whether the settings a daemon runs under fit its machine (`memoryFit`), and whether the slice its sessions run under holds them
 * to what the machine allocates (`ceilingFit`), each of which `nemia doctor` says.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The machine as `sizedFor` reads it: its memory in MiB and its CPUs, each a whole number. */
export type Machine = { readonly memoryMiB: number; readonly cpus: number };

/**
 * What the machine takes: the sessions at once, the memory limit and the request of each, the request of a check, and the floor kept,
 * each in MiB.
 */
export type Sized = {
  readonly maxConcurrent: number;
  readonly memoryLimitMiB: number;
  readonly memoryRequestMiB: number;
  readonly checkRequestMiB: number;
  readonly memoryReservedMiB: number;
};

/** The machine's memory each session asks on average, in MiB. */
export const MIB_PER_SESSION = 2560;

/** The machine's memory each check asks, in MiB: the highest peak of one of its commands. */
export const MIB_PER_CHECK = 3072;

/** The floor kept for the daemon and the machine, in MiB: an eighth of the machine, and 1 GiB at least. */
const reservedFor = (memoryMiB: number) => Math.max(1024, Math.floor(memoryMiB / 8));

/**
 * The smallest machine Nemia sizes: 2 GiB and one CPU; the installer refuses a smaller one, naming what it found. And the largest: a
 * pebibyte and 65,536 CPUs, past any machine's, so that no count is so large that a double's arithmetic on it rounds.
 */
const sizable = (m: Machine) =>
  Number.isInteger(m.memoryMiB) &&
  Number.isInteger(m.cpus) &&
  m.memoryMiB >= 2048 &&
  m.cpus >= 1 &&
  m.memoryMiB <= 2 ** 30 &&
  m.cpus <= 2 ** 16;

/** What the machine allocates to sessions, in MiB: its memory less the floor `out` keeps. */
const allocatable = (m: Machine, out: Sized) => m.memoryMiB - out.memoryReservedMiB;

/**
 * Whether one more session than `out` admits would fit: its request within what the machine allocates beside a check's, and a CPU
 * left over.
 */
const roomForMore = (m: Machine, out: Sized) =>
  (out.maxConcurrent + 1) * out.memoryRequestMiB + out.checkRequestMiB <= allocatable(m, out) && out.maxConcurrent + 1 <= m.cpus - 1;

const sizedForSpec = spec<(machine: Machine) => Sized>({
  requires: ({ input: [m] }) => sizable(m),
  ensures: {
    atLeastOne: {
      description: 'Every machine Nemia sizes runs one session at least',
      condition: ({ output }) => output.maxConcurrent >= 1,
    },
    aCpuIsLeft: {
      description: 'A machine of two CPUs or more keeps one CPU free of sessions',
      condition: ({ input: [m], output }) => m.cpus < 2 || output.maxConcurrent <= m.cpus - 1,
    },
    theFloorIsKept: {
      description: 'An eighth of the machine, and 1 GiB at least, is kept for the daemon and the machine',
      condition: ({ input: [m], output }) => output.memoryReservedMiB === reservedFor(m.memoryMiB),
    },
    requestsFitTheMachine: {
      description:
        'The requests of every session at once fit what the machine allocates, its memory less the floor, and a check’s beside them wherever more than one session runs',
      condition: ({ input: [m], output }) =>
        output.maxConcurrent * output.memoryRequestMiB <= allocatable(m, output) &&
        (output.maxConcurrent === 1 || output.maxConcurrent * output.memoryRequestMiB + output.checkRequestMiB <= allocatable(m, output)),
    },
    aCheckAsksItsShare: {
      description:
        'A check asks 3 GiB where its limit and the machine allow it, never more than the limit it runs under nor what the machine allocates, and 1 GiB at least',
      condition: ({ input: [m], output }) =>
        output.checkRequestMiB >= 1024 &&
        output.checkRequestMiB <= MIB_PER_CHECK &&
        output.checkRequestMiB <= output.memoryLimitMiB &&
        output.checkRequestMiB <= allocatable(m, output) &&
        (MIB_PER_CHECK > Math.min(output.memoryLimitMiB, allocatable(m, output)) || output.checkRequestMiB === MIB_PER_CHECK),
    },
    theMachineIsUsed: {
      description: 'No more session would fit: the machine is not left idle',
      condition: ({ input: [m], output }) => !roomForMore(m, output),
    },
    aRequestIsTheShare: {
      description:
        'Each session asks its share, 2.5 GiB, where its limit and the machine allow it, and never more than its limit or 1 GiB less',
      condition: ({ input: [m], output }) =>
        output.memoryRequestMiB >= 1024 &&
        output.memoryRequestMiB <= MIB_PER_SESSION &&
        output.memoryRequestMiB <= output.memoryLimitMiB &&
        (MIB_PER_SESSION > Math.min(output.memoryLimitMiB, allocatable(m, output)) || output.memoryRequestMiB === MIB_PER_SESSION),
    },
    aLimitIsHalfTheMachine: {
      description: 'Each session is held under half the machine’s memory, and never under 1 GiB',
      condition: ({ input: [m], output }) =>
        output.memoryLimitMiB >= 1024 && output.memoryLimitMiB * 2 <= m.memoryMiB && (output.memoryLimitMiB + 1) * 2 > m.memoryMiB,
    },
    aLimitFitsTheMachine: {
      description: 'No one session may grow past what the machine allocates',
      condition: ({ input: [m], output }) => output.memoryLimitMiB <= allocatable(m, output),
    },
    theReferenceMachine: {
      description:
        'The reference machine, 16 GiB and 8 vCPU, runs 4 sessions asking 2.5 GiB under 8 GiB each, a check asking 3 GiB beside them, 2 GiB kept',
      condition: ({ input: [m], output }) =>
        !(m.memoryMiB === 16384 && m.cpus === 8) ||
        (output.maxConcurrent === 4 &&
          output.memoryLimitMiB === 8192 &&
          output.memoryRequestMiB === 2560 &&
          output.checkRequestMiB === 3072 &&
          output.memoryReservedMiB === 2048),
    },
  },
});

/** `sizedFor`'s type, which `src/service/sizing.ts` takes: it then imports nothing of tsverify. */
export type SizedFor = Implementation<typeof sizedForSpec>;

/**
 * The settings a daemon runs under, against its machine, as `nemia doctor` reads them, in bytes: the machine's memory, the floor kept
 * (`WF_MEMORY_RESERVED`, or its default), the sessions at once (`WF_MAX_CONCURRENT`), the default limit and request of a session
 * (`WF_MEMORY_LIMIT`, `WF_MEMORY_REQUEST`), and the default request of a check (`WF_CHECK_MEMORY_REQUEST`), each null where unset.
 */
export type Configured = {
  readonly totalBytes: number;
  readonly reservedBytes: number;
  readonly maxConcurrent: number;
  readonly limitBytes: number | null;
  readonly requestBytes: number | null;
  readonly checkRequestBytes: number | null;
};

/**
 * Whether the settings fit the machine: they do (`fits`); no session is counted, having neither limit nor request (`uncounted`); the
 * sessions at once and a check beside them ask more than the machine allocates (`over`), with what each session and the check ask, how
 * many sessions would fit beside the check and what the machine allocates; or they fit, and one session's limit is more than the
 * machine allocates (`limitOver`).
 */
export type MemoryFit =
  | { readonly verdict: 'fits' }
  | { readonly verdict: 'uncounted' }
  | {
      readonly verdict: 'over';
      readonly perSessionBytes: number;
      readonly perCheckBytes: number;
      readonly sessionsFit: number;
      readonly allocatableBytes: number;
    }
  | { readonly verdict: 'limitOver'; readonly limitBytes: number; readonly allocatableBytes: number };

/** What a session asks where its step names nothing: its request, else its limit, as Kubernetes defaults a request; null for neither. */
const perSession = (c: Configured) => c.requestBytes ?? c.limitBytes;

/** What a check asks where its step names nothing: the checks' own request, else what a session asks; null for neither. */
const perCheck = (c: Configured) => c.checkRequestBytes ?? perSession(c);

/**
 * What the machine allocates beside one check, in bytes: its memory less the floor and the check's ask, or with one session at once
 * (which `sizedFor` keeps on a small machine though a check beside it would not fit) its memory less the floor alone, so a machine
 * `--size auto` sized reads as fitting.
 */
const besideACheck = (c: Configured, check: number) =>
  c.maxConcurrent === 1 ? c.totalBytes - c.reservedBytes : c.totalBytes - c.reservedBytes - check;

/**
 * The most each session may ask with every session at once beside a check, in whole bytes, or -1 where the check alone is more than
 * the machine allocates: the sessions together ask more than the room beside the check exactly when each asks more than this
 * (`n × p > r` of whole numbers is `p > ⌊r / n⌋`), said without the product, which a double may round.
 */
const eachMayAsk = (c: Configured, check: number) => {
  const room = besideACheck(c, check);
  return room < 0 ? -1 : Math.floor(room / c.maxConcurrent);
};

/** A whole number of bytes above nothing, up to a pebibyte. */
const someBytes = (n: number) => Number.isInteger(n) && n >= 1 && n <= 2 ** 50;

const memoryFitSpec = spec<(configured: Configured) => MemoryFit>({
  requires: ({ input: [c] }) =>
    someBytes(c.totalBytes) &&
    Number.isInteger(c.reservedBytes) &&
    c.reservedBytes >= 0 &&
    c.reservedBytes <= c.totalBytes &&
    Number.isInteger(c.maxConcurrent) &&
    c.maxConcurrent >= 1 &&
    c.maxConcurrent <= 2 ** 16 &&
    (c.limitBytes === null || someBytes(c.limitBytes)) &&
    (c.requestBytes === null || someBytes(c.requestBytes)) &&
    (c.checkRequestBytes === null || someBytes(c.checkRequestBytes)),
  ensures: {
    uncountedExactlyWithNeither: {
      description: 'With neither a default limit nor a default request, no session is counted, and doctor says so',
      condition: ({ input: [c], output }) => (output.verdict === 'uncounted') === (perSession(c) === null),
    },
    overExactlyWhenTheSessionsDoNotFit: {
      description:
        'The sessions at once are over exactly when what they ask together and a check beside them ask is more than the machine allocates',
      condition: ({ input: [c], output }) => {
        const per = perSession(c);
        const check = perCheck(c);
        return (output.verdict === 'over') === (per !== null && check !== null && per > eachMayAsk(c, check));
      },
    },
    overNamesTheAsks: {
      description: 'An over verdict names what each session and the check ask, and what the machine allocates',
      condition: ({ input: [c], output }) => {
        if (output.verdict !== 'over') return true;
        const per = perSession(c);
        const check = perCheck(c);
        return (
          per !== null &&
          check !== null &&
          output.perSessionBytes === per &&
          output.perCheckBytes === check &&
          output.allocatableBytes === c.totalBytes - c.reservedBytes
        );
      },
    },
    overSaysNoneFitBesideACheckTooBig: {
      description: 'An over verdict says no session fits where the check alone is more than the machine allocates beside it',
      condition: ({ input: [c], output }) => {
        if (output.verdict !== 'over') return true;
        const check = perCheck(c);
        return check !== null && (besideACheck(c, check) >= 0 || output.sessionsFit === 0);
      },
    },
    overSaysHowManyFit: {
      description:
        'An over verdict, with more than one session at once, says how many sessions would fit in what the machine allocates beside the check',
      condition: ({ input: [c], output }) => {
        if (output.verdict !== 'over' || c.maxConcurrent === 1) return true;
        const per = perSession(c);
        const check = perCheck(c);
        if (per === null || check === null) return false;
        const room = c.totalBytes - c.reservedBytes - check;
        const fit = output.sessionsFit;
        return room < 0 || (Number.isInteger(fit) && fit * per <= room && (fit + 1) * per > room);
      },
    },
    limitOverWhenOneSessionCouldTakeMore: {
      description: 'Where the sessions fit, a default limit above what the machine allocates is said, naming both',
      condition: ({ input: [c], output }) => {
        const room = c.totalBytes - c.reservedBytes;
        const per = perSession(c);
        const check = perCheck(c);
        const sessionsFit = per !== null && check !== null && per <= eachMayAsk(c, check);
        const limitOver = c.limitBytes !== null && c.limitBytes > room;
        return (
          (output.verdict === 'limitOver') === (sessionsFit && limitOver) &&
          (output.verdict !== 'limitOver' || (output.limitBytes === c.limitBytes && output.allocatableBytes === room))
        );
      },
    },
  },
});

/** `memoryFit`'s type, which `src/service/sizing.ts` takes. */
export type MemoryFitOf = Implementation<typeof memoryFitSpec>;

/**
 * The slice the sessions run under (`WF_CGROUP_PARENT`), against its machine, as `nemia doctor` reads it, in bytes: the slice's
 * ceiling (`MemoryMax=`, as `systemctl --user show <slice> -p MemoryMax --value` answers it), null where it has none (`infinity`); and
 * what the machine allocates to sessions, its memory less the floor kept (`WF_MEMORY_RESERVED`, or its default).
 *
 * Why: admission (`memoryFit`, the runtime's admission by request) bounds what starts, not what grows. Sessions admitted by their
 * requests can grow together toward their limits; a ceiling on their slice at what the machine allocates kills a burst inside the
 * slice, never the daemon, sshd or the machine, as the kubelet holds every Pod together to the node's allocatable memory.
 */
export type SliceCeiling = { readonly ceilingBytes: number | null; readonly allocatableBytes: number };

/**
 * Whether the slice holds the sessions to what the machine allocates: it does (`held`), with its ceiling; it has no ceiling (`none`);
 * or its ceiling is more than the machine allocates (`over`), with both.
 */
export type CeilingFit =
  | { readonly verdict: 'held'; readonly ceilingBytes: number }
  | { readonly verdict: 'none' }
  | { readonly verdict: 'over'; readonly ceilingBytes: number; readonly allocatableBytes: number };

const ceilingFitSpec = spec<(slice: SliceCeiling) => CeilingFit>({
  requires: ({ input: [s] }) => someBytes(s.allocatableBytes) && (s.ceilingBytes === null || someBytes(s.ceilingBytes)),
  ensures: {
    noneExactlyWithoutACeiling: {
      description: 'A slice with no ceiling is said to have none, and only such a slice',
      condition: ({ input: [s], output }) => (output.verdict === 'none') === (s.ceilingBytes === null),
    },
    overExactlyAboveWhatIsAllocated: {
      description: 'A ceiling is over exactly when it is more than the machine allocates to sessions, its memory less the floor',
      condition: ({ input: [s], output }) =>
        (output.verdict === 'over') === (s.ceilingBytes !== null && s.ceilingBytes > s.allocatableBytes),
    },
    overNamesBoth: {
      description: 'An over verdict names the slice’s ceiling and what the machine allocates',
      condition: ({ input: [s], output }) =>
        output.verdict !== 'over' || (output.ceilingBytes === s.ceilingBytes && output.allocatableBytes === s.allocatableBytes),
    },
    heldNamesTheCeiling: {
      description: 'A held verdict names the ceiling the slice holds the sessions to, at or under what the machine allocates',
      condition: ({ input: [s], output }) =>
        output.verdict !== 'held' || (output.ceilingBytes === s.ceilingBytes && output.ceilingBytes <= s.allocatableBytes),
    },
  },
});

/** `ceilingFit`'s type, which `src/service/sizing.ts` takes. */
export type CeilingFitOf = Implementation<typeof ceilingFitSpec>;
