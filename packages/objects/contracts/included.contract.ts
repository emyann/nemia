/**
 * Which parts a fuller read answers (objects, src/included.ts, `includedOf`): the record of a run, a run's step, the daemon, the pause
 * and the server are each one read whose answer is made of parts — a run's record, its lines and what it concluded; a step's tries,
 * what it was told and its path; the daemon, the quota, the run slots and the passes; the pause, its timeout and what a pause at once
 * would cut; the server's version, its upgrades, the store and the milestones — and `?include=` names the parts a call asks for,
 * comma-separated, as JSON:API's `include` names what a document carries beside its data. The names are split as a sparse fieldset is
 * (`fieldsNamed`) before this is asked: `asked` is null where the query was not given.
 *
 * None asked, or an empty list, answers the read's defaults, so a client asks only for the parts it shows and a poll asks no more than
 * it reads. A name the read does not have refuses the whole call, naming the first such name, rather than answer less than was asked.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The parts a call answers, or the first name asked that is no part of the read. */
export type Included =
  | { readonly kind: 'included'; readonly parts: readonly string[] }
  | { readonly kind: 'refused'; readonly unknown: string };

/** Whether `name` is one of `names`. */
const among = (names: readonly string[], name: string) => names.some((n) => n === name);

/** Whether every name of `xs` is one of `ys`. */
const within = (xs: readonly string[], ys: readonly string[]) => xs.every((x) => among(ys, x));

/** Whether the call asked for no part by name: no query, or an empty one. */
const noneAsked = (asked: readonly string[] | null) => asked === null || asked.length === 0;

/** The first name of `asked` that is no part of the read; undefined where each is one. */
const firstUnknown = (asked: readonly string[], parts: readonly string[]) => asked.find((a) => !among(parts, a));

const includedOfSpec = spec<(asked: readonly string[] | null, parts: readonly string[], defaults: readonly string[]) => Included>({
  requires: ({ input: [, parts, defaults] }) => parts.length > 0 && defaults.length > 0 && within(defaults, parts),
  ensures: {
    refusedExactlyWhereANameIsNoPart: {
      description: 'A call is refused exactly when it names something that is no part of the read',
      condition: ({ input: [asked, parts], output }) =>
        (output.kind === 'refused') === (asked !== null && asked.some((a) => !among(parts, a))),
    },
    refusalNamesTheFirstUnknown: {
      description: 'A refusal names the first name asked that is no part of the read, so its message says what to drop',
      condition: ({ input: [asked, parts], output }) =>
        output.kind !== 'refused' || (asked !== null && output.unknown === firstUnknown(asked, parts)),
    },
    answersOnlyItsOwnParts: {
      description: 'Every part answered is a part of the read',
      condition: ({ input: [, parts], output }) => output.kind !== 'included' || within(output.parts, parts),
    },
    answersWhatWasAsked: {
      description: 'Where parts are named, the call answers each part named and none it did not name',
      condition: ({ input: [asked], output }) =>
        output.kind !== 'included' ||
        noneAsked(asked) ||
        (asked !== null && within(asked, output.parts) && within(output.parts, asked)),
    },
    defaultsWhereNoneAsked: {
      description: "Where no part is named, the call answers the read's defaults and nothing else",
      condition: ({ input: [asked, , defaults], output }) =>
        !noneAsked(asked) || (output.kind === 'included' && within(defaults, output.parts) && within(output.parts, defaults)),
    },
  },
});

/** `includedOf`'s type, which `src/included.ts` takes. */
export type IncludedOf = Implementation<typeof includedOfSpec>;
