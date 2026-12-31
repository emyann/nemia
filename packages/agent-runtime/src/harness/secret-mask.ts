/**
 * The mask over a secret's value: `***` in place of each value a session was given, wherever what it says is recorded or served. A value is
 * found as it was given, and as JSON writes it inside a string; one encoded otherwise, split or reformatted is not found, and one shorter
 * than `LEAST_MASKED` is not looked for, since a word like `true` stands everywhere.
 *
 * A text comes in pieces, and a value can be cut between two, so a mask holds back an end that may begin one until more has come or the
 * text has ended (`maskCut`). Two readers share it: the writers of what a session prints (`bin/ae-worker.ts`, a held session's capture),
 * and the verbs that serve what only its harness writes, its transcript (`src/service/masked.ts`).
 *
 * Plain, with no Effect, as the worker that imports it is.
 */
import type { MaskCutOf } from '../../contracts/mask-cut.contract.ts';

/** What stands in a value's place. */
const MASKED = '***';

/** The fewest characters a value has to be masked. */
const LEAST_MASKED = 8;

/** What is looked for: each value as it was given and as JSON writes it, once each, the longest first. */
export type Masks = readonly string[];

/**
 * How much of what waits is written as it is, and how much right after it is masked: from its `length`, where the values stand in it
 * (`found`), where one may have begun (`begun`), and whether nothing more is to come (`ended`).
 * @public Read by tsverify, which proves it.
 */
export const maskCut: MaskCutOf = ({ length, found, begun, ended }) => {
  const from = ended ? null : begun;
  const first = found.at(0);
  if (first === undefined || (from !== null && from <= first.at)) return { pass: from ?? length, masked: 0 };
  return { pass: first.at, masked: first.length };
};

/**
 * What to look for of `values`: none for one shorter than `LEAST_MASKED`.
 * @param values The values of the secrets a session was given.
 */
export const masksOf = (values: readonly string[]) =>
  [...new Set(values.filter((value) => value.length >= LEAST_MASKED).flatMap((value) => [value, JSON.stringify(value).slice(1, -1)]))].sort(
    (a, b) => b.length - a.length,
  ) satisfies Masks;

/**
 * The first place of `text` at or after `from` from which all the rest is the beginning of one of `masks`, longer than it; null for none.
 * `firsts` is what each of them starts with, by its code.
 */
const begunIn = (text: string, masks: Masks, firsts: ReadonlySet<number>, from: number) => {
  for (let at = Math.max(from, text.length - (masks[0]?.length ?? 0) + 1); at < text.length; at++) {
    if (!firsts.has(text.charCodeAt(at))) continue;
    const rest = text.slice(at);
    if (masks.some((mask) => mask.length > rest.length && mask.startsWith(rest))) return at;
  }
  return null;
};

/**
 * Where the `masks` stand in `text`, asked from a place that only moves on: the first place of each that is whole from there, as `maskCut`
 * takes them, and the first place that may begin one, looked for where more is to come (`!ended`). Each is searched again only once passed.
 */
const placesIn = (text: string, masks: Masks, firsts: ReadonlySet<number>, ended: boolean) => {
  const places = masks.map((mask) => ({ mask, at: text.indexOf(mask) }));
  let begun = ended ? null : begunIn(text, masks, firsts, 0);
  return (from: number) => {
    for (const place of places) if (place.at !== -1 && place.at < from) place.at = text.indexOf(place.mask, from);
    if (begun !== null && begun < from) begun = begunIn(text, masks, firsts, from);
    const found = places
      .filter(({ at }) => at !== -1)
      .map(({ mask, at }) => ({ at: at - from, length: mask.length }))
      .sort((a, b) => a.at - b.at);
    return { length: text.length - from, found, begun: begun === null ? null : begun - from, ended };
  };
};

/**
 * A mask over a text that comes in pieces: `write` answers what may be written of what has come, and `end` the rest, once nothing more
 * comes. A piece in which nothing is found or held back is answered as it is.
 * @param masks What is looked for (`masksOf`).
 */
export const textMask = (masks: Masks) => {
  const firsts = new Set(masks.map((mask) => mask.charCodeAt(0)));
  let held = '';
  const through = (piece: string, ended: boolean) => {
    if (masks.length === 0) return piece;
    const text = held + piece;
    const waitingFrom = placesIn(text, masks, firsts, ended);
    let written = '';
    let from = 0;
    for (;;) {
      const { pass, masked } = maskCut(waitingFrom(from));
      written += text.slice(from, from + pass);
      from += pass + masked;
      if (masked === 0) break;
      written += MASKED;
    }
    held = text.slice(from);
    return written;
  };
  return { write: (piece: string) => through(piece, false), end: () => through('', true) };
};

/**
 * The same over the bytes a process prints, which may cut a character: a value is found by its bytes in UTF-8.
 * @param masks What is looked for (`masksOf`).
 */
export const byteMask = (masks: Masks) => {
  const mask = textMask(masks.map((text) => Buffer.from(text).toString('latin1')).sort((a, b) => b.length - a.length));
  return {
    write: (chunk: Buffer) => {
      const text = chunk.toString('latin1');
      const written = mask.write(text);
      return written === text ? chunk : Buffer.from(written, 'latin1');
    },
    end: () => Buffer.from(mask.end(), 'latin1'),
  };
};

/**
 * A whole text, masked.
 * @param masks What is looked for (`masksOf`).
 * @param text The text.
 * @param isCut Whether it was cut short where it ends: an end that may begin a value is then left out.
 */
export const maskedText = (masks: Masks, text: string, isCut = false) => {
  if (!isCut && !masks.some((one) => text.includes(one))) return text;
  const mask = textMask(masks);
  return mask.write(text) + (isCut ? '' : mask.end());
};

/**
 * A JSON value with every text in it masked, a key's among them.
 * @param masks What is looked for (`masksOf`).
 * @param value The value, as `JSON.parse` gives one.
 */
export const maskedJson = <A>(masks: Masks, value: A) => {
  if (masks.length === 0) return value;
  const masked: (one: unknown) => unknown = (one) => {
    if (typeof one === 'string') return maskedText(masks, one);
    if (Array.isArray(one)) return one.map(masked);
    if (typeof one !== 'object' || one === null) return one;
    return Object.fromEntries(Object.entries(one).map(([key, inner]) => [maskedText(masks, key), masked(inner)]));
  };
  return masked(value) as A;
};
