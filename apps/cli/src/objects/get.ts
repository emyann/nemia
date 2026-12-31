/**
 * `nemia get <resource>[/<name>] [<name>] [-n <namespace> | -A] [-l <selector>]... [--field-selector <term>] [-o json|yaml|name|wide]
 * [--show-labels] [-L <key>]... [--keys <names>] [--include <part>] [-w [--output-watch-events]]`, as `kubectl get` reads it: the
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
 * (`AS_METADATA`), which a server's state is no part of. `--keys` asks one run for some of its keys alone and prints what the api
 * answers, as JSON with `-o json`, else as YAML; `--include` asks one factory with a part beside it, printed the same. An empty list says
 * so on stderr and exits 0.
 */
import {
  type APIResource,
  type Args,
  DEFAULT_NAMESPACE,
  FACTORY_INCLUDES,
  GET_WORDS,
  INBOX_SORTS,
  READ_BOUND_MS,
  type Table,
  type TableAsked,
  tableLines,
} from 'objects';
import { stringify } from 'yaml';
import { isObject } from 'effect/Predicate';
import { asked, discovered, type PageAsked, resourceFor } from '../objects.ts';
import { Refused, refusedAs } from '../refused.ts';
import { AS_METADATA, AS_TABLE, tableOf as askedTable } from '../reads/table.ts';
import { pageAfter } from '../commands/paged.ts';
import { listArg, switchArg, textArg } from '../commands/requests.ts';
import { typedOf } from './typed.ts';
import { cardsPrinted } from './get-cards.ts';
import { watched } from './get-watch.ts';
import { oneRun, runKeys, runsPrinted } from './get-runs.ts';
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
  keys: string | undefined;
  include: string | undefined;
  watch: boolean;
  events: boolean;
  argv: readonly string[];
  cardsOnly: Record<'all' | 'search' | 'phase' | 'sort' | 'limit' | 'continue', string | undefined>;
};

const OUTPUTS: readonly Output[] = ['json', 'yaml', 'name'];

/** The options of cards alone, which take a value, by the argument their flag fills. */
const CARD_KEYS = ['search', 'phase', 'sort', 'limit', 'continue'] as const;

/** The output `-o` names, refused where it names none `get` prints; `wide` is a table with every column. */
const outputOf = (format: string | undefined) => {
  if (format === undefined || format === 'wide') return 'table';
  const output = OUTPUTS.find((o) => o === format);
  if (output === undefined) throw new Refused(`nemia get: -o takes json, yaml, name or wide; see \`nemia get --help\``);
  return output;
};

/** What the options of cards alone say, each as typed, `--sort` refused where it names no order of theirs. */
function cardsOnlyOf(args: Args) {
  const sort = textArg(args, 'sort');
  if (sort !== undefined && !(sort in INBOX_SORTS))
    throw new Refused(`nemia get cards: --sort takes ${Object.keys(INBOX_SORTS).join(', ')}, not ${sort}`);
  const values = Object.fromEntries(CARD_KEYS.map((key) => [key, textArg(args, key)])) as Record<
    (typeof CARD_KEYS)[number],
    string | undefined
  >;
  return { all: switchArg(args, 'all') ? 'true' : undefined, ...values } satisfies GetAsked['cardsOnly'];
}

