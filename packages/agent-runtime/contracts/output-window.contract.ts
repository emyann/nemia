/**
 * The bytes of a session's stream one read takes (agent-runtime, src/core/output-page.ts, `outputWindowOf`), out of those still kept: a
 * stream of a session kept running keeps its latest part alone, so its positions run from its first byte ever printed while the bytes
 * before `first` are gone. A read goes on from the byte `from`, back before the byte `before`, or back from the end where it names
 * neither, and takes at most `bytes` bytes. A place whose bytes are gone is read as the first byte kept, never as other bytes than the
 * ones it names; that the page then says so is `outputPageIn`'s, and a test holds it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a stream keeps: the position of its first byte still kept, 0 while none is gone, and the position its end is at. */
export type OutputKept = { readonly first: number; readonly size: number };

/** Where a read of a stream starts or ends, one place at most, and the most bytes it takes. */
export type OutputPlaceAsked = { readonly from?: number; readonly before?: number; readonly bytes: number };

/** The bytes a read takes: `length` of them from the position `at`. */
export type OutputWindowTaken = { readonly at: number; readonly length: number };

/** Whether `n` is a position or a count: a whole number from 0. */
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** The position a place is read as: itself where its bytes are kept, else the nearest one kept. */
const nearest = (place: number, kept: OutputKept) => (place < kept.first ? kept.first : place > kept.size ? kept.size : place);

const outputWindowSpec = spec<(kept: OutputKept, ask: OutputPlaceAsked) => OutputWindowTaken>({
  requires: ({ input: [kept, ask] }) =>
    whole(kept.first) &&
    whole(kept.size) &&
    kept.first <= kept.size &&
    whole(ask.bytes) &&
    ask.bytes >= 1 &&
    (ask.from === undefined || whole(ask.from)) &&
    (ask.before === undefined || whole(ask.before)) &&
    (ask.from === undefined || ask.before === undefined),
  ensures: {
    onlyWhatIsKept: {
      description: 'A read takes bytes the stream keeps, and no others',
      condition: ({ input: [kept], output }) => kept.first <= output.at && output.length >= 0 && output.at + output.length <= kept.size,
    },
    noMoreThanAsked: {
      description: 'A read takes no more bytes than it was asked',
      condition: ({ input: [, ask], output }) => output.length <= ask.bytes,
    },
    aReadOnStartsAtItsPlace: {
      description:
        'A read on starts at its place, at the first byte kept where the bytes there are gone, and at the end where none is there yet',
      condition: ({ input: [kept, ask], output }) => ask.from === undefined || output.at === nearest(ask.from, kept),
    },
    aReadBackEndsAtItsPlace: {
      description: 'A read back ends at its place, or at the end where it names none, and takes nothing where every byte before it is gone',
      condition: ({ input: [kept, ask], output }) =>
        ask.from !== undefined || output.at + output.length === nearest(ask.before ?? kept.size, kept),
    },
    asMuchAsAskedOrAllThereIs: {
      description: 'A read takes as many bytes as it was asked, or all that are kept on its side of its place',
      condition: ({ input: [kept, ask], output }) =>
        output.length === ask.bytes || (ask.from === undefined ? output.at === kept.first : output.at + output.length === kept.size),
    },
  },
});

/** `outputWindowOf`'s type, which `src/core/output-page.ts` takes. */
export type OutputWindowOf = Implementation<typeof outputWindowSpec>;
