/**
 * `nemia get <resource>[/<name>] [<name>] [-n <namespace> | -A] [-l <selector>]... [--field-selector <term>] [-o json|yaml|name|wide]
 * [--show-labels] [-L <key>]... [-w [--output-watch-events]]`, as `kubectl get` reads it: the
 * word resolved among the resources discovery lists (`resourceFor`), then the kind called through its table (`KIND_CALLS`). A list is in
 * the namespace `-n` names, else across all where the api lists the kind across all (the Run, the Card, the Event: `-A` adds the
 * NAMESPACE column), else in `default`; a kind no namespace holds is listed whole. One object by its name is read in the namespace `-n`
 * names, else across all by its store-wide name where the api reads it so (the Run, the Card, the Event), else in `default`. With `-A`,
 * a skill, an agent, an MCP server or a workflow is read in the store's library (`KIND_CALLS`' `library`), which has no NAMESPACE column.
 *
 * A list prints the table the api prints of its kind (`objects`' `Table`, asked by `AS_TABLE`), by `tableLines`: the client keeps
 * a printer of its own for two kinds alone, the runs' (`get-runs.ts`: the pause, the branches, the schedules and the daemon around the
 * table, one run a step a line) and the cards' (`get-cards.ts`: the cards in play, a page, what to type next). One object prints
 * NAMESPACE (with `-A`), NAME, STATE (`status.phase`, else `status.state`) and AGE. `-o json` and `-o yaml` print the object or the page
 * as the api answered it — a page's items without their files' content, which a list never carries, so `nemia apply -f` refuses a page's
 * objects and reads back one object's — and `-o name` prints `<plural>/<name>`, asking the api for the object's metadata alone
 * (`AS_METADATA`), which a server's state is no part of. An empty list says so on stderr and exits 0.
 */
import { type APIResource, DEFAULT_NAMESPACE, INBOX_SORTS, READ_BOUND_MS, type Table, type TableAsked, tableLines } from 'objects';
import { stringify } from 'yaml';
import { isObject } from 'effect/Predicate';
import { asked, discovered, resourceFor } from '../objects.ts';
import { Refused, refusedAs } from '../refused.ts';
import { AS_METADATA, AS_TABLE, tableOf as askedTable } from '../reads/table.ts';
import { cardsPrinted } from './get-cards.ts';
import { watched } from './get-watch.ts';
import { oneRun, runsPrinted } from './get-runs.ts';
import { type Call, KIND_CALLS, type Served } from './kinds.ts';

/** How `get` prints what it read. */
type Output = 'table' | 'json' | 'yaml' | 'name';

/** What `get` was asked. */
type GetAsked = {
  word: string;
  name: string | undefined;
  namespace: string | undefined;
  all: boolean;
  selector: string[];
  fieldSelector: string | undefined;
  output: Output;
  wide: boolean;
  showLabels: boolean;
  columns: string[];
  watch: boolean;
  events: boolean;
  argv: readonly string[];
  cardsOnly: Record<'all' | 'search' | 'phase' | 'sort' | 'limit' | 'continue', string | undefined>;
};

const GET_HELP = `nemia get <resource>[/<name>] [<name>] [-n <namespace> | -A] [-l <selector>]... [--field-selector <term>] [-o json|yaml|name|wide] [--show-labels] [-L <key>]... [-w [--output-watch-events]]

Read the objects of a resource the api serves, or one by its name. The resources are those \`nemia explain\` names.

  -n, --namespace <namespace>  the namespace (a factory) to read in; default where none is typed
  -A, --all-namespaces         list across every namespace, where the api lists the kind across all; for skills, agents,
                               mcpservers and workflows, the store's library, in no namespace
  -w, --watch                  after the list, follow the api's watch of it and print each change as it comes, until the stream
                               ends (exit 3, a code of its own, where kubectl exits 0) or a signal stops it (128 and its number)
      --output-watch-events    with -w and -o json or yaml, print each change as {type, object}, which tells a removal from a change
  -l, --selector <selector>    a label selector (team=core), given again for another, of which one must take an object
      --field-selector <term>  runs only: the runs in one state or outcome (status.state!=finished)
  -o, --output <format>        json, yaml (each read back by nemia apply -f), name or wide (every column); a table where none is typed. A one-object -o name asks for its metadata alone
      --show-labels            a table with the labels of each object
  -L, --label-columns <key>    a table with a column of that label, given again for another

  nemia get runs [<run>] prints the pause, the runs with the steps and what waits on you, the schedules and the daemon's line;
  nemia get runs <run> prints the run a step a line.
  nemia get cards prints the cards in play, a page, and how to start, queue or drop one. Cards only:
      --all                    every card, those whose run ended too
      --search <words>         the cards whose idea holds the words
      --phase <phase>          the cards in one phase
      --sort <order>           newest, oldest or name
      --limit <n>              the page's size
      --continue <token>       the next page, as the last page's last line names it
`;

