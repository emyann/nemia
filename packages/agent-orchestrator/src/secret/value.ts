/** Which value a key of a Secret takes, and the words that refuse another. Pure. */
import type { SecretValueRefusal, SecretValueRefusalOf } from '../../contracts/secret-value.contract.ts';

/** The most bytes a value holds. */
const MOST_BYTES = 65_536;

/**
 * Why a value is not kept, or null where it is (`secret-value.contract.ts`).
 * @param given The value's text, and its length in bytes.
 */
export const secretValueRefusal: SecretValueRefusalOf = (given) => {
  if (given.text === '') return 'Empty';
  if (given.bytes > MOST_BYTES) return 'TooLong';
  if (given.text.includes('\0')) return 'NulByte';
  return given.text.includes('${') ? 'Expands' : null;
};

/** What to do about each refused value, which never says the value. */
export const VALUE_REFUSED: Readonly<Record<SecretValueRefusal, string>> = {
  Empty: 'A Secret keeps no empty value: give one on stdin, or remove the key with nemia factory secret unset.',
  TooLong: 'A value is 64 KiB at most: give a shorter one.',
  NulByte: 'The value holds a NUL byte, which ends a variable: give it as text.',
  Expands: 'The value holds ${, which a harness would read as a variable of its own: give one without it.',
};
