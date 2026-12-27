/**
 * How a watch reads its list (`watch.ts`): through every page of it, in turn, each asked with a `limit` and the `continue` the one before
 * answered (`pagesOf`). A page the api refuses for its length (`AnswerTooLong`, the app's bound on every answer) is asked again from the
 * same place at half as many objects (`pageJudged`, proved by `contracts/watch-page.contract.ts`), and the size that fitted is kept for the
 * pages after it: so a watch holds on a store whose longest page is past the bound, and the bound holds on every page it reads.
 */
import { Schema } from 'effect';
import { AnyObjectList, Status } from 'objects';
import type { PageAnswered, PageJudgedOf } from '../../contracts/watch-page.contract.ts';

/**
 * What a watch does with a page of its list: takes one answered, asks one refused for its length again at half the size, and refuses as the
 * list did for anything else, a page of one object past the bound alone among it (`watch-page.contract.ts`).
 * @param answered How the list answered the page.
 * @param limit How many objects the page asked at most.
 */
export const pageJudged: PageJudgedOf = (answered, limit) => {
  if (answered === 'answered') return { kind: 'take' };
  if (answered === 'past-bound' && limit > 1) return { kind: 'smaller', limit: Math.floor(limit / 2) };
  return { kind: 'refuse' };
};

/** A refusal of the api as a reader takes it. */
const statusIn = Schema.decodeUnknownOption(Status);

/** How the list answered with `answer`, whose body is left unread. */
const answeredAs = async (answer: Response) => {
  if (answer.ok) return 'answered' satisfies PageAnswered;
  if (answer.status !== 422) return 'refused' satisfies PageAnswered;
  const read = statusIn(await answer.clone().json());
  const causes = read._tag === 'Some' ? (read.value.details?.causes ?? []) : [];
  return (causes.some((cause) => cause.reason === 'AnswerTooLong') ? 'past-bound' : 'refused') satisfies PageAnswered;
};

/** The `continue` of a list's answer, where more of it is left. */
const continueOf = (list: AnyObjectList) => {
  const metadata = list.metadata;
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
 * @param headers The headers of the watch's own request, its token among them.
 */
export async function* pagesOf(list: (request: Request) => Response | Promise<Response>, url: URL, most: number, headers: Headers) {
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
    const read = Schema.decodeUnknownSync(AnyObjectList)(await answer.json());
    yield { kind: read.kind, items: read.items };
    after = continueOf(read);
    if (after === undefined) return undefined;
  }
}
