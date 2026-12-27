/**
 * How a watch reads its list (`watch.ts`): through every page of it, in turn, each asked with a `limit` and the `continue` the one before
 * answered (`pagesOf`). A page the api refuses for its length (`AnswerTooLong`, the app's bound on every answer) is asked again from the
 * same place at half as many objects (`objects`' `pageJudged`, the rule a client reads a whole list by too), and the size that fitted is
 * kept for the pages after it: so a watch holds on a store whose longest page is past the bound, and the bound holds on every page it
 * reads. The watch's own headers go with each page, so one asked as a `Table` is answered the list's own table: each object is then read as
 * its row, the metadata beside the cells being all a watch reads of an object (`Seen`).
 */
import { Schema } from 'effect';
import { AnyObjectList, type ObjectMeta, type PageAnswered, pageJudged, pageRefusedAs, Status, Table, WatchedObject } from 'objects';
import { acceptsTable } from '../objects/table.ts';

/** A row of a list's `Table`: its cells, and the columns they are in the order of. */
export type RowSeen = { readonly columns: Table['columnDefinitions']; readonly cells: Table['rows'][number]['cells'] };

/**
 * An object as a watch reads it off its list: its metadata, which is all a watch reads of it, and the `object` it sends on as it is; where
 * the list was asked as a `Table`, the object is its metadata's alone, and `row` what it prints as.
 */
export type Seen = { readonly metadata: ObjectMeta; readonly object: unknown; readonly row?: RowSeen };

/** What a page of a list holds: its objects, and the rows of a `Table` that carry no object. */
type PageSeen = { readonly items: readonly Seen[]; readonly unnamed: readonly RowSeen[] };

/** A refusal of the api as a reader takes it. */
const statusIn = Schema.decodeUnknownOption(Status);

/** How the list answered with `answer`, whose body is left unread. */
const answeredAs = async (answer: Response) => {
  if (answer.ok) return 'answered' satisfies PageAnswered;
  if (answer.status !== 422) return 'refused' satisfies PageAnswered;
  const read = statusIn(await answer.clone().json());
  return (read._tag === 'Some' ? pageRefusedAs(read.value) : 'refused') satisfies PageAnswered;
};

/**
 * `object` as a watch reads it.
 * @param object An object of a list, or one a line of the feed made.
 */
export const seenOf = (object: WatchedObject) => ({ metadata: object.metadata, object }) satisfies Seen;

/**
 * What `table` holds: each row that carries an object as that object with its row, and the rows that carry none.
 * @param table A page of a list as a `Table`.
 */
export const rowsSeen = (table: Table) => {
  const columns = table.columnDefinitions;
  return {
    items: table.rows.flatMap(({ cells, object }) =>
      object === undefined ? [] : [{ ...seenOf(Schema.decodeUnknownSync(WatchedObject)(object)), row: { columns, cells } }],
    ),
    unnamed: table.rows.flatMap(({ cells, object }) => (object === undefined ? [{ columns, cells }] : [])),
  } satisfies PageSeen;
};

/** The page `body` holds, a `Table` where one was asked, and the `continue` it ends on. */
const pageSeen = (body: unknown, table: boolean) => {
  if (table) {
    const read = Schema.decodeUnknownSync(Table)(body);
    return { page: rowsSeen(read) satisfies PageSeen as PageSeen, after: continueOf(read.metadata) };
  }
  const read = Schema.decodeUnknownSync(AnyObjectList)(body);
  return {
    page: { items: read.items.map(seenOf), unnamed: [] } satisfies PageSeen as PageSeen,
    after: continueOf(read.metadata),
  };
};

/** The `continue` of a list's answer, where more of it is left. */
const continueOf = (metadata: unknown) => {
  if (typeof metadata !== 'object' || metadata === null || !('continue' in metadata)) return undefined;
  return typeof metadata.continue === 'string' && metadata.continue !== '' ? metadata.continue : undefined;
};

/**
 * The request of a page of the list at `url`.
 * @param url The list's URL, its selectors in it.
 * @param limit How many objects the page holds at most.
 * @param after The `continue` it is read from, none for the first page.
 * @param headers The headers of the watch's own request, its token among them.
 */
export const pageAsked = (url: URL, limit: number, after: string | undefined, headers: Headers) => {
  const asked = new URL(url);
  asked.searchParams.set('limit', String(limit));
  if (after !== undefined) asked.searchParams.set('continue', after);
  return new Request(asked, { headers });
};

/**
 * The pages of the list at `url`, each yielded as it is read, until none is left. Where the list refuses a page, the pages end with its
 * answer (`refused`) and, where it is one object past the bound alone, the `continue` it stands after (`tooLongAfter`, none on the first
 * page); they end with nothing once the list is read whole.
 * @param list What answers a page's request.
 * @param url The list's URL, its selectors in it.
 * @param most How many objects the first page asks.
 * @param headers The headers of the watch's own request, its token among them, and whether it asks a `Table`.
 */
export async function* pagesOf(list: (request: Request) => Response | Promise<Response>, url: URL, most: number, headers: Headers) {
  const table = acceptsTable(headers.get('accept') ?? undefined);
  let limit = most;
  let after: string | undefined;
  for (;;) {
    const answer = await list(pageAsked(url, limit, after, headers));
    const answered = await answeredAs(answer);
    const judged = pageJudged(answered, limit);
    if (judged.kind === 'refuse') return { refused: answer, tooLongAfter: answered === 'past-bound' ? after : undefined };
    if (judged.kind === 'smaller') {
      limit = judged.limit;
      continue;
    }
    const seen = pageSeen(await answer.json(), table);
    yield seen.page;
    after = seen.after;
    if (after === undefined) return undefined;
  }
}
