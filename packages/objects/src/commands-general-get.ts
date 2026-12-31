/**
 * The words of `nemia get`: the objects of a resource the api serves, or one by its name, as `kubectl get` reads them; its spec and its
 * `manual`, with what each word is on the MCP port. Pure.
 */
import type { CommandWords, Flag, Spec } from './command.ts';
import { PRINTS } from './commands-flags.ts';
import { dashedRefusal, generalUnknown, manyFlag, namespaceFlags, onceFlag, RESOURCE_WORD } from './commands-general-flags.ts';

/** `nemia get --help`. */
const GET_MANUAL = `nemia get <resource>[/<name>] [<name>] [-n <namespace> | -A] [-l <selector>]... [--field-selector <term>] [-o json|yaml|name|wide] [--show-labels] [-L <key>]... [--keys <names>] [--include <part>] [-w [--output-watch-events]]

Read the objects of a resource the api serves, or one by its name. The resources are those \`nemia explain\` names.

  -n, --namespace <namespace>  the namespace (a factory) to read in; default where none is typed
  -A, --all-namespaces         list across every namespace, where the api lists the kind across all; for skills, agents,
                               mcpservers and workflows, the store's library, in no namespace
  -w, --watch                  after the list, follow the api's watch of it and print each change as it comes, until the stream
                               ends (exit 3, a code of its own, where kubectl exits 0) or a signal stops it (128 and its number)
      --output-watch-events    with -w and -o json or yaml, print each change as {type, object}, which tells a removal from a change
  -l, --selector <selector>    a label selector (team=core), given again for another, of which one must take an object
      --field-selector <term>  runs: those in one state or outcome (status.state!=finished); products: those of one run, step
                               or state, of a run deleted since (status.owner=removed) or of a deleted factory
                               (spec.factory=<factory>), the terms joined by commas (spec.run=<run>,status.state=kept)
  -o, --output <format>        json, yaml (each read back by nemia apply -f), name or wide (every column); a table where none is typed. A one-object -o name asks for its metadata alone
      --show-labels            a table with the labels of each object
  -L, --label-columns <key>    a table with a column of that label, given again for another

  nemia get runs [<run>] prints the pause, the runs with the steps and what waits on you, the schedules and the daemon's line;
  nemia get runs <run> prints the run a step a line. One run by its name only:
      --keys <names>           those keys of the run alone, comma-separated, a list read through to each item, as YAML or
                               with -o json: status.phase,status.steps.check
  nemia get factories <name> prints the factory a line. One factory by its name only:
      --include settings       the factory with each setting it declares and what reads it, as YAML or with -o json
      --include storage        what its runs hold on the disk, and the largest of them, as YAML or with -o json
  nemia get products prints the files the steps of runs left, a page, newest first, and what they all come to. It has no
  watch: ask it again. nemia download <product> writes one out, nemia delete products/<product> removes one.
  nemia get cards prints the cards in play, a page, and how to start, queue or drop one. Cards, and the last two products too:
      --all                    every card, those whose run ended too
      --search <words>         the cards whose idea holds the words
      --phase <phase>          the cards in one phase
      --sort <order>           newest, oldest or name
      --limit <n>              the page's size
      --continue <token>       the next page, as the last page's last line names it`;

/** What a flag of the list's watch is on the port. */
const WATCHES = { off: 'it follows a stream until it is stopped; `wait` answers once what it waited on' } as const;

/** A switch of `get`, by the key it sets. */
const switchOf = (flag: string, key: string) => ({ flag, kind: 'switch', key }) satisfies Flag;

/** A value flag of `get`, taken once. */
const once = (flag: string, key: string) => onceFlag('get', flag, key);

/** `nemia get`'s spec: the resource and a name, then where it reads, what it takes and how it prints. */
const GET_SPEC: Spec = {
  positionals: [RESOURCE_WORD, { key: 'name', takes: 'optional', kind: 'name' }],
  flags: [
    ...namespaceFlags('get'),
    switchOf('-A', 'allNamespaces'),
    switchOf('--all-namespaces', 'allNamespaces'),
    manyFlag('get', '-l', 'labelSelector'),
    manyFlag('get', '--selector', 'labelSelector'),
    once('--field-selector', 'fieldSelector'),
    once('--keys', 'keys'),
    once('--include', 'include'),
    { ...once('-o', 'output'), port: PRINTS },
    { ...once('--output', 'output'), port: PRINTS },
    { ...switchOf('--show-labels', 'showLabels'), port: PRINTS },
    { ...manyFlag('get', '-L', 'labelColumns'), port: PRINTS },
    { ...manyFlag('get', '--label-columns', 'labelColumns'), port: PRINTS },
    { ...switchOf('-w', 'watch'), port: WATCHES },
    { ...switchOf('--watch', 'watch'), port: WATCHES },
    { ...switchOf('--output-watch-events', 'outputWatchEvents'), port: WATCHES },
    { ...switchOf('--all', 'all'), port: { off: 'the port lists every card, ended or not, unless fieldSelector narrows it' } },
    once('--search', 'search'),
    { ...once('--phase', 'phase'), port: { keys: ['fieldSelector'] } },
    { ...once('--sort', 'sort'), port: { keys: ['orderBy'] } },
    once('--limit', 'limit'),
    once('--continue', 'continue'),
  ],
  ...generalUnknown('get'),
};

/** `nemia get`: the objects of a resource, or one by its name. */
export const GET_WORDS = {
  name: 'get',
  usage:
    '<resource>[/<name>] [<name>] [-n <namespace> | -A] [-l <selector>]... [-o json|yaml|name|wide] [--show-labels] [-L <key>]... [--keys <names>] [--include <part>]',
  help: [
    'the objects of a resource the api serves, or one by its name; runs prints',
    "the runs' steps, what waits on you and the daemon, cards the cards in play (nemia get --help)",
  ],
  manual: GET_MANUAL,
  spec: GET_SPEC,
  check: (args) => dashedRefusal(GET_SPEC, args),
  writes: false,
  class: 'read',
  general: 'get',
} as const satisfies CommandWords;