const OUTPUTS: readonly Output[] = ['json', 'yaml', 'name'];

/** The options of cards alone, which take a value, by their flag. */
const CARD_FLAGS = ['--search', '--phase', '--sort', '--limit', '--continue'] as const;

/** The word after an option, refused where none follows. */
const valueOf = (args: readonly string[], at: number, option: string) => {
  const value = args[at + 1];
  if (value === undefined || value.startsWith('-'))
    throw new Refused(`nemia get: ${option} takes a value after it; see \`nemia get --help\``);
  return value;
};

/** The output `-o` names, refused where it names none `get` prints; `wide` is a table with every column. */
const outputOf = (format: string, out: GetAsked) => {
  if (format === 'wide') {
    out.wide = true;
    return 'table';
  }
  const output = OUTPUTS.find((o) => o === format);
  if (output === undefined) throw new Refused(`nemia get: -o takes json, yaml, name or wide; see \`nemia get --help\``);
  return output;
};

/** The option `arg` and its `value` read into `out`, refused where `arg` is none of get's. */
function valueOption(arg: string, value: string, out: GetAsked) {
  if (arg === '-n' || arg === '--namespace') out.namespace = value;
  else if (arg === '-l' || arg === '--selector') out.selector.push(value);
  else if (arg === '--field-selector') out.fieldSelector = value;
  else if (arg === '-o' || arg === '--output') out.output = outputOf(value, out);
  else if (arg === '-L' || arg === '--label-columns') out.columns.push(value);
  else if (arg === '--sort' && !(value in INBOX_SORTS))
    throw new Refused(`nemia get cards: --sort takes ${Object.keys(INBOX_SORTS).join(', ')}, not ${value}`);
  else if (CARD_FLAGS.some((flag) => flag === arg)) out.cardsOnly[arg.slice(2) as keyof GetAsked['cardsOnly']] = value;
  else throw new Refused(`nemia get: ${arg} is no option of get; see \`nemia get --help\``);
}

/** The options of `args` read into `out`, and the words that are no option's. */
function optionsOf(args: readonly string[], out: GetAsked) {
  const words: string[] = [];
  for (let at = 0; at < args.length; at++) {
    const arg = args[at] ?? '';
    if (arg === '-A' || arg === '--all-namespaces') out.all = true;
    else if (arg === '--all') out.cardsOnly.all = 'true';
    else if (arg === '--show-labels') out.showLabels = true;
    else if (arg === '-w' || arg === '--watch') out.watch = true;
    else if (arg === '--output-watch-events') out.events = true;
    else if (!arg.startsWith('-')) words.push(arg);
    else valueOption(arg, valueOf(args, at++, arg), out);
  }
  return words;
}

/** What `args` ask of `get`. */
function parsed(args: readonly string[]) {
  const out: GetAsked = {
    word: '',
    name: undefined,
    namespace: undefined,
    all: false,
    selector: [],
    fieldSelector: undefined,
    output: 'table',
    wide: false,
    showLabels: false,
    columns: [],
    watch: false,
    events: false,
    argv: args,
    cardsOnly: { all: undefined, search: undefined, phase: undefined, sort: undefined, limit: undefined, continue: undefined },
  };
  const [first, second, ...more] = optionsOf(args, out);
  if (first === undefined) throw new Refused('nemia get: name a resource, `nemia get <resource>`; the resources are in `nemia explain`');
  const [word = '', slashed, ...deeper] = first.split('/');
  if (more.length || deeper.length || (slashed !== undefined && second !== undefined))
    throw new Refused('nemia get: one resource and one name at most, `nemia get <resource> <name>`');
  if (out.all && out.namespace !== undefined)
    throw new Refused('nemia get: -A reads every namespace and -n one: type one of them, `nemia get <resource> -A`');
  if (out.events && !out.watch)
    throw new Refused(
      'nemia get: --output-watch-events prints the changes of a watch: type `nemia get <resource> -w --output-watch-events`',
    );
  if (out.watch && (slashed ?? second) !== undefined)
    throw new Refused('nemia get: -w follows a list, not one object: type `nemia get <resource> -w`, and -l to narrow it');
  return { ...out, word, name: slashed ?? second };
}

