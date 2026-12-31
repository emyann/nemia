/**
 * What a read of a program's log is of, pure: which attempt and how many lines it reads (`programLogAsked`, proved by
 * `contracts/program-log-asked.contract.ts`), and the spelling of a position in one attempt's output, which a page gives and the next read
 * names (`programPositionText`), and which lines of a shared program one factory's log shows (`lineShownIn`). A position says the filing
 * its attempt is of, so one kept across a refiling is never read as a place in another task's output.
 */
import type { LineShownIn } from '../../contracts/program-line.contract.ts';
import type { ProgramLogAskedOf } from '../../contracts/program-log-asked.contract.ts';

/** The most bytes of a program's output one read takes, whatever it asks: what it printed has no end while it runs. */
export const PROGRAM_LOG_BYTES = 256 * 1024;

/**
 * Which attempt a read of a program's log is of and how many lines at most, or what it is refused for.
 * @param ask What the read asked: at most one place, and a count of lines.
 * @param latest The program's latest attempt, 0 where it was never started.
 * @param bounds The page sizes: the default and the most a page holds.
 */
export const programLogAsked: ProgramLogAskedOf = (ask, latest, bounds) => {
  const { attempt, from, before, limit } = ask;
  if ((attempt !== null && (from !== null || before !== null)) || (from !== null && before !== null)) return { refused: 'places' };
  if (limit !== null && !(Number.isInteger(limit) && limit >= 1)) return { refused: 'limit' };
  const named = attempt ?? from ?? before;
  if (named !== null && !(Number.isInteger(named) && named >= 1 && named <= latest)) return { refused: 'attempt' };
  const lines = Math.min(limit ?? bounds.byDefault, bounds.most);
  return { attempt: named ?? (latest === 0 ? null : latest), lines };
};

/** A place in what a program printed: the filing its task has (`programFilingOf`), the attempt, and the byte of that attempt's output. */
export type ProgramPosition = { readonly filing: string; readonly attempt: number; readonly byte: number };

/** How a position is spelled: the filing's digest, the attempt and the byte. */
const POSITION = /^([0-9a-f]{8})\.([1-9][0-9]*)\.([0-9]+)$/;

/**
 * The filing a program's task is of, which its id ends with (`programTaskId`).
 * @param id The task's id.
 */
export const programFilingOf = (id: string) => id.slice(-8);

/** A position as a page answers it. */
export const programPositionText = ({ filing, attempt, byte }: ProgramPosition) => `${filing}.${attempt}.${byte}`;

/**
 * The position `text` spells, or undefined where it spells none.
 * @param text The position as a read was handed it.
 */
export const programPositionOf = (text: string) => {
  const [, filing, n, at] = POSITION.exec(text) ?? [];
  if (filing === undefined) return undefined;
  const [attempt, byte] = [Number(n), Number(at)];
  if (!Number.isSafeInteger(attempt) || !Number.isSafeInteger(byte)) return undefined;
  return { filing, attempt, byte } satisfies ProgramPosition;
};

/** How a line a shared program prints about a factory opens, before the factory's name. */
const ABOUT = '[factory/';

/**
 * Whether a line a program printed is shown in the log of one factory: a line about another is not.
 * @param line The line, whole.
 * @param factory The factory whose log is read.
 */
export const lineShownIn: LineShownIn = (line, factory) => !line.startsWith(ABOUT) || line.startsWith(ABOUT + factory + '] ');
