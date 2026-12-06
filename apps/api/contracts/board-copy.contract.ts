/**
 * Which copy of a board file answers a request (apps/api, src/board/board.ts, `copyOf`): the board's build writes, beside each
 * compressible file, a brotli copy (`<file>.br`) and a gzip one (`<file>.gz`), and the board's handler answers with the copy the
 * request accepts, else with the file as it is (`identity`, RFC 9110's word for no content coding).
 *
 * A coding is accepted by the q-value the request's `Accept-Encoding` gives it: its own where the header names it, else the wildcard's
 * (`*`) where the header has one, else none (RFC 9110, section 12.5.3). A q of 0 refuses it. A request that sends no header names
 * nothing, and is answered the file as it is, as Hono's `compress` answers it. A copy is answered only where it is present: a board built
 * before its build wrote copies, or a file too small to have one, is served as it is, and `compress` treats it as it does today. Of two
 * copies present and accepted, the higher q wins, and brotli on a tie, since it is the smaller.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * The q-value a request's `Accept-Encoding` gives each coding the board keeps a copy in, and the wildcard `*`, as Hono's parser reads
 * them (`hono/accepts`, each between 0 and 1); undefined where the header does not name it.
 */
export type Weights = {
  readonly br: number | undefined;
  readonly gzip: number | undefined;
  readonly any: number | undefined;
};

/** Which copies of the file the board's folder holds: `<file>.br` and `<file>.gz`. */
export type Copies = { readonly br: boolean; readonly gzip: boolean };

/** What answers the request: the brotli copy, the gzip copy, or the file as it is. */
export type Coding = 'br' | 'gzip' | 'identity';

/** Whether `q` is a q-value: a number from 0 to 1, or no value. */
const isQ = (q: number | undefined) => q === undefined || (q >= 0 && q <= 1);

/** The q a coding is accepted at: its own where named, else the wildcard's, else 0. */
const weightOf = (own: number | undefined, any: number | undefined) => (own !== undefined ? own : any !== undefined ? any : 0);

/** Whether the brotli copy is present and accepted. */
const brOk = (weights: Weights, copies: Copies) => copies.br && weightOf(weights.br, weights.any) > 0;

/** Whether the gzip copy is present and accepted. */
const gzipOk = (weights: Weights, copies: Copies) => copies.gzip && weightOf(weights.gzip, weights.any) > 0;

const copyOfSpec = spec<(weights: Weights, copies: Copies) => Coding>({
  requires: ({ input: [weights] }) => isQ(weights.br) && isQ(weights.gzip) && isQ(weights.any),
  ensures: {
    thePlainFileWhenNoCopyIsAccepted: {
      description: 'With no copy both present and accepted, the request is answered the file as it is',
      condition: ({ input: [weights, copies], output }) =>
        brOk(weights, copies) || gzipOk(weights, copies) || output === 'identity',
    },
    aCopyWhenOneIsAccepted: {
      description: 'With a copy present and accepted, the request is answered a copy, never the file as it is',
      condition: ({ input: [weights, copies], output }) =>
        !(brOk(weights, copies) || gzipOk(weights, copies)) || output !== 'identity',
    },
    brotliOnlyWhenPresentAndAccepted: {
      description: 'The brotli copy answers only where it is present and the request accepts br, by name or by *, above q=0',
      condition: ({ input: [weights, copies], output }) => output !== 'br' || brOk(weights, copies),
    },
    gzipOnlyWhenPresentAndAccepted: {
      description: 'The gzip copy answers only where it is present and the request accepts gzip, by name or by *, above q=0',
      condition: ({ input: [weights, copies], output }) => output !== 'gzip' || gzipOk(weights, copies),
    },
    brotliWhenWeighedAsHighOrHigher: {
      description: 'Of two copies present and accepted, brotli answers where its q is at least gzip’s',
      condition: ({ input: [weights, copies], output }) =>
        !(brOk(weights, copies) && gzipOk(weights, copies)) ||
        weightOf(weights.br, weights.any) < weightOf(weights.gzip, weights.any) ||
        output === 'br',
    },
    gzipWhenWeighedHigher: {
      description: 'Of two copies present and accepted, gzip answers where its q is above brotli’s',
      condition: ({ input: [weights, copies], output }) =>
        !(brOk(weights, copies) && gzipOk(weights, copies)) ||
        weightOf(weights.gzip, weights.any) <= weightOf(weights.br, weights.any) ||
        output === 'gzip',
    },
  },
});

/** `copyOf`'s type, which `src/board/board.ts` takes: it then imports nothing of tsverify. */
export type CopyOf = Implementation<typeof copyOfSpec>;