/**
 * How long ago `at` was, as `kubectl get`'s AGE says it: `<n>s`, `<n>m`, `<n>h` or `<n>d`.
 * @param at The moment, an ISO date; one that does not parse is `<unknown>`.
 * @param now The moment the age is counted to, in ms since the epoch: now where it is left out.
 */
const ageOf = (at: string, now: number = Date.now()) => {
  const ms = now - Date.parse(at);
  if (!Number.isFinite(ms)) return '<unknown>';
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 120) return `${s}s`;
  if (s < 120 * 60) return `${Math.floor(s / 60)}m`;
  if (s < 48 * 3600) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

/** An object's state as its status says it: its `phase`, else its `state`. */
const stateOf = (object: Served) => {
  const status = object.status;
  if (typeof status !== 'object' || status === null) return '<none>';
  const said = 'phase' in status ? status.phase : 'state' in status ? status.state : undefined;
  return typeof said === 'string' ? said : '<none>';
};

/**
 * The table of `objects`: NAMESPACE with `all`, NAME, STATE and AGE, each column as wide as its widest cell.
 * @param objects The objects listed, one row each.
 * @param all Whether the list is across every namespace, which puts NAMESPACE first.
 * @param now The moment each AGE is counted to, in ms since the epoch: now where it is left out.
 */
function tableOf(objects: readonly Served[], all: boolean, now: number = Date.now()) {
  const rows = [
    [...(all ? ['NAMESPACE'] : []), 'NAME', 'STATE', 'AGE'],
    ...objects.map((o) => [
      ...(all ? [o.metadata.namespace ?? ''] : []),
      o.metadata.name,
      stateOf(o),
      ageOf(o.metadata.creationTimestamp, now),
    ]),
  ];
  const widths = rows[0]?.map((_, col) => Math.max(...rows.map((row) => (row[col] ?? '').length))) ?? [];
  return rows.map((row) =>
    row
      .map((cell, col) => (col === row.length - 1 ? cell : cell.padEnd((widths[col] ?? 0) + 3)))
      .join('')
      .trimEnd(),
  );
}

/** What `get` prints of `answer`, a page or one object, in `output`. */
const printed = (answer: unknown, output: 'json' | 'yaml') =>
  output === 'json' ? `${JSON.stringify(answer, null, 2)}\n` : stringify(answer);

/** The `Accept` a one-object read sends: its metadata alone where only the name is printed, nothing otherwise. */
const readAccept = (output: Output) => (output === 'name' ? AS_METADATA : undefined);

/** One object of `resource` by its name, printed as `typed` asks. */
async function getOne(resource: APIResource, typed: GetAsked, name: string) {
  const calls = KIND_CALLS[resource.kind];
  const call =
    typed.all && calls.get.library !== undefined
      ? calls.get.library(name)
      : !resource.namespaced || (typed.namespace === undefined && calls.get.all !== undefined)
        ? calls.get.all?.(name)
        : calls.get.in?.(typed.namespace ?? DEFAULT_NAMESPACE, name);
  if (call === undefined)
    throw new Refused(`nemia get: ${resource.name} are read in a namespace: \`nemia get ${resource.name} ${name} -n <namespace>\``);
  if (resource.kind === 'Run' && typed.output === 'table') {
    if (typed.selector.length)
      throw new Refused(
        `nemia get runs ${name} reads that one run whole, and takes no -l: type \`nemia get runs ${name}\`, or \`nemia get runs -l ${typed.selector.join(' -l ')}\` for the runs it takes`,
      );
    return oneRun(name, askedOf(typed));
  }
  const object = await asked('get', call, process.env, READ_BOUND_MS, readAccept(typed.output));
  if (typed.output === 'json' || typed.output === 'yaml') process.stdout.write(printed(object, typed.output));
  else if (typed.output === 'name') process.stdout.write(`${resource.name}/${object.metadata.name}\n`);
  else for (const line of tableOf([object], false)) process.stdout.write(`${line}\n`);
  return 0;
}

