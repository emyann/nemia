/**
 * What a step's page draws of its chips (src/lib/stepChips.ts), read from the keys and the names it is handed, never from what a step or a
 * field is called: which chip is shown (`chipShown`) of those the page offers, the one its address asks for or the first of what the step
 * hands out; which chip of a closeout holds a thing or a field (`chipHolding`), so a link from another surface and an In chip land on the
 * part they name; the chips Nemia adds after the view's own (`ownChipsOf`) for what a closeout hands on beside its fields; the declared
 * fields that no chip draws, named apart (`leftOutOf`); and the page's title (`stepTitleOf`), which is only ever the step's own words.
 * The chips of the view itself are the one rule in `objects` (`viewChipsOf`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

const chipShownSpec = spec<(asked: string | null, offered: readonly string[], outs: readonly string[]) => string | null>({
  /** What the step hands out is offered as what it takes and the page's own views are. */
  requires: ({ input: [, offered, outs] }) => outs.every((chip) => offered.includes(chip)),
  ensures: {
    theAddressKeepsTheChoice: {
      description: 'A chip the address asks for that the page offers is the one shown',
      condition: ({ input: [asked, offered], output }) => asked === null || !offered.includes(asked) || output === asked,
    },
    elseTheFirstOut: {
      description: 'With no chip asked for, or one the page does not offer, the first the step hands out is shown',
      condition: ({ input: [asked, offered, outs], output }) =>
        (asked !== null && offered.includes(asked)) || outs.length === 0 || output === outs.at(0),
    },
    noneWithNothingOut: {
      description: 'With no chip asked for that the page offers, a step that hands nothing out shows none',
      condition: ({ input: [asked, offered, outs], output }) =>
        (asked !== null && offered.includes(asked)) || outs.length > 0 || output === null,
    },
  },
});

/** `chipShown`'s type, which src/lib/stepChips.ts takes. */
export type ChipShown = Implementation<typeof chipShownSpec>;

/** A chip as a link looks for it: its key, and what it holds, the things it is named or the fields it draws. */
export type ChipHeld = { readonly key: string; readonly holds: readonly string[] };

const chipHoldingSpec = spec<(chips: readonly ChipHeld[], sought: string) => string | null>({
  ensures: {
    theFirstThatHoldsIt: {
      description: 'The chip that holds what is sought is found, the first of them where several do',
      condition: ({ input: [chips, sought], output }) => {
        const holder = chips.find((chip) => chip.holds.includes(sought));
        return holder === undefined || output === holder.key;
      },
    },
    elseTheFirst: {
      description: 'Where no chip holds it, the first chip is found',
      condition: ({ input: [chips, sought], output }) => {
        const first = chips.at(0);
        return first === undefined || chips.some((chip) => chip.holds.includes(sought)) || output === first.key;
      },
    },
    noneOfNone: {
      description: 'A closeout with no chip has none to find',
      condition: ({ input: [chips], output }) => chips.length > 0 || output === null,
    },
  },
});

/** `chipHolding`'s type, which src/lib/stepChips.ts takes. */
export type ChipHolding = Implementation<typeof chipHoldingSpec>;

/** What a closeout hands on beside its fields, counted. */
export type HandedBeside = {
  /** How many findings it replied to. */
  readonly replies: number;
  /** How many files the step handed on, those its closeout named and those it did not. */
  readonly files: number;
  /** Whether the closeout's view draws its files already, and none is left that it did not name. */
  readonly filesDrawn: boolean;
  /** How many values it handed on. */
  readonly values: number;
};

/** A chip Nemia adds after those of the view: what it is of, which is its key and its name, and how many it counts. */
export type OwnChip = { readonly of: 'replies' | 'files' | 'values'; readonly count: number };

/** Whether `chips` has one of `of` that counts `count`. */
const counts = (chips: readonly OwnChip[], of: OwnChip['of'], count: number) =>
  chips.some((chip) => chip.of === of && chip.count === count);

/** Whether `chips` has none of `of`. */
const lacks = (chips: readonly OwnChip[], of: OwnChip['of']) => chips.every((chip) => chip.of !== of);

/** Whether the files are given a chip of their own: some are handed on, and the view leaves one of them out. */
const filesApart = (beside: HandedBeside) => beside.files > 0 && !beside.filesDrawn;

