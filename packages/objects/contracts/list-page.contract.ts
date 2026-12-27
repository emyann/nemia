/**
 * What a reader of a whole list does with a page as the list answers it (src/list-page.ts, `pageJudged`): a page answered is taken, and
 * one refused for its length (the cause `AnswerTooLong`) is asked again from the same place at half as many objects, so a list is read
 * whole on a store whose longest page is past the api's bound and no answer is ever built past it. Half each time, the asking ends: at a
 * page of one object, past the bound alone, the refusal is the reader's, as every other refusal of the list is at once. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How a list answered a page: with its objects, refused for its length, or refused for anything else. */
export type PageAnswered = 'answered' | 'past-bound' | 'refused';

/** What the reader does next: take the page, ask it again for at most `limit` objects, or refuse as the list did. */
export type PageJudged = { readonly kind: 'take' } | { readonly kind: 'smaller'; readonly limit: number } | { readonly kind: 'refuse' };

/** The longest page the verifier ranges over: far past the most a list answers, and small enough that its half is exact. */
const LONGEST = 1_000_000;

/** Whether a page of `limit`, answered so, can be asked again smaller: refused for its length, of more than one object. */
const shrinks = (answered: PageAnswered, limit: number) => answered === 'past-bound' && limit > 1;

const listPageSpec = spec<(answered: PageAnswered, limit: number) => PageJudged>({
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
      description: 'A page asked again is half the page refused, rounded down, so a reader asks its list in no more pages than it must',
      condition: ({ input: [, limit], output }) => output.kind !== 'smaller' || output.limit * 2 >= limit - 1,
    },
  },
});

/** `pageJudged`'s type, which `src/list-page.ts` takes. */
export type PageJudgedOf = Implementation<typeof listPageSpec>;
