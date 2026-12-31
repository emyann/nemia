/**
 * How long a factory's finished runs keep what they leave: `nemia retention <factory> [--succeeded-days <n>] [--failed-days <n>]
 * [--transcripts-days <n>] [--dry-run]` (`factories.setRetention`), the clocks given set, or, with `--dry-run`, only what would hold, with
 * who set each and what is past them already. The api takes it from a caller the admin role is bound to.
 */
import { type Args, bytesWords, daysOfWord, type FactoryRetentionSet, keptDaysWords, RETENTION_CLOCKS, RETENTION_WORDS } from 'objects';
import { asked } from '../../objects.ts';
import { said, textArg } from '../requests.ts';

/** What each clock counts from and keeps, as its line starts. */
const KEEPS = { succeeded: 'folders after a success', failed: 'folders after a failure', transcripts: 'transcripts' };

/** The clocks `args` gives, by name; none for one not given. */
const clocksOf = (args: Args) => {
  const set: FactoryRetentionSet = Object.fromEntries(
    RETENTION_CLOCKS.flatMap((clock) => {
      const word = textArg(args, clock);
      return word === undefined ? [] : [[clock, word === 'server' || word === 'never' ? word : daysOfWord(word)]];
    }),
  );
  return set;
};

/**
 * `nemia retention`'s runner: the days that hold and who set each, and what is past them already.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function retention(args: Args) {
  const name = textArg(args, 'factory') ?? '';
  const answer = await asked(RETENTION_WORDS.name, (c) =>
    c.factories.setRetention({ params: { name }, payload: clocksOf(args), query: args.dryRun !== undefined ? { dryRun: 'All' } : {} }),
  );
  const { runs, bytes } = answer.past;
  said([
    answer.dryRun ? `dry run: ${answer.factory} would keep; nothing was written` : `${answer.factory} keeps`,
    ...RETENTION_CLOCKS.map(
      (clock) => `  ${KEEPS[clock]}: ${keptDaysWords(answer.retention[clock].days)}, set by the ${answer.retention[clock].by}`,
    ),
    runs === 0
      ? 'no finished run is past them'
      : `${runs} finished run${runs === 1 ? ' is' : 's are'} past them, ${bytesWords(bytes)}${answer.dryRun ? ' would go' : ' to go'} at the next sweep, or once the week's notice given is over`,
  ]);
  return 0;
}
