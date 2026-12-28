/**
 * What an attempt is told of the words kept for it before it started (`Said.ahead`): its brief, then a section holding them. Pure. An
 * attempt's brief is composed off the journal read after its `starting` entry, and kept words stand before that entry, so the brief
 * holds every one of them.
 */
import { quote, WORDS_QUOTE } from './quote.ts';
import type { Said, State } from './state.ts';

/** A fence longer than any run of backticks in `text`, so words that hold one cannot close theirs. */
const fenceOf = (text: string) => '`'.repeat(Math.max(3, ...(text.match(/`+/g) ?? []).map((run) => run.length + 1)));

/** One kept word: who said it, where the caller named them, and when, on one line; then the words in their fence, as data. */
const keptLines = ({ at, by, text }: Said) => {
  const fence = fenceOf(text);
  const who = by === undefined ? '' : `${quote(by.replace(/\s+/g, ' '), WORDS_QUOTE)}, `;
  return ['', `${who ? `From ${who}at` : 'At'} ${at}:`, '', `${fence}text`, text, fence];
};

/**
 * The brief a session of the task is started with: the filed brief, then `## Said before you started` with each word kept for it, in the
 * order said, under who said it and when. The filed brief alone where none was kept.
 * @param state The task's fold, whose brief and kept words are read.
 */
export const briefWithSaid = (state: Pick<State, 'brief' | 'said'>) => {
  const kept = state.said.filter((s) => s.ahead);
  if (kept.length === 0) return state.brief;
  const [these, they] = kept.length === 1 ? ['This was', 'It goes'] : ['These were', 'They go'];
  return [
    state.brief,
    '',
    '## Said before you started',
    '',
    `${these} said to you after the brief above was written and before your session began, and so given here, as said. ${they} beside the brief, not over it.`,
    ...kept.flatMap(keptLines),
  ].join('\n');
};
