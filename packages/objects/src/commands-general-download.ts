/**
 * The words of `nemia download`: the bytes of one object that is a file, written out where it is typed. Today a product, a file a step of a
 * run left; another kind with bytes is named the same way. Pure.
 */
import { CLI, type CommandWords } from './command.ts';

/** The command line `nemia download`'s refusals end on. */
const FORM = `${CLI} download <product> [--out <path>]`;

/** `nemia download`: the bytes of a product written to a file. */
export const DOWNLOAD_WORDS = {
  name: 'download',
  served: [
    { endpoint: 'products.getAll', tool: false },
    { endpoint: 'products.content', tool: false },
  ],
  port: {
    off: 'a session reads the file as the resource nemia:///api/namespaces/<factory>/products/<name>/content, which its Product names',
  },
  usage: '<product> [--out <path>]',
  help: [
    'write out a file a step of a run left, by the name nemia get products',
    'gives it: to --out, or to a file of its own name where the command is typed;',
    'a file that is there already is never written over',
  ],
  spec: {
    positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
    flags: [
      {
        flag: '--out',
        kind: 'text',
        key: 'out',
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
    why: 'the client reads the product (its `getAll`) and its bytes (its `content`), and writes them where it is typed: no route of its own',
  },
} as const satisfies CommandWords;
