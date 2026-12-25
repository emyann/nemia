/**
 * What the api does of a run beside its object: a run started, by itself or from an inbox card (`start.ts`), and a file of its repository
 * read as it was at the run's base (`base-file.ts`). Its endpoints are mounted by `objects/runs.ts` and `objects/cards.ts`.
 */
export { baseFileOf } from './base-file.ts';
export { cardStart, runStart } from './start.ts';
