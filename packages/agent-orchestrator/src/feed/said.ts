/**
 * What a line of the feed says to a person: `feedSaidWords`, without its time, which the log says of each line written, and
 * `feedLineWords`, with it, which a follower prints. Pure.
 */
import type { Decided } from 'objects';
import type { Reason } from './reason.ts';
import { blockersLine } from './asked.ts';
import { isFactoryLine, isProposalLine, isRunLine, isStoreLine, type FeedLine } from './feed.ts';

/** The reasons of a line that says an answer, a yes or a no. */
const ANSWERED: readonly (string | undefined)[] = ['Approved', 'Answered', 'Declined'] satisfies readonly Reason[];

/**
 * Whose decision an answer was, in objects' `decidedWords` word for word: this file is loaded with no Schema, so it takes no value of
 * theirs.
 */
const decidedWords = (said: Decided | undefined) =>
  said === undefined ? 'not said' : said.how === 'own' ? 'own decision' : `on ${said.of}'s word`;

/** Whose decision the answer a line says was, or that nobody said; none on a line that says no answer. */
const decidedNote = (l: FeedLine) =>
  (isRunLine(l) || isProposalLine(l)) && ANSWERED.includes(l.reason) ? decidedWords(l.decided) : undefined;

/**
 * What one line of the feed says, without its time: `r-1  plan  awaiting approval  · approve it: …`, a daemon's `pid 4242  daemon
 * started  · …`, the store's `store  —  store paused by ann  · merging by hand  · since …`, a factory's `acme  —  conflicts pending
 * · …`, or a proposal's `plan-it-1a2b  —  approved  · …`; the message `emitFeed` logs. A step's line that says what blocks it ends with the
 * fix's name and where the reason is whole (`blockersLine`), so it stays one line; an answer's with whose
 * decision it was, or that nobody said (`decidedNote`).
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
  const notes = [isStoreLine(l) ? l.why : undefined, l.note, decidedNote(l)].filter((n) => n);
  const blocks = isRunLine(l) ? blockersLine(l.blockers, l.run) : '';
  return `${head}  ${l.word}${who}${notes.map((n) => `  · ${n}`).join('')}${blocks}`;
};

/**
 * One line of the feed, for a person: `10:02:13  r-1  plan  awaiting approval  · approve it: …`: what `nemia watch` prints of it.
 * @param l The feed's line to say.
 */
export const feedLineWords = (l: FeedLine) => `${l.at.slice(11, 19)}  ${feedSaidWords(l)}`;
