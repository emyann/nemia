/**
 * What a line of the feed says to a person: `feedSaidWords`, without its time, which the log says of each line written, and
 * `feedLineWords`, with it, which a follower prints. Pure.
 */
import { lineDecidedWords } from 'objects';
import { blockersLine } from './asked.ts';
import { isFactoryLine, isProposalLine, isRunLine, isStoreLine, type FeedLine } from './feed.ts';

/** Whose decision an answer was, where the line is a run's or a proposal's and says it. */
const decidedOf = (l: FeedLine) => (isRunLine(l) || isProposalLine(l) ? l.decided : undefined);

/**
 * What one line of the feed says, without its time: `r-1  plan  awaiting approval  · approve it: …`, a daemon's `pid 4242  daemon
 * started  · …`, the store's `store  —  store paused by ann  · merging by hand  · since …`, a factory's `acme  —  conflicts pending
 * · …`, or a proposal's `plan-it-1a2b  —  approved  · …`; the message `emitFeed` logs. A step's line that says what blocks it ends with the
 * fix's name and where the reason is whole (`blockersLine`), so it stays one line; an answer's with whose
 * decision it was, or that nobody said (`lineDecidedWords`).
 * @param l The feed's line to say.
 */
export const feedSaidWords = (l: FeedLine) => {
  const who = isStoreLine(l) && l.by ? ` by ${l.by}` : '';
  const head = isRunLine(l)
    ? `${l.run}  ${l.step ?? '—'}`
    : isStoreLine(l)
      ? `${l.store}  —`
      : isFactoryLine(l)
        ? `${l.factory}  —`
        : isProposalLine(l)
          ? `${l.proposal}  —`
          : `pid ${l.daemon}`;
  const notes = [isStoreLine(l) ? l.why : undefined, l.note, lineDecidedWords({ reason: l.reason, decided: decidedOf(l) })].filter(
    (n) => n,
  );
  const blocks = isRunLine(l) ? blockersLine(l.blockers, l.run) : '';
  return `${head}  ${l.word}${who}${notes.map((n) => `  · ${n}`).join('')}${blocks}`;
};

/**
 * One line of the feed, for a person: `10:02:13  r-1  plan  awaiting approval  · approve it: …`: what `nemia watch` prints of it.
 * @param l The feed's line to say.
 */
export const feedLineWords = (l: FeedLine) => `${l.at.slice(11, 19)}  ${feedSaidWords(l)}`;
