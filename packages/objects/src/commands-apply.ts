/**
 * The words of `nemia apply`: the file, the namespace, `--no-trust` and `--dry-run`, with its `manual`. The client reads a line by its
 * spec, and so does admission, which tells a dry run (a read) from a write (asked of the person). Pure.
 */
import { type CommandWords, type Flag, type Spec } from './command.ts';
import { DRY_RUN, NO_TRUST } from './commands-flags.ts';
import { ALL_NAMESPACES_OWN } from './commands-general.ts';

/** What `-f` takes, as its refusal of none says it. */
const FILE_TAKES = '-f takes the file to read, or - for stdin: nemia apply -f <file|-> [-n <namespace>] [--no-trust] [--dry-run].';

/** The refusal of `-f` given twice. */
const FILE_TWICE = 'nemia apply takes -f once: one file, or - for stdin.';

/** `-f` and `--filename`, the file to read. */
const FILE_FLAGS = ['-f', '--filename'].map(
  (flag) =>
    ({
      flag,
      kind: 'name',
      key: 'file',
      takes: FILE_TAKES,
      twice: FILE_TWICE,
      port: { off: "the call's own keys are the object" },
    }) satisfies Flag,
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
const APPLY_SPEC: Spec = {
  positionals: [],
  flags: [...FILE_FLAGS, ...NAMESPACE_FLAGS, NO_TRUST, DRY_RUN],
  unknown: (arg) => `nemia apply does not take ${arg}: see \`nemia apply --help\`.`,
};

/** `nemia apply --help`. */
const APPLY_MANUAL = `nemia apply -f <file|-> [-n <namespace>] [--no-trust] [--dry-run]

Write the objects a file holds, each as the api serves its kind: made where it is missing, written where the file changes it, left
alone where it does not. The file is YAML or JSON: one object, a stream of documents, or a List (nemia get -o yaml prints one).
Each prints <plural>/<name> created, configured or unchanged.

  -f, --filename <file|->      the file to read, - for stdin
  -n, --namespace <namespace>  the namespace (a factory) of an object whose file names none; default where neither does
  --no-trust                   leave a writable Volume it makes untrusted, as the harness asks (nemia factory trust <factory> trusts it later)
  --dry-run                    check every object as its write would, and write nothing: each prints (dry run), or the refusal its write gets`;

/** `nemia apply`: the objects a file holds written whole, each as the api serves its kind. */
export const APPLY_WORDS = {
  name: 'apply',
  usage: '-f <file|-> [-n <namespace>] [--no-trust] [--dry-run]',
  help: [
    'write the objects a file holds whole, each as the api serves its kind;',
    '--dry-run checks the file and writes nothing (nemia apply --help)',
  ],
  manual: APPLY_MANUAL,
  spec: APPLY_SPEC,
  writes: true,
  class: { bare: 'ask', readsUnder: '--dry-run' },
  asksAlways: true,
  general: 'apply',
  port: {
    own: {
      resource: "the file's object says its kind",
      name: "the file's object says its name",
      allNamespaces: ALL_NAMESPACES_OWN,
    },
  },
} as const satisfies CommandWords;
