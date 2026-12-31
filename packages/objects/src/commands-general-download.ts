/**
 * The words of `nemia download`: the bytes of one object that is a file, written out where it is typed. Today a product, a file a step of a
 * run left; another kind with bytes is named the same way. Pure.
 */
import { CLI, type CommandWords } from './command.ts';
import { NAMESPACE_FOUND } from './commands-flags.ts';

/** The command line `nemia download`'s refusals end on. */
const FORM = `${CLI} download <product> [--out <path>]`;

/** `nemia download`: the bytes of a product written to a file. */
export const DOWNLOAD_WORDS = {
  name: 'download',
  served: [{ endpoint: 'products.getAll', tool: false }, { endpoint: 'products.content' }],
  port: { own: { ...NAMESPACE_FOUND, as: 'the shell writes the file itself out, never a small picture of it', beside: 'the shell asks for no small picture' } },
  usage: '<product> [--out <path>]',
  help: [
    'write out a file a step of a run left, by the name nemia get products',
    'gives it: to --out, or to a file of its own name where the command is typed;',
    'a file that is there already is never written over. Over MCP, download',
    'answers a link to the file, never its bytes',
  ],
  spec: {
    positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
    flags: [
      {
        flag: '--out',
        kind: 'text',
        key: 'out',
        port: { off: 'the port answers a link to the file, and writes nothing on your machine' },
        takes: `--out takes the path to write the file to: ${FORM}`,
        twice: `${CLI} download takes --out once: ${FORM}`,
      },
    ],
    unknown: (arg) => `${CLI} download does not take ${arg}: ${FORM}`,
    missing: `${CLI} download takes the name of a file, as ${CLI} get products lists it: ${FORM}`,
  },
  writes: false,
  class: 'read',
  only: {
    side: 'cli',
    why: "the client reads the product (its `getAll`) and its bytes (its `content`), and writes them where it is typed: no route of its own",
  },
} as const satisfies CommandWords;