/** Why a list is empty, as stderr says it: the resource, where it was listed (a namespace, any or the library), and the selectors. */
const noneFound = (resource: APIResource, typed: GetAsked, wholeStore: boolean, inLibrary: boolean) => {
  const where = !resource.namespaced
    ? ''
    : inLibrary
      ? " in the store's library"
      : wholeStore
        ? ' in any namespace'
        : ` in namespace ${typed.namespace ?? DEFAULT_NAMESPACE}`;
  const matching = typed.selector.length ? ` matching -l ${typed.selector.join(' -l ')}` : '';
  return `No ${resource.name} found${where}${matching}.`;
};

/** The columns `typed` asks of a table. */
const askedOf = (typed: GetAsked) => ({ wide: typed.wide, showLabels: typed.showLabels, columns: typed.columns }) satisfies TableAsked;

/**
 * Refuses what a kind does not take: `--field-selector` off runs, the flags of cards off cards, and them with an output that is
 * no table.
 */
const refuseFlags = (resource: APIResource, typed: GetAsked) => {
  refuseFieldSelector(resource, typed);
  const flag = Object.entries(typed.cardsOnly).find(([, value]) => value !== undefined)?.[0];
  if (flag === undefined) return;
  if (typed.watch)
    throw new Refused(
      `nemia get: --${flag} pages the cards and a watch has no pages: type \`nemia get cards -w\` alone, and -l to narrow it`,
    );
  if (resource.kind !== 'Card') throw new Refused(`nemia get: --${flag} is read of cards only: \`nemia get cards --${flag}\``);
  if (typed.output !== 'table') throw new Refused(`nemia get: --${flag} narrows the cards' table: leave \`-o ${typed.output}\` out`);
};

/** Refuses a `--field-selector` on a resource that is not runs, naming the one that takes it. */
const refuseFieldSelector = (resource: APIResource, typed: GetAsked) => {
  if (typed.fieldSelector !== undefined && resource.kind !== 'Run')
    throw new Refused(`nemia get: --field-selector is read of runs only: \`nemia get runs --field-selector status.state!=finished\``);
};

/** The cards, printed as `nemia get cards` prints them (`cardsPrinted`), in the namespace `-n` names or across all. */
const cardsList = (typed: GetAsked, wholeStore: boolean) => {
  const { all, ...flags } = typed.cardsOnly;
  return cardsPrinted(
    {
      ...flags,
      all: all !== undefined,
      namespace: wholeStore ? undefined : (typed.namespace ?? DEFAULT_NAMESPACE),
      allNamespaces: typed.all,
      selector: typed.selector,
      how: askedOf(typed),
    },
    (table) => (typed.all ? withNamespace(table) : table),
  );
};

/** What `call` answered of the list of `resource`, printed as `typed` asks: a table (the runs' with its standing), objects or names. */
async function listPrinted(
  resource: APIResource,
  typed: GetAsked,
  call: Call<Table | { readonly items: readonly Served[] }>,
  wholeStore: boolean,
  inLibrary: boolean,
) {
  if (typed.output === 'table') {
    const answered = askedTable('get', await asked('get', call, process.env, READ_BOUND_MS, AS_TABLE));
    const table = typed.all && resource.namespaced && !inLibrary ? withNamespace(answered) : answered;
    if (resource.kind === 'Run') return runsPrinted(table, askedOf(typed), typed.selector);
    const lines = tableLines(table, askedOf(typed));
    if (lines.length === 0) process.stderr.write(`${noneFound(resource, typed, wholeStore, inLibrary)}\n`);
    for (const line of lines) process.stdout.write(`${line}\n`);
    return 0;
  }
  const page = pageAnswered(await asked('get', call));
  if (typed.output === 'json' || typed.output === 'yaml') process.stdout.write(printed(page, typed.output));
  else if (page.items.length === 0) process.stderr.write(`${noneFound(resource, typed, wholeStore, inLibrary)}\n`);
  else for (const o of page.items) process.stdout.write(`${resource.name}/${o.metadata.name}\n`);
  return 0;
}

/** The list's Table as a watch prints it: asked as `get` asks it, with NAMESPACE where the list is across all. */
const tableAsked =
  (call: Call<Table | { readonly items: readonly Served[] }>, resource: APIResource, typed: GetAsked, inLibrary: boolean) => async () => {
    const answered = askedTable('get', await asked('get', call, process.env, READ_BOUND_MS, AS_TABLE));
    return typed.all && resource.namespaced && !inLibrary ? withNamespace(answered) : answered;
  };

