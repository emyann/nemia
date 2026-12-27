/**
 * What a read of the daemon's log is of (agent-orchestrator, src/daemon/log.ts, `daemonLogAsked`), from what it was asked and the place the
 * log is kept in now (`place`, a digest of the unit or of the file's identity): how many lines it reads at most, or the refusal the door
 * answers. A read names at most one position an earlier page gave, to read on from it (`from`) or back before it (`before`), each here as
 * the place it is in; it names none for the last lines. A position is of one place: one kept across a restart that moved the log, or a
 * rotation that began another file, would name another line there, so it is refused rather than read. How a position is spelled is the
 * door's: a test holds it. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { PageBounds } from 'objects';

/** What a read asked, each null where it was not: `from` and `before` as the place their position is in. */
export type DaemonLogAsk = {
  readonly from: string | null;
  readonly before: string | null;
  readonly limit: number | null;
};

/** The most lines the read takes, or what it is refused for. */
export type DaemonLogRead = { readonly lines: number } | { readonly refused: 'positions' | 'limit' | 'moved' };

/** Whether a read names both ends to read from. */
const bothNamed = (ask: DaemonLogAsk) => ask.from !== null && ask.before !== null;

/** Whether a `limit` is one a read takes: none, or a whole number from 1. */
const limitTaken = (limit: number | null) => limit === null || (Number.isInteger(limit) && limit >= 1);

/** Whether a read names a position in another place than the log's. */
const elsewhere = (ask: DaemonLogAsk, place: string) =>
  (ask.from !== null && ask.from !== place) || (ask.before !== null && ask.before !== place);

const daemonLogAskedSpec = spec<(ask: DaemonLogAsk, place: string, bounds: PageBounds) => DaemonLogRead>({
  requires: ({ input: [, , bounds] }) =>
    Number.isSafeInteger(bounds.byDefault) && Number.isSafeInteger(bounds.most) && bounds.byDefault >= 1 && bounds.byDefault <= bounds.most,
  ensures: {
    refusedForItsPositionsExactlyWhenItNamesTwo: {
      description: 'A read is refused for its positions exactly when it names both a from and a before',
      condition: ({ input: [ask], output }) => ('refused' in output && output.refused === 'positions') === bothNamed(ask),
    },
    refusedForItsLimitExactlyWhenItIsNoCount: {
      description: 'A read of one position at most is refused for its limit exactly when that is no whole number from 1',
      condition: ({ input: [ask], output }) =>
        bothNamed(ask) || ('refused' in output && output.refused === 'limit') === !limitTaken(ask.limit),
    },
    refusedAsMovedExactlyWhenItsPositionIsElsewhere: {
      description: 'A read asked right is refused as moved exactly when its position is in another place than the log is kept in now',
      condition: ({ input: [ask, place], output }) =>
        bothNamed(ask) || !limitTaken(ask.limit) || ('refused' in output && output.refused === 'moved') === elsewhere(ask, place),
    },
    asManyLinesAsAskedUpToTheMost: {
      description: 'A read is of as many lines as it asks, the default where it asks no count, and never more than the most',
      condition: ({ input: [ask, , bounds], output }) =>
        'refused' in output || output.lines === Math.min(ask.limit ?? bounds.byDefault, bounds.most),
    },
  },
});

/** `daemonLogAsked`'s type, which `src/daemon/log.ts` takes. */
export type DaemonLogAskedOf = Implementation<typeof daemonLogAskedSpec>;