/** What `args`, parsed by `GET_WORDS` from the words `argv`, ask of `get`. */
function askedIn(args: Args, argv: readonly string[]) {
  const format = textArg(args, 'output');
  const out: Omit<GetAsked, 'word' | 'name'> = {
    namespace: textArg(args, 'namespace'),
    all: switchArg(args, 'allNamespaces'),
    selector: [...listArg(args, 'labelSelector')],
    fieldSelector: textArg(args, 'fieldSelector'),
    output: outputOf(format),
    wide: format === 'wide',
    showLabels: switchArg(args, 'showLabels'),
    columns: [...listArg(args, 'labelColumns')],
    keys: textArg(args, 'keys'),
    include: textArg(args, 'include'),
    watch: switchArg(args, 'watch'),
    events: switchArg(args, 'outputWatchEvents'),
    argv,
    cardsOnly: cardsOnlyOf(args),
  };
  const second = textArg(args, 'name');
  const [word = '', slashed, ...deeper] = String(args.resource).split('/');
  if (deeper.length || (slashed !== undefined && second !== undefined))
    throw new Refused('nemia get: one resource and one name at most, `nemia get <resource> <name>`');
  if (out.all && out.namespace !== undefined)
    throw new Refused('nemia get: -A reads every namespace and -n one: type one of them, `nemia get <resource> -A`');
  if (out.events && !out.watch)
    throw new Refused(
      'nemia get: --output-watch-events prints the changes of a watch: type `nemia get <resource> -w --output-watch-events`',
    );
  if (out.watch && (slashed ?? second) !== undefined)
    throw new Refused('nemia get: -w follows a list, not one object: type `nemia get <resource> -w`, and -l to narrow it');
  return { ...out, word, name: slashed ?? second } satisfies GetAsked;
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

/** Refuses `--keys` where what is read is no one run, whose read alone takes it, and beside an `-o` that prints none of them. */
const refuseKeys = (resource: APIResource, typed: GetAsked) => {
  if (typed.keys !== undefined && (resource.kind !== 'Run' || typed.name === undefined))
    throw new Refused('nemia get: --keys narrows one run by its name: `nemia get runs <run> --keys status.phase`');
  if (typed.keys !== undefined && (typed.output === 'name' || typed.wide))
    throw new Refused('nemia get: --keys prints as -o json or -o yaml: give one of them, or leave -o out for yaml');
};

/** The factory `name` with the part `include` beside it, as the api answers it; refused where what is read is no one factory. */
async function getIncluding(resource: APIResource, typed: GetAsked, name: string | undefined, include: string) {
  const part = FACTORY_INCLUDES.find((one) => one === include);
  if (resource.kind !== 'Factory' || name === undefined || part === undefined)
    throw new Refused(
      `nemia get: --include adds a part to one factory by its name: \`nemia get factories <name> --include ${FACTORY_INCLUDES.join('|')}\``,
    );
  if (typed.output === 'name' || typed.wide || typed.keys !== undefined)
    throw new Refused('nemia get: --include prints as -o json or -o yaml, and takes no --keys: give one of them, or leave -o out for yaml');
  const factory = await asked('get', (c) => c.factories.get({ params: { name }, query: { include: part } }));
  process.stdout.write(printed(factory, typed.output === 'json' ? 'json' : 'yaml'));
  return 0;
}

/** The keys `keys` of the run `name` alone, as the api answers them. */
async function getKeys(resource: APIResource, typed: GetAsked, name: string, keys: string) {
  refuseFlags(resource, typed);
  process.stdout.write(printed(await runKeys(name, keys, typed.namespace), typed.output === 'json' ? 'json' : 'yaml'));
  return 0;
}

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
  refuseKeys(resource, typed);
  const flag = Object.entries(typed.cardsOnly).find(([, value]) => value !== undefined)?.[0];
  if (flag === undefined) return;
  if (typed.watch && KIND_CALLS[resource.kind].watch.all !== undefined)
    throw new Refused(
      `nemia get: --${flag} pages the cards and a watch has no pages: type \`nemia get cards -w\` alone, and -l to narrow it`,
    );
  if (isPaged(resource) && (flag === 'limit' || flag === 'continue')) return;
  if (resource.kind !== 'Card') throw new Refused(`nemia get: --${flag} is read of cards only: \`nemia get cards --${flag}\``);
  if (typed.output !== 'table') throw new Refused(`nemia get: --${flag} narrows the cards' table: leave \`-o ${typed.output}\` out`);
};

/** Whether a list of `resource` is printed a page at a time: a store keeps too many files to read them all for one print. */
const isPaged = (resource: APIResource) => resource.kind === 'Product';