/** `word` as a shell reads it back whole: in single quotes where it holds a character the shell reads. */
const quoted = (word: string) => (/^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`);

/** The list of `resource` followed (`nemia get -w`), by the same scope `list` is read in. */
function watchList(resource: APIResource, typed: GetAsked, wholeStore: boolean, inLibrary: boolean) {
  const calls = KIND_CALLS[resource.kind];
  const namespace = typed.namespace ?? DEFAULT_NAMESPACE;
  const [url, call] = inLibrary
    ? [calls.watch.library?.(typed.selector), calls.list.library?.(typed.selector)]
    : !resource.namespaced || wholeStore
      ? [calls.watch.all?.(typed.selector, typed.fieldSelector), calls.list.all?.(typed.selector, typed.fieldSelector)]
      : [calls.watch.in?.(namespace, typed.selector, typed.fieldSelector), calls.list.in?.(namespace, typed.selector, typed.fieldSelector)];
  if (url === undefined || call === undefined)
    throw new Refused(
      `nemia get: the api lists ${resource.name} in one namespace at a time: \`nemia get ${resource.name} -w -n <namespace>\``,
    );
  return watched({
    plural: resource.name,
    output: typed.output,
    events: typed.events,
    how: askedOf(typed),
    url,
    table: tableAsked(call, resource, typed, inLibrary),
    again: `nemia get ${typed.argv.map(quoted).join(' ')}`,
  });
}

/** The objects of `resource`, in a namespace or across all, printed as `typed` asks. */
async function getList(resource: APIResource, typed: GetAsked) {
  refuseFlags(resource, typed);
  const calls = KIND_CALLS[resource.kind];
  const inLibrary = typed.all && calls.list.library !== undefined;
  const wholeStore = typed.all || (typed.namespace === undefined && calls.list.all !== undefined);
  if (typed.watch) return watchList(resource, typed, wholeStore, inLibrary);
  if (resource.kind === 'Card' && typed.output === 'table') return cardsList(typed, wholeStore);
  const call = inLibrary
    ? calls.list.library?.(typed.selector)
    : !resource.namespaced || wholeStore
      ? calls.list.all?.(typed.selector, typed.fieldSelector)
      : calls.list.in?.(typed.namespace ?? DEFAULT_NAMESPACE, typed.selector, typed.fieldSelector);
  if (call === undefined)
    throw new Refused(
      `nemia get: the api lists ${resource.name} in one namespace at a time: \`nemia get ${resource.name} -n <namespace>\``,
    );
  return listPrinted(resource, typed, call, wholeStore, inLibrary);
}

/** The namespace a table's row's object says it is in (`metadata.namespace`), `''` where it says none. */
const namespaceOf = (object: unknown) => {
  const metadata = isObject(object) ? object.metadata : undefined;
  return isObject(metadata) && typeof metadata.namespace === 'string' ? metadata.namespace : '';
};

/** `table` with a NAMESPACE column first, each row's read off its object, as `kubectl get -A` prints one. */
const withNamespace = (table: Table) =>
  ({
    ...table,
    columnDefinitions: [
      { name: 'Namespace', type: 'string', format: '', description: 'The namespace the object is in.', priority: 0 },
      ...table.columnDefinitions,
    ],
    rows: table.rows.map((row) => ({ ...row, cells: [namespaceOf(row.object), ...row.cells] })),
  }) satisfies Table;

/** A list's answer as its page, refused where the api answered a `Table` to a list asked for its objects. */
const pageAnswered = <P extends { readonly items: readonly Served[] }>(answer: P | Table) => {
  if ('items' in answer) return answer;
  throw new Refused('nemia get: the api answered a Table to a list asked for its objects: restart it, `nemia service restart`');
};

/**
 * `nemia get <resource> [<name>]`, on the words after `get`: the object, or the list, printed as asked; answers the exit code,
 * or throws its refusal; with `-o json` or `-o yaml` the refusal of the api is its Status, whole, in place of its words.
 * @param args The words typed after `get`: the resource, a name, and the options `--help` lists.
 */
export async function get(args: readonly string[]) {
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(GET_HELP);
    return 0;
  }
  const typed = parsed(args);
  const resource = resourceFor('get', await discovered('get'), typed.word);
  return (typed.name === undefined ? getList(resource, typed) : getOne(resource, typed, typed.name)).catch((failed: unknown) => {
    throw failed instanceof Refused ? refusedAs(failed, typed.output) : failed;
  });
}
