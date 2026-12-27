/**
 * What a watch does with a page of its list as the list answers it (apps/api, src/watch/pages.ts, `pageJudged`): a page answered is taken,
 * and one refused for its length (the app's bound, `AnswerPastBound`) is asked again from the same place at half as many objects, so a
 * watch opens on a store whose longest page is past the bound and no answer is ever built past it. Half each time, the asking ends: at a
 * page of one object, past the bound alone, the refusal is the watch's, as every other refusal of the list is at once. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How a list answered a page: with its objects, refused for its length, or refused for anything else. */
export type PageAnswered = 'answered' | 'past-bound' | 'refused';

/** What the watch does next: take the page, ask it again for at most `limit` objects, or refuse as the list did. */
export type PageJudged = { readonly kind: 'take' } | { readonly kind: 'smaller'; readonly limit: number } | { readonly kind: 'refuse' };

/** The longest page the verifier ranges over: far past the most a list answers, and small enough that its half is exact. */
const LONGEST = 1_000_000;

/** Whether a page of `limit`, answered so, can be asked again smaller: refused for its length, of more than one object. */
const shrinks = (answered: PageAnswered, limit: number) => answered === 'past-bound' && limit > 1;

const watchPageSpec = spec<(answered: PageAnswered, limit: number) => PageJudged>({
  requires: ({ input: [, limit] }) => Number.isInteger(limit) && limit >= 1 && limit <= LONGEST,
  ensures: {
    aPageAnsweredIsTaken: {
      description: 'A page is taken exactly when the list answered it',
      condition: ({ input: [answered], output }) => (output.kind === 'take') === (answered === 'answered'),
    },
    aPagePastTheBoundIsAskedSmaller: {
      description: 'A page is asked again exactly when it was refused for its length and holds more than one object',
      condition: ({ input: [answered, limit], output }) => (output.kind === 'smaller') === shrinks(answered, limit),
    },
    aSmallerPageIsAtMostHalfAndStillAPage: {
      description: 'A page asked again is at least one object and at most half the page refused, so the asking ends',
      condition: ({ input: [, limit], output }) =>
        output.kind !== 'smaller' || (Number.isInteger(output.limit) && output.limit >= 1 && output.limit * 2 <= limit),
    },
    aSmallerPageIsNoSmallerThanHalf: {
      description: 'A page asked again is half the page refused, rounded down, so a watch reads its list in no more pages than it must',
      condition: ({ input: [, limit], output }) => output.kind !== 'smaller' || output.limit * 2 >= limit - 1,
    },
  },
});

/** `pageJudged`'s type, which `src/watch/pages.ts` takes. */
export type PageJudgedOf = Implementation<typeof watchPageSpec>;
