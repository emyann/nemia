/**
 * The words of `nemia apply`: the file, the namespace, `--no-trust` and `--dry-run`. The client reads a line by them, and so does
 * admission, which tells a dry run (a read) from a write (asked of the person). Pure.
 */
import { type Flag, type Spec } from './command.ts';
import { DRY_RUN, NO_TRUST } from './commands-flags.ts';

/** What `-f` takes, as its refusal of none says it. */
const FILE_TAKES = '-f takes the file to read, or - for stdin: nemia apply -f <file|-> [-n <namespace>] [--no-trust] [--dry-run].';

/** The refusal of `-f` given twice. */
const FILE_TWICE = 'nemia apply takes -f once: one file, or - for stdin.';

/** `-f` and `--filename`, the file to read. */
const FILE_FLAGS = ['-f', '--filename'].map(
  (flag) => ({ flag, kind: 'name', key: 'file', takes: FILE_TAKES, twice: FILE_TWICE }) satisfies Flag,
);

/** `-n` and `--namespace`, the namespace of an object whose file names none. */
const NAMESPACE_FLAGS = ['-n', '--namespace'].map(
  (flag) =>
    ({
      flag,
      kind: 'name',
      key: 'namespace',
      takes: `${flag} takes the namespace, a factory: nemia apply -f <file|-> -n <namespace>.`,
      twice: 'nemia apply takes -n once: one namespace.',
    }) satisfies Flag,
);

/**
 * `nemia apply`'s spec: `-f <file|->`, `-n <namespace>`, `--no-trust` and `--dry-run`, which sends each write as a dry run. It takes no
 * positional.
 */
export const APPLY_SPEC: Spec = {
  positionals: [],
  flags: [...FILE_FLAGS, ...NAMESPACE_FLAGS, NO_TRUST, DRY_RUN],
  unknown: (arg) => `nemia apply does not take ${arg}: see \`nemia apply --help\`.`,
};