/** Where a chip of each kind stands among Nemia's own. */
const placeOf = (of: OwnChip['of']) => (of === 'replies' ? 0 : of === 'files' ? 1 : 2);

const ownChipsOfSpec = spec<(beside: HandedBeside) => readonly OwnChip[]>({
  requires: ({ input: [{ replies, files, values }] }) =>
    Number.isInteger(replies) && replies >= 0 && Number.isInteger(files) && files >= 0 && Number.isInteger(values) && values >= 0,
  ensures: {
    repliesWhereAny: {
      description: 'The replies have a chip that counts them exactly where the closeout replied to a finding',
      condition: ({ input: [beside], output }) =>
        beside.replies > 0 ? counts(output, 'replies', beside.replies) : lacks(output, 'replies'),
    },
    filesTheViewLeavesOut: {
      description: 'The files have a chip that counts them exactly where some are handed on that the view does not draw',
      condition: ({ input: [beside], output }) => (filesApart(beside) ? counts(output, 'files', beside.files) : lacks(output, 'files')),
    },
    valuesWhereAny: {
      description: 'The values have a chip that counts them exactly where the closeout handed one on',
      condition: ({ input: [beside], output }) => (beside.values > 0 ? counts(output, 'values', beside.values) : lacks(output, 'values')),
    },
    oneOfEachInOrder: {
      description: 'There is at most one chip of each, the replies before the files and the files before the values',
      condition: ({ output }) =>
        output.every((chip, i) => {
          const next = output.at(i + 1);
          return i + 1 >= output.length || (next !== undefined && placeOf(chip.of) < placeOf(next.of));
        }),
    },
  },
});

/** `ownChipsOf`'s type, which src/lib/stepChips.ts takes. */
export type OwnChipsOf = Implementation<typeof ownChipsOfSpec>;

/** A declared field as the note of what was left out reads it: its name, whether it was given, and whether what was given holds nothing. */
export type FieldGiven = { readonly name: string; readonly given: boolean; readonly empty: boolean };

/** The declared fields no chip draws, by name: those given empty, and those not given. */
export type LeftOut = { readonly empty: readonly string[]; readonly missing: readonly string[] };

/** Whether two lists of names hold the same names in the same order. */
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((name, i) => name === b.at(i));

const leftOutOfSpec = spec<(fields: readonly FieldGiven[]) => LeftOut>({
  ensures: {
    emptyNamesTheEmpty: {
      description: 'The note names each field given empty, in the schema order, and no other',
      condition: ({ input: [fields], output }) =>
        same(
          output.empty,
          fields.filter((f) => f.given && f.empty).map((f) => f.name),
        ),
    },
    missingNamesTheUngiven: {
      description: 'The note names each declared field not given, in the schema order, and no other',
      condition: ({ input: [fields], output }) =>
        same(
          output.missing,
          fields.filter((f) => !f.given).map((f) => f.name),
        ),
    },
  },
});

/** `leftOutOf`'s type, which src/lib/stepChips.ts takes. */
export type LeftOutOf = Implementation<typeof leftOutOfSpec>;

/** What a step has said of itself, null where it said nothing: its closeout's summary, and the message its status is served with. */
export type StepSaid = {
  readonly summary: string | null;
  readonly message: string | null;
  /** Whether a session runs the step, now or later: its message then says where the session stands, and is the main view's to say. */
  readonly session: boolean;
};

const stepTitleOfSpec = spec<(said: StepSaid) => string | null>({
  ensures: {
    theSummaryFirst: {
      description: 'A step that signed off is titled by its closeout’s summary, as written',
      condition: ({ input: [said], output }) => said.summary === null || output === said.summary,
    },
    elseItsMessageWithNoSession: {
      description: 'A node that runs no session and has no closeout is titled by its served message',
      condition: ({ input: [said], output }) => said.summary !== null || said.session || output === said.message,
    },
    aSessionWithNoCloseoutHasNone: {
      description: 'A step whose session has not signed off has no title but its name and its state',
      condition: ({ input: [said], output }) => said.summary !== null || !said.session || output === null,
    },
  },
});

/** `stepTitleOf`'s type, which src/lib/stepChips.ts takes. */
export type StepTitleOf = Implementation<typeof stepTitleOfSpec>;
