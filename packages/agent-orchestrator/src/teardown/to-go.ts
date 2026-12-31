/**
 * What the ended runs of a store have announced to go, as the teardown sweep last counted it: the count reads the rows of ended runs, so
 * the sweep makes it, and the readiness read, which a start makes, reads this alone.
 */
import { bytesWords } from 'objects';

/** How many ended runs have folders or transcripts announced to go, what those take, and when the first goes. */
export type ToGo = { readonly runs: number; readonly bytes: number; readonly first: string | null };

const counted = new Map<string, ToGo>();

/**
 * Keep what a sweep counted.
 * @param home The store's root folder.
 * @param toGo What it counted.
 */
export const toGoCounted = (home: string, toGo: ToGo) => void counted.set(home, toGo);

/**
 * What the last sweep counted, or undefined where none has in this process.
 * @param home The store's root folder.
 */
export const toGoOf = (home: string) => counted.get(home);

/**
 * What a person reads of what is to go, with how to keep a factory's. Pure.
 * @param toGo What the last sweep counted, or undefined where none has.
 */
export const toGoWords = (toGo: ToGo | undefined) => {
  if (toGo === undefined) return 'not counted yet: the daemon counts them a few seconds after it starts';
  const { runs, bytes, first } = toGo;
  if (runs === 0) return 'no folder of an ended run waits to go';
  return `the folders and transcripts of ${runs} ended ${runs === 1 ? 'run' : 'runs'}, ${bytesWords(bytes)}, go once their notice is over${first === null ? '' : `, the first at ${first}`}: to keep a factory's, type nemia retention <factory> --succeeded-days never --failed-days never --transcripts-days never`;
};
