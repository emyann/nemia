/**
 * The words of `nemia factory move`: a factory read whole from the store one context names and filed on the store another names, its
 * volumes given there (a writable one cloned from a git URL or given a folder, a read-only one judged), its cards following it or
 * staying. The client asks the two daemons, each by its own context; neither is asked to write the other. Pure.
 */
import type { Args, CommandWords, Spec } from './command.ts';
import { leftOut } from './commands-flags.ts';
import { MOVE_CARDS } from './factory-move.ts';

/** The command line `nemia factory move` takes. */
const MOVE_USAGE = '<name> --to <context> [--from <context>] [--volume <name>=<url|path> ...] [--cards follow|stay]';

/** `nemia factory move`'s spec: the factory, the contexts, a `--volume` as often as needed, and `--cards`. */
const MOVE_SPEC: Spec = {
  positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
  flags: [
    {
      flag: '--to',
      kind: 'name',
      key: 'to',
      takes: '--to takes the context of the store the factory moves to, as nemia config get-contexts lists it: --to <context>',
      twice: 'take --to once: a factory moves to one store.',
    },
    {
      flag: '--from',
      kind: 'name',
      key: 'from',
      takes: '--from takes the context of the store the factory is in, as nemia config get-contexts lists it: --from <context>',
      twice: 'take --from once: a factory moves from one store.',
    },
    {
      flag: '--volume',
      kind: 'text',
      key: 'volumes',
      many: true,
      takes:
        "--volume takes a volume's name (its path on the source where it has none) and what the target is given for it, a git URL to clone or a folder of its machine by its whole path: --volume <name>=<url|path>",
    },
    {
      flag: '--cards',
      kind: 'name',
      key: 'cards',
      takes: "--cards takes follow, the factory's unstarted cards filed on the target, or stay, left on the source: --cards follow|stay",
      twice: 'take --cards once: the cards follow the factory or stay.',
    },
  ],
  unknown: (arg) =>
    retiredMoveRepo(arg) ??
    (arg.startsWith('-')
      ? `nemia factory move does not take ${arg}. It takes the factory, --to <context>, --from <context>, --volume <name>=<url|path> as often as needed, and --cards follow|stay.`
      : `nemia factory move moves one factory, and ${arg} is a second: nemia factory move <name> --to <context>, once per factory.`),
  missing: 'nemia factory move takes the factory to move, as nemia get factories lists it: nemia factory move <name> --to <context>.',
};

/**
 * Whether `arg` is the retired `--repo` of `nemia factory move`, and, where it is, its refusal: a repository is a writable volume,
 * given by its name.
 * @param arg The argument as typed.
 */
const retiredMoveRepo = (arg: string) =>
  arg === '--repo' || arg.startsWith('--repo=')
    ? 'nemia factory move does not take --repo: a repository a factory works on is a writable volume. Give it with --volume <name>=<url|path>, the volume by its name (nemia get volumes -n <factory>), or by its path on the source where it has none.'
    : undefined;

/** The values of a many flag, as the parser collected them. */
const valuesOf = (args: Args, key: string) => {
  const value = args[key];
  return (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []) satisfies readonly string[] as readonly string[];
};

/** The refusal of a `--volume` value with no `=`, or with nothing on either side of it; null where each holds one. */
const unpaired = (values: readonly string[]) => {
  const bad = values.find((v) => v.indexOf('=') <= 0 || v.indexOf('=') === v.length - 1);
  return bad === undefined ? null : `--volume takes <name>=<url|path>, and ${bad} is not one: --volume <name>=<url|path>`;
};

/** What `nemia factory move` refuses of what was typed, before any daemon is asked; null where it takes it. */
function moveRefused(args: Args) {
  const left = leftOut(MOVE_SPEC, args);
  if (left !== null) return left;
  const to = args['to'];
  if (typeof to !== 'string')
    return 'nemia factory move takes the context of the store to move to: nemia factory move <name> --to <context> (nemia config get-contexts lists them).';
  if (args['from'] === to)
    return `nemia factory move takes two stores, and --from and --to both name ${to}: give --to the context of the other store (nemia config get-contexts).`;
  const cards = args['cards'];
  if (cards !== undefined && !MOVE_CARDS.some((word) => word === cards))
    return `--cards takes follow or stay, and ${String(cards)} is neither: --cards follow|stay.`;
  return unpaired(valuesOf(args, 'volumes'));
}

/** `nemia factory move`: a factory read whole from one context's store and filed on another's, never trusted there. */
export const FACTORY_MOVE_WORDS = {
  name: 'factory move',
  served: [
    { endpoint: 'factories.import', tool: false },
    { endpoint: 'factories.export', tool: false },
  ],
  usage: MOVE_USAGE,
  help: [
    "move a factory to the store another context names: its file, its tree's",
    'edits and its unstarted cards; its volumes given there, left',
    'untrusted; the source kept until nemia delete factories/<name>',
  ],
  spec: MOVE_SPEC,
  check: moveRefused,
  writes: true,
  class: 'ask',
  asksAlways: true,
  only: {
    side: 'cli',
    why: "it asks two daemons, each by its context: the api serves its halves as the Factory's `export` and `import` of `objects`' Api",
  },
} as const satisfies CommandWords;
