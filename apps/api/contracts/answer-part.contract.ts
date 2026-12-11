/**
 * Which part of an answer past the port's bound a call reads (apps/api, src/mcp/bound.ts, `answerPartOf`): the answer's whole text as the
 * api answered it (its JSON, or a `Table`'s lines), read from the character `from` that the call's `answerPart` names, at most `room`
 * characters (the bound less the room the part's own note takes). A part starts where the one before it ended, so the parts read in
 * turn from 0 give every character of the answer once, in order; it is as long as the room gives, and never ends between the two halves
 * of a character JavaScript holds as two code units (a surrogate pair), so each part is text a host reads. A `from` that is no start of a
 * part — not a whole number, past the text, or inside such a pair — is refused, and the port says to read the answer from its start.
 * Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Where a part ends (`to`, exclusive) and where the part after it starts (`next`), null where it is the last; or why none is read from
 * where the call asked.
 */
export type AnswerPart =
  | { readonly kind: 'part'; readonly to: number; readonly next: number | null }
  | { readonly kind: 'refused' };

/** Whether `unit`, one UTF-16 code unit, opens a surrogate pair: the character it begins goes on in the unit after it. */
const opensPair = (unit: string) => unit >= '\uD800' && unit <= '\uDBFF';

/** Whether a part of `text` may start at `from`: a whole number, within the text, and not between the two units of a pair. */
const startsAPart = (text: string, from: number) =>
  Number.isInteger(from) && from >= 0 && from < text.length && !(from > 0 && opensPair(text.charAt(from - 1)));

/** Whether a part of `text` may end at `to`: at the text's end, or after a unit that opens no pair. */
const endsAPart = (text: string, to: number) => to === text.length || !opensPair(text.charAt(to - 1));

/** Where the room from `from` runs out in `text`: `room` characters on, or the text's end where that comes first. */
const roomEnd = (text: string, room: number, from: number) => (from + room < text.length ? from + room : text.length);

const answerPartSpec = spec<(text: string, room: number, from: number) => AnswerPart>({
  requires: ({ input: [text, room] }) => text.length > 0 && Number.isInteger(room) && room >= 2,
  ensures: {
    readExactlyFromAStart: {
      description: 'A part is read exactly where the call asks from a start of one: within the text, never inside a pair',
      condition: ({ input: [text, , from], output }) => (output.kind === 'part') === startsAPart(text, from),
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
    aPartSplitsNoCharacter: {
      description: "A part ends at the text's end or between two characters, never between the halves of a pair",
      condition: ({ input: [text], output }) => output.kind !== 'part' || endsAPart(text, output.to),
    },
    aPartIsAsLongAsTheRoomGives: {
      description: 'A part runs to where the room runs out, one unit short only where that would split a pair',
      condition: ({ input: [text, room, from], output }) => {
        if (output.kind !== 'part') return true;
        const end = roomEnd(text, room, from);
        return output.to === end || (!endsAPart(text, end) && output.to === end - 1);
      },
    },
    theNextPartStartsWhereThisEnds: {
      description: "The part after it starts where it ends, and the last part, which ends at the text's end, names none",
      condition: ({ input: [text], output }) =>
        output.kind !== 'part' || output.next === (output.to < text.length ? output.to : null),
    },
  },
});

/** `answerPartOf`'s type, which `src/mcp/bound.ts` takes. */
export type AnswerPartOf = Implementation<typeof answerPartSpec>;
