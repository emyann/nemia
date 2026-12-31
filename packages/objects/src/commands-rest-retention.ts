/**
 * The words of `nemia retention <factory>`, how long a factory's finished runs keep their folders and transcripts, served by
 * `PUT /api/factories/:name/retention`. With no clock named it changes none, and with `--dry-run` it writes nothing: it answers what
 * holds. Only the admin role grants it, since it says what is removed for good. Pure.
 */
import type { Args, CommandWords, Flag } from './command.ts';
import { DRY_RUN } from './commands-flags.ts';
import { daysOfWord } from './retention.ts';

/** What `nemia retention` takes. */
const USAGE = '<factory> [--succeeded-days <n>] [--failed-days <n>] [--transcripts-days <n>] [--dry-run]';

/** How it is typed, as its refusals end on it. */
const SHAPE = `nemia retention ${USAGE}, as nemia retention hiring --transcripts-days never`;

/** The flag of one clock: whole days, `never`, or `server`. */
const clock = (flag: string, key: string) =>
  ({
    flag,
    kind: 'name',
    key,
    takes: `${flag} takes a number of days from 0, never, or server: ${SHAPE}`,
    twice: `nemia retention takes ${flag} once: ${SHAPE}`,
  }) as const satisfies Flag;

/** The refusal of a clock's word that is neither, or null where each is one. */
const wordsRefusal = (args: Args) => {
  for (const key of ['succeeded', 'failed', 'transcripts']) {
    const word = args[key];
    if (word !== undefined && word !== 'server' && daysOfWord(String(word)) === undefined)
      return `a clock is a number of days from 0, never, or server, not ${String(word)}: ${SHAPE}.`;
  }
  return null;
};

/** `nemia retention <factory>`: how long its finished runs keep their folders, set, or, with no clock, said. */
export const RETENTION_WORDS = {
  name: 'retention',
  usage: USAGE,
  help: [
    'how long the finished runs of a factory keep their work folders,',
    'worktrees and transcripts, and set it: days from 0, never to keep them,',
    'or server to follow the server. With no clock it changes none and says',
    'what holds, who set it and what is past it already. --dry-run says that',
    'of the days given. Only you set them',
  ],
  spec: {
    positionals: [{ key: 'factory', takes: 'required', kind: 'name', port: { keys: ['name'] } }],
    flags: [clock('--succeeded-days', 'succeeded'), clock('--failed-days', 'failed'), clock('--transcripts-days', 'transcripts'), DRY_RUN],
    unknown: (arg) => `nemia retention takes a factory and its clocks, not ${arg}: ${SHAPE}.`,
    missing: `nemia retention takes a factory: ${SHAPE}.`,
  },
  check: wordsRefusal,
  writes: true,
  asksAlways: true,
  class: { bare: 'ask', readsUnder: '--dry-run' },
  served: [{ endpoint: 'factories.setRetention' }],
} as const satisfies CommandWords;
