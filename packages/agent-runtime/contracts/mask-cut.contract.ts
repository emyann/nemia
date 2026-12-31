/**
 * How far a text may be written, and what of it is masked, where some values must not be (agent-runtime, src/harness/secret-mask.ts,
 * `maskCut`). A text comes in pieces, as a process prints it, and a value can be cut between two: so the end of what has come is kept
 * waiting while it may be the beginning of a value, and is written once more has come or the text has ended. The caller finds where the
 * values stand in what waits (`Waiting`) and this decides one step: how much passes as it is, and how much after it is masked. The caller
 * writes both, and asks again of the rest after a mask; after a step that masks nothing, the rest waits.
 *
 * What finds the values, and that every writer goes through this, are the caller's: tests hold them.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A value found whole in what waits: where it starts, and how long it is. */
export type ValueFound = { readonly at: number; readonly length: number };

/** What waits to be written, and where the values stand in it. */
export type Waiting = {
  /** How long it is. */
  readonly length: number;
  /** The first place of each value that is whole in it, sorted: the earliest first, and of those at one place the longest. */
  readonly found: readonly ValueFound[];
  /** The first place from which all the rest is the beginning of a longer value, null where there is none. */
  readonly begun: number | null;
  /** Whether nothing comes after it. */
  readonly ended: boolean;
};

/** One step: how much is written as it is, and how much right after it is masked, 0 for none. */
export type MaskCut = { readonly pass: number; readonly masked: number };

const isPlace = (n: number, below: number) => Number.isSafeInteger(n) && 0 <= n && n < below;

/** Where the rest must wait from: a value may have begun there and more is to come. Null where nothing must wait. */
const waitsFrom = (w: Waiting) => (w.ended ? null : w.begun);

/** Whether `one` is taken before `other`: it starts earlier, or at the same place and is no shorter. */
const isBefore = (one: ValueFound, other: ValueFound) => one.at < other.at || (one.at === other.at && one.length >= other.length);

const maskCutSpec = spec<(waiting: Waiting) => MaskCut>({
  requires: ({ input: [w] }) =>
    Number.isSafeInteger(w.length) &&
    0 <= w.length &&
    w.length <= 2 ** 40 &&
    (w.begun === null || isPlace(w.begun, w.length)) &&
    w.found.every((v) => isPlace(v.at, w.length) && Number.isSafeInteger(v.length) && 1 <= v.length && v.length <= w.length - v.at) &&
    w.found.every((v) => isBefore(w.found.at(0) ?? v, v)),
  ensures: {
    neverPastWhatWaits: {
      description: 'A step writes and masks whole characters of what waits, and no more than there are',
      condition: ({ input: [w], output }) =>
        Number.isSafeInteger(output.pass) &&
        Number.isSafeInteger(output.masked) &&
        0 <= output.pass &&
        0 <= output.masked &&
        output.pass + output.masked <= w.length,
    },
    noValuePasses: {
      description: 'What is written as it is stops before the first value found, so none is written whole or in part',
      condition: ({ input: [w], output }) => w.found.every((v) => output.pass <= v.at),
    },
    whatMayBeginAValueWaits: {
      description: 'While more is to come, what may be the beginning of a value is not written as it is',
      condition: ({ input: [w], output }) => {
        const from = waitsFrom(w);
        return from === null || output.pass <= from;
      },
    },
    onlyAValueIsMasked: {
      description: 'What is masked is a value found there, whole, and nothing beside it',
      condition: ({ input: [w], output }) => output.masked === 0 || w.found.some((v) => v.at === output.pass && v.length === output.masked),
    },
    theLongestIsMasked: {
      description: 'Of values that start at one place the longest is masked, so no end of it is left to read',
      condition: ({ input: [w], output }) => output.masked === 0 || w.found.every((v) => v.at !== output.pass || v.length <= output.masked),
    },
    aLongerOneIsWaitedFor: {
      description: 'A value found where a longer one may have begun is not masked until more has come',
      condition: ({ input: [w], output }) => output.masked === 0 || waitsFrom(w) !== output.pass,
    },
    nothingWaitsForNoReason: {
      description: 'A step that masks nothing writes all there is, up to where a value may have begun',
      condition: ({ input: [w], output }) => output.masked !== 0 || output.pass === (waitsFrom(w) ?? w.length),
    },
  },
});

/** `maskCut`'s type, which `src/harness/secret-mask.ts` takes. */
export type MaskCutOf = Implementation<typeof maskCutSpec>;
