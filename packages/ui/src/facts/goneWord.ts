/**
 * What a file whose bytes are gone says after its name: which it is, and its last size where that is known. Pure.
 */
import { bytesWord } from './bytesWord.ts';
import type { StepArtifact } from './closeoutParts.ts';

/** A file whose bytes are gone: Nemia removed it, or it went missing. */
export type GoneFile = Extract<StepArtifact, { state: 'removed' | 'lost' }>;

const WORDS = { removed: 'Removed', lost: 'Lost' } as const;

/**
 * The word of a gone file, then its size.
 * @param file The file.
 */
export const goneWord = (file: Pick<GoneFile, 'state' | 'size'>) => {
  const { state, size } = file;
  const word = WORDS[state];
  return size === null ? word : `${word} · ${bytesWord(size)}`;
};

/**
 * Whether the file's bytes are gone.
 * @param file The file, as the api lists it.
 */
export const isGone = <F extends object>(file: F): file is Extract<F, GoneFile> =>
  'state' in file && (file.state === 'removed' || file.state === 'lost');