/** Refuses a `--field-selector` on a resource that takes none, naming those that do, and `-l` on one whose objects carry no label. */
const refuseFieldSelector = (resource: APIResource, typed: GetAsked) => {
  if (typed.fieldSelector !== undefined && resource.kind !== 'Run' && resource.kind !== 'Product')
    throw new Refused(
      `nemia get: --field-selector is read of runs and products only: \`nemia get runs --field-selector status.state!=finished\``,
    );
  if (typed.selector.length > 0 && resource.kind === 'Product')
    throw new Refused(
      `nemia get: ${resource.name} carry no label for -l to read: narrow them with --field-selector spec.run=<run>, spec.step=<step> or status.state=<state>`,
    );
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

/** A list's answer as its objects, and what it says of itself: the token of the next page, where it is read a page at a time. */
type PageServed = { readonly items: readonly Served[]; readonly metadata?: { readonly continue?: string | undefined } };

/** The names of `page`, a line each, and the command of the next page beside them on stderr, so one page is never taken for the whole. */
const namesPrinted = (resource: APIResource, typed: GetAsked, page: PageServed) => {
  for (const o of page.items) process.stdout.write(`${resource.name}/${o.metadata.name}\n`);
  for (const line of pageStands(typed, { metadata: { continue: page.metadata?.continue } })) process.stderr.write(`${line}\n`);
};

/** What `call` answered of the list of `resource`, printed as `typed` asks: a table (the runs' with its standing), objects or names. */
async function listPrinted(
  resource: APIResource,
  typed: GetAsked,
  call: Call<Table | PageServed>,
  wholeStore: boolean,
  inLibrary: boolean,
) {
  if (typed.output === 'table') {
    const answered = askedTable('get', await asked('get', call, process.env, READ_BOUND_MS, AS_TABLE));
    const table = shownOf(resource, typed, inLibrary)(answered);
    if (resource.kind === 'Run') return runsPrinted(table, askedOf(typed), typed.selector);
    const lines = tableLines(table, askedOf(typed));
    if (lines.length === 0) process.stderr.write(`${noneFound(resource, typed, wholeStore, inLibrary)}\n`);
    for (const line of lines) process.stdout.write(`${line}\n`);
    for (const line of pageStands(typed, table)) process.stderr.write(`${line}\n`);
    return 0;
  }
  const page = pageAnswered(await asked('get', call));
  if (typed.output === 'json' || typed.output === 'yaml') process.stdout.write(printed(page, typed.output));
  else if (page.items.length === 0) process.stderr.write(`${noneFound(resource, typed, wholeStore, inLibrary)}\n`);
  else namesPrinted(resource, typed, page);
  return 0;
}

/** `word` as a shell reads it back whole: in single quotes where it holds a character the shell reads. */
const quoted = (word: string) => (/^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`);

/** What is said beside a page: what the whole list comes to, and the command that reads the next page, where the api says each. */
const pageStands = (
  { argv }: GetAsked,
  { metadata: { summary, continue: next } }: { readonly metadata: Pick<Table['metadata'], 'summary' | 'continue'> },
) => {
  const at = argv.indexOf('--continue');
  const kept = argv.filter((word, i) => !word.startsWith('--continue=') && (at === -1 || (i !== at && i !== at + 1)));
  const command = (more: readonly string[]) => `nemia get ${[...kept, ...more].map(quoted).join(' ')}`;
  return [...(summary === undefined ? [] : [summary]), ...pageAfter(next, command)];
};

/** The page `typed` asks of a list read a page at a time. */
const pageOf = ({ cardsOnly: { limit, continue: next } }: GetAsked) => {
  if (limit !== undefined && !/^[1-9]\d*$/.test(limit)) throw new Refused(`nemia get: --limit takes a whole number from 1, not ${limit}`);
  return { ...(limit === undefined ? {} : { limit }), ...(next === undefined ? {} : { continue: next }) } satisfies Partial<PageAsked>;
};

/** The list of `resource` followed (`nemia get -w`), by the same scope `list` is read in. */
function watchList(resource: APIResource, typed: GetAsked, wholeStore: boolean, inLibrary: boolean) {
  const calls = KIND_CALLS[resource.kind];
  if (Object.keys(calls.watch).length === 0)
    throw new Refused(`nemia get: ${resource.name} cannot be followed: list them again, \`nemia get ${resource.name}\``);
  const namespace = typed.namespace ?? DEFAULT_NAMESPACE;
  const url = inLibrary
    ? calls.watch.library?.(typed.selector)
    : !resource.namespaced || wholeStore
      ? calls.watch.all?.(typed.selector, typed.fieldSelector)
      : calls.watch.in?.(namespace, typed.selector, typed.fieldSelector);
  if (url === undefined)
    throw new Refused(
      `nemia get: the api lists ${resource.name} in one namespace at a time: \`nemia get ${resource.name} -w -n <namespace>\``,
    );
  return watched({
    plural: resource.name,
    output: typed.output,
    events: typed.events,
    how: askedOf(typed),
    url,
    shown: shownOf(resource, typed, inLibrary),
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
  const page = pageOf(typed);
  const call = inLibrary
    ? calls.list.library?.(typed.selector)
    : !resource.namespaced || wholeStore
      ? calls.list.all?.(typed.selector, typed.fieldSelector, page)
      : calls.list.in?.(typed.namespace ?? DEFAULT_NAMESPACE, typed.selector, typed.fieldSelector, page);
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

/** How a table of `resource` is shown: with NAMESPACE where the list is across all, as it is for a kind of no namespace and the library. */
const shownOf = (resource: APIResource, typed: GetAsked, inLibrary: boolean) => (table: Table) =>
  typed.all && resource.namespaced && !inLibrary ? withNamespace(table) : table;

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
  const words = typedOf(GET_WORDS, args);
  if (words === undefined) return 0;
  const typed = askedIn(words, args);
  const resource = resourceFor('get', await discovered('get'), typed.word);
  const read =
    typed.include !== undefined
      ? getIncluding(resource, typed, typed.name, typed.include)
      : typed.name === undefined
        ? getList(resource, typed)
        : typed.keys === undefined
          ? getOne(resource, typed, typed.name)
          : getKeys(resource, typed, typed.name, typed.keys);
  return read.catch((failed: unknown) => {
    throw failed instanceof Refused ? refusedAs(failed, typed.output) : failed;
  });
}
