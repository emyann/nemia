/**
 * Which part of an answer past the port's bound a call reads (apps/api, src/mcp/bound.ts, `answerPartOf`): the answer's whole text as the
 * api answered it (its JSON, or a `Table`'s lines), read from the character `from` that the call's `answerPart` names, at most `room`
 * characters (the bound less the room the part's own note takes). A part starts where the one before it ended, so the parts read in
 * turn from 0 give every character of the answer once, in order; it is as long as the room gives, and never ends between the two halves
 * of a character JavaScript holds as two code units (a surrogate pair), so each part is text a host reads: that the pair is kept whole is
 * tested (`src/mcp/bound.test.ts`), since the verifier reads no comparison between two strings. A `from` past the text is refused, and
 * the port says to read the answer from its start. Pure.
 */
import { assume, type Implementation, spec } from '@emyann/tsverify';
import { opensPair } from '../src/mcp/pair.ts';

/**
 * Where a part ends (`to`, exclusive) and where the part after it starts (`next`), null where it is the last; or why none is read from
 * where the call asked.
 */
export type AnswerPart = { readonly kind: 'part'; readonly to: number; readonly next: number | null } | { readonly kind: 'refused' };

/** The longest text, room and place the verifier ranges over: far past any answer of the port. */
const LONGEST = 1_000_000_000;

/** Whether a part of `text` can start at `from`: within the text. */
const withinText = (text: string, from: number) => from < text.length;

/** Where the room from `from` runs out in `text`: `room` characters on, or the text's end where that comes first. */
const roomEnd = (text: string, room: number, from: number) => (from + room < text.length ? from + room : text.length);

const answerPartSpec = spec<(text: string, room: number, from: number) => AnswerPart>({
  requires: ({ input: [text, room, from] }) =>
    text.length > 0 &&
    text.length <= LONGEST &&
    Number.isInteger(room) &&
    room >= 2 &&
    room <= LONGEST &&
    Number.isInteger(from) &&
    from >= 0 &&
    from <= LONGEST,
  ensures: {
    readExactlyFromWithinTheText: {
      description: 'A part is read exactly where the call asks from a character within the text',
      condition: ({ input: [text, , from], output }) => (output.kind === 'part') === withinText(text, from),
    },
    aPartReadsOnward: {
      description: 'A part holds at least one character, so reading part after part ends',
      condition: ({ input: [, , from], output }) => output.kind !== 'part' || output.to > from,
    },
    aPartFitsTheRoomAndTheText: {
      description: 'A part holds no more than the room gives, and ends within the text',
      condition: ({ input: [text, room, from], output }) =>
        output.kind !== 'part' || (output.to <= from + room && output.to <= text.length),
    },
    aPartIsAsLongAsTheRoomGives: {
      description: 'A part runs to where the room runs out, or one unit short of it where that would split a surrogate pair',
      condition: ({ input: [text, room, from], output }) => {
        if (output.kind !== 'part') return true;
        const end = roomEnd(text, room, from);
        return output.to === end || output.to === end - 1;
      },
    },
    theNextPartStartsWhereThisEnds: {
      description: "The part after it starts where it ends, and the last part, which ends at the text's end, names none",
      condition: ({ input: [text], output }) => output.kind !== 'part' || output.next === (output.to < text.length ? output.to : null),
    },
  },
});

/** `answerPartOf`'s type, which `src/mcp/bound.ts` takes. */
export type AnswerPartOf = Implementation<typeof answerPartSpec>;

/**
 * The code's `opensPair` (a code unit is the first of a surrogate pair), declared pure and nothing more: the verifier cannot read a
 * comparison between two strings. It is imported from `src/mcp/pair.ts`, a file of its own that imports no contract.
 *
 * What the verifier therefore does not hold, and `src/mcp/bound.test.ts` does (a part is well formed text, so none ends between the two
 * halves of a pair): design's law that no part splits a pair; `aPartIsAsLongAsTheRoomGives` allows a part one unit short of the room without
 * saying that only a pair makes it so; and a `from` inside a pair is not refused (`readExactlyFromWithinTheText`), its part opening with a
 * lone half. A token this port wrote never names one.
 */
export const opensPairIsPure = assume(opensPair, { pure: true });
