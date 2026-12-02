/**
 * What `nemia get cards` prints: one page of the cards, as the server prints them — the cards list (`GET /api/cards`, `labelSelector`
 * given again for another label query) asked for its `Table` (`TABLE_ACCEPT`), printed by `tableLines`. The cards in play are those the
 * api is asked for (`fieldSelector` `status.inPlay=true`); `--all` keeps every card; `--search`, `--phase` and `--sort` are the list's
 * `search`, `status.phase` and `orderBy`. A page is the list's own, a `--limit` of it, and the last line names the `--continue` token of
 * the next. Then how to start, queue or drop one, or why none is listed.
 */
import { Effect } from 'effect';
import { INBOX_SORTS, READ_BOUND_MS, type Table, type TableAsked, tableLines } from 'objects';
import { asked } from '../objects.ts';
import { AS_TABLE, tableOf } from '../reads/table.ts';

/** What `nemia get cards` was asked beyond the columns. */
export type CardsAsked = {
  all: boolean;
  search: string | undefined;
  phase: string | undefined;
  sort: string | undefined;
  limit: string | undefined;
  continue: string | undefined;
  namespace: string | undefined;
  allNamespaces: boolean;
  selector: readonly string[];
  how: TableAsked;
};

/** The fieldSelector terms a read asks: the cards in play unless `all`, and those in `phase`. */
const selectorOf = (all: boolean, phase: string | undefined) =>
  [...(all ? [] : ['status.inPlay=true']), ...(phase === undefined ? [] : [`status.phase=${phase}`])].join(',');

/**
 * The words that asked this page, each followed by a space: the namespace asked in, `--all`, the words, phase, sort, limit and selectors.
 * @param typed What `nemia get cards` was asked.
 */
const wordsOf = (typed: CardsAsked) =>
  [
    ...(typed.allNamespaces ? ['-A'] : typed.namespace === undefined ? [] : ['-n', typed.namespace]),
    ...(typed.all ? ['--all'] : []),
    ...(typed.search === undefined ? [] : ['--search', JSON.stringify(typed.search)]),
    ...(typed.phase === undefined ? [] : ['--phase', typed.phase]),
    ...(typed.sort === undefined ? [] : ['--sort', typed.sort]),
    ...(typed.limit === undefined ? [] : ['--limit', typed.limit]),
    ...typed.selector.flatMap((one) => ['-l', one]),
  ]
    .map((word) => `${word} `)
    .join('');

/**
 * What `nemia get cards` prints after its table: with a card listed, how to start, queue or drop one, by its name, which a start takes on
 * this machine and on another's alike, and where the next page is; with none, how many were left out for their run having ended
 * (`ended`), else that none matches where a selector or words were given, else that the inbox is empty.
 * @param listed How many cards the table shows.
 * @param selector The label selectors typed with `-l`, none where none was.
 * @param ended How many cards were left out for their run having ended.
 * @param narrowed Whether words or a phase were typed.
 * @param next The token of the next page, none on the last.
 * @param typed The words that asked this page, each followed by a space, which the next page is asked with again: a token fits only the
 *   selector and order it came from.
 */
const inboxSaid = (
  listed: number,
  selector: readonly string[],
  ended: number,
  narrowed: boolean,
  next: string | undefined,
  typed: string,
) =>
  listed
    ? `\nstart one: nemia start <name> [--workflows <w>] [--factory <f>] — queue one: nemia inbox queue <name> — drop one: nemia delete cards/<name>${next === undefined ? '' : `\nmore: nemia get cards ${typed}--continue ${next}`}`
    : ended
      ? `no card in play${selector.length ? ` matches -l ${selector.join(' -l ')}` : ''}, and ${ended} whose run ended — list them with nemia get cards --all`
      : selector.length || narrowed
        ? `no card of the inbox matches ${selector.length ? `-l ${selector.join(' -l ')}` : 'what you asked'} — see them all with nemia get cards --show-labels`
        : `the inbox is empty — park an idea with nemia inbox add "<idea>"`;

/**
 * How many cards a read that listed none would have listed with `--all`: the list asked for a page of one, its counts of the phases that
 * mean a run ended read (`metadata.counts`).
 * @param selector The label selectors typed with `-l`.
 * @param search The words typed with `--search`, if any.
 * @param namespace The namespace the list was asked in, none for the whole store.
 */
const endedCount = (selector: readonly string[], search: string | undefined, namespace: string | undefined) => {
  const query = { limit: '1', ...(selector.length ? { labelSelector: selector } : {}), ...(search === undefined ? {} : { search }) };
  return asked(
    'get',
    (client) =>
      Effect.map(
        namespace === undefined ? client.cards.listAll({ query }) : client.cards.list({ params: { namespace }, query }),
        ({ metadata }) => ('counts' in metadata ? metadata.counts.done + metadata.counts.failed + metadata.counts.cancelled : 0),
      ),
    process.env,
  );
};

/**
 * Prints the page of cards `typed` asks for, as the server prints their table, and how to start, queue or drop one; answers 0.
 * @param typed What `nemia get cards` was asked: the card-only flags, the namespace, the selectors and the columns.
 * @param shaped How a table is given its NAMESPACE column where `-A` is typed; the table itself where it is not.
 */
export async function cardsPrinted(typed: CardsAsked, shaped: (table: Table) => Table) {
  const { all, selector, search, phase, sort } = typed;
  const fieldSelector = selectorOf(all, phase);
  const { namespace } = typed;
  const words = wordsOf(typed);
  const query = {
    ...(selector.length ? { labelSelector: selector } : {}),
    ...(fieldSelector === '' ? {} : { fieldSelector }),
    ...(search === undefined ? {} : { search }),
    ...(sort === undefined ? {} : { orderBy: INBOX_SORTS[sort as keyof typeof INBOX_SORTS] }),
    ...(typed.limit === undefined ? {} : { limit: typed.limit }),
    ...(typed.continue === undefined ? {} : { continue: typed.continue }),
  };
  const listed = await asked(
    'get',
    (client) => (namespace === undefined ? client.cards.listAll({ query }) : client.cards.list({ params: { namespace }, query })),
    process.env,
    READ_BOUND_MS,
    AS_TABLE,
  );
  const table = tableOf('get', listed);
  const left = !all && table.rows.length === 0 && table.metadata.continue === undefined ? await endedCount(selector, search, namespace) : 0;
  const lines = tableLines(shaped(table), typed.how);
  const narrowed = search !== undefined || phase !== undefined;
  for (const line of [...lines, inboxSaid(table.rows.length, selector, left, narrowed, table.metadata.continue, words)])
    process.stdout.write(`${line}\n`);
  return 0;
}
