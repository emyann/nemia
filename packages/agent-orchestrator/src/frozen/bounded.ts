/**
 * What a bounded memo of frozen steps decides, pure: how a text weighs as V8 holds it, and how many of the oldest entries to let go.
 */
import type { EvictedOf } from '../../contracts/memo-evicted.contract.ts';

/**
 * The bytes V8 holds `text` in: one a character where every character is Latin-1, two where one is above U+00FF.
 * @param text The text of an entry.
 */
export const heldBytes = (text: string) => {
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 0xff) return text.length * 2;
  return text.length;
};

/**
 * How many of the oldest entries a memo lets go of after one is added, its weights oldest first, the entry just added last, which is
 * kept even where it alone is past the cap.
 * @param weights The bytes each entry holds, oldest first.
 * @param cap The most bytes the memo holds.
 */
export const evictedOf: EvictedOf = (weights, cap) => {
  let held = 0;
  for (const weight of weights) held += weight;
  let count = 0;
  while (count < weights.length - 1 && held > cap) {
    held -= weights[count] ?? 0;
    count++;
  }
  return count;
};
