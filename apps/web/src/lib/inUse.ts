/**
 * What a run's sessions and checks at work hold of the machine (`status.steps[].inUse`), in the board's words: the figure a run says, its
 * breakdown, and the memory of one step against what it asked and its limit. The api serves CPU as a running total, so the board keeps
 * the read before each (`followed`, api/followed.ts) and says the rate between the two. Pure.
 */
import { WINDOW, between } from './api/followed.ts';
import type { RunStep } from './api/judged.ts';
import type { Breakdown } from './breakdown.ts';
import { memoryWord } from './queued.ts';

/** What this reads of a step. */
export type Holding = Pick<RunStep, 'name' | 'taskId' | 'inUse' | 'inUseBefore' | 'filed'>;

/** How many bytes each unit of a memory quantity is, as the runtime reads one (`core/memory.ts`); none for bytes. */
const UNITS: Record<string, number> = {
  '': 1,
  Ki: 2 ** 10,
  Mi: 2 ** 20,
  Gi: 2 ** 30,
  Ti: 2 ** 40,
  k: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
};

/** The bytes of a limit as the api serves it while a session is at work (`7804Mi`); null where there is none or it does not read. */
const bytesOf = (word: string | null | undefined) => {
  const read = /^(\d+(?:\.\d+)?)(Ki|Mi|Gi|Ti|k|M|G|T)?$/.exec(word ?? '');
  return read ? Number(read[1]) * UNITS[read[2] ?? ''] : null;
};

/** The share of its limit from which a session is said to be close to it. */
const NEAR = 0.9;

/** The cores a session used between its two reads; null before the second, and where the kernel did not tell. */
const coresOf = ({ inUse: now, inUseBefore: before }: Holding) => {
  if (now?.cpuSeconds == null || before?.cpuSeconds == null) return null;
  const ms = between(before, now);
  return ms < WINDOW ? null : Math.max(0, now.cpuSeconds - before.cpuSeconds) / (ms / 1000);
};

/**
 * A CPU rate in words: `1.4 cores`.
 * @param cores How many cores were busy.
 */
export const coresSaid = (cores: number) => `${cores.toFixed(1)} cores`;

/** What the board says of a session close to its limit: the kernel ends a process of it, not the session. */
export const NEAR_SAID = 'Close to its limit. Past it, a program it runs is killed.';

/** Whether what the step holds now is its session's alone, which is what the memory it asked and its limit are of. */
const sessionAlone = ({ inUse, taskId }: Holding) => inUse?.tasks.every((task) => task === taskId) ?? true;

/**
 * The memory of one step: what its session and its checks' commands hold while they run (`live`), else its session's peak; what it asked,
 * its limit and whether it is close to it (`near`, a live one's alone), each the session's and said of its figure alone; and its CPU rate.
 * Null where nothing was measured.
 * @param step The step, by its reads and what it was filed with.
 */
export const memoryOf = (step: Holding) => {
  const memory = step.filed?.memory;
  const held = step.inUse?.memoryBytes ?? null;
  const live = held !== null;
  const value = held ?? memory?.inUsePeakBytes ?? null;
  if (value === null) return null;
  const own = sessionAlone(step);
  const limit = !own ? null : ((live ? null : memory?.peakLimitBytes) ?? bytesOf(memory?.limit));
  return {
    live,
    value,
    asked: own ? (memory?.askedBytes ?? null) : null,
    limit,
    near: live && limit !== null && value >= limit * NEAR,
    cores: live ? coresOf(step) : null,
  };
};

/**
 * A session's memory in words, with its limit where it is close to it: `3.1Gi`, `7.3Gi of 7.6Gi`.
 * @param one What the session holds, as `memoryOf` reads it.
 */
export const heldSaid = (one: { value: number; limit: number | null; near: boolean }) =>
  one.near && one.limit !== null ? `${memoryWord(one.value)} of ${memoryWord(one.limit)}` : memoryWord(one.value);

/**
 * What a run's sessions and checks at work hold: each step's own (`held`), whether one is close to its limit (`near`), and the figure said
 * — the session close to its limit with that limit, else what they hold together. Null where none is at work or none is measured.
 * @param steps The run's steps.
 */
export const runMemoryOf = (steps: readonly Holding[]) => {
  const held = steps.flatMap((step) => {
    const memory = memoryOf(step);
    return memory?.live ? [{ step: step.name, ...memory }] : [];
  });
  if (held.length === 0) return null;
  const near = held.find((one) => one.near);
  const told = held.flatMap((one) => (one.cores === null ? [] : [one.cores]));
  return {
    held,
    near: near !== undefined,
    said: near ? heldSaid(near) : memoryWord(held.reduce((sum, one) => sum + one.value, 0)),
    cores: told.length === held.length ? told.reduce((sum, cores) => sum + cores, 0) : null,
  };
};

const row = (what: string, amount: number, said = memoryWord(amount)) => ({ what, amount, said, none: false });

/**
 * What the figure opens: of one session, what it holds, asked, its limit and its CPU; of several, what each holds.
 * @param memory What the run's sessions hold (`runMemoryOf`), and whether one is near its limit.
 */
export const memoryBreakdown = (memory: NonNullable<ReturnType<typeof runMemoryOf>>) => {
  const { held, near } = memory;
  const [first] = held;
  const one = held.length === 1 ? first : null;
  return {
    head: one ? `Memory of ${one.step}` : 'Memory in use',
    rows: one
      ? [
          row('In use', one.value),
          ...(one.asked === null ? [] : [row('Asked', one.asked)]),
          ...(one.limit === null ? [] : [row('Limit', one.limit)]),
          ...(one.cores === null ? [] : [row('CPU', one.cores, coresSaid(one.cores))]),
        ]
      : held.map((each) => row(each.step, each.value, heldSaid(each))),
    foot: near ? NEAR_SAID : '',
  } satisfies Breakdown;
};
