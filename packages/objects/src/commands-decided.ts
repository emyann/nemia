/**
 * The two flags by which whoever answers says whose decision it was, as `nemia retry`, `nemia approve` and `nemia proposals approve` and
 * `decline` take them: `--own`, theirs, and `--word-of <user>`, a user's word passed on (`decidedFlags`), with what their help says, the
 * `decided` they make (`decidedTyped`) and the refusal of both at once (`decidedBoth`). Pure.
 */
import type { Args, Flag } from './command.ts';
import type { Decided } from './decided.ts';

/** The two flags, as a command's usage line names them. */
export const DECIDED_USAGE = '[--own | --word-of <user>]';

/** What the help of each command that takes the two flags says of them. */
export const DECIDED_HELP = [
  '--own: say that you decided it; --word-of <user>: that you pass on',
  "that user's word. One or neither: with neither it reads as not said.",
  'It is your statement, kept beside your name, and no proof',
] as const;

/**
 * `--own` and `--word-of`, each filling the key `decided` of the api's body.
 * @param command The command line's name, as a refusal of a flag says it (nemia approve).
 * @param shape The command's form, which ends each refusal.
 */
export const decidedFlags = (command: string, shape: string) =>
  [
    { flag: '--own', kind: 'switch', key: 'own', port: { keys: ['decided'] } },
    {
      flag: '--word-of',
      kind: 'name',
      key: 'wordOf',
      port: { keys: ['decided'] },
      takes: `--word-of takes the user whose word you pass on, by name: ${shape} --word-of <user>`,
      twice: `${command} takes --word-of once: one user's word. ${shape} --word-of <user>`,
    },
  ] as const satisfies readonly Flag[];

/**
 * Whether the command line says whose decision it was, by either flag.
 * @param args The command line's arguments, by key.
 */
export const saysDecided = (args: Args) => args['own'] === true || args['wordOf'] !== undefined;

/**
 * Whose decision the command line says it was, as the api's body takes it; undefined where it does not say.
 * @param args The command line's arguments, by key.
 */
export const decidedTyped = (args: Args) => {
  const of = args['wordOf'];
  return (args['own'] === true ? { how: 'own' } : typeof of === 'string' ? { how: 'relayed', of } : undefined) satisfies
    | Decided
    | undefined as Decided | undefined;
};

/**
 * The refusal of `--own` beside `--word-of`, or null: a decision is one's own or another's.
 * @param args The command line's arguments, by key.
 */
export const decidedBoth = (args: Args) =>
  args['own'] === true && args['wordOf'] !== undefined
    ? '--own says you decided it, and --word-of that you pass on the word of another: give one of them, or neither to leave it unsaid.'
    : null;
