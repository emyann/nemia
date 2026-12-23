/** What a door's list is asked and what it answers (`repository.store.ts`): a page, never a table whole. Pure. */

/** A page asked: the filters, the name it starts after, and the most objects it holds (the list's default where none is given). */
export type Asked<W> = { readonly where?: W; readonly after?: string; readonly limit?: number };

/** A page answered: its objects, and the name the next page starts after, absent on the last. */
export type Answered<T> = { readonly items: readonly T[]; readonly next?: string };
