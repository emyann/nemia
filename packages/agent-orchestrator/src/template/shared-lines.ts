/**
 * An agent's list field as the render writes it into a factory's tree (the contract `shared-lines.contract.ts`): its own lines and the
 * lines of each template file a `{ path }` item names, in their places, each line once. Pure: the store reads each named file
 * (`sharedLinesOf`, template.store.ts), and the lint refuses one that is no list of strings before the render hands its lines in.
 */
import type { EveryLine, ListItem, OnceEach, WithSharedLines } from '../../contracts/shared-lines.contract.ts';
import { isPathItem } from './layout.ts';

/**
 * `lines` with each line kept at its first place and left out after it.
 * @param lines The lines, in order.
 */
export const onceEach: OnceEach = (lines) => lines.filter((line, i) => lines.findIndex((first) => first === line) === i);

/**
 * The list `items` with each `{ path }` item replaced by the lines `linesOf` holds for its file, a line already written left out.
 * @param items The list's items: each a `{ line }` or a `{ path }`.
 * @param linesOf The lines a file of shared lines holds, given its path.
 */
export const withSharedLines: WithSharedLines = (items, linesOf) => onceEach(everyLine(items, linesOf));

/**
 * The list `items` with each `{ path }` item replaced by the lines `linesOf` holds for its file, every line kept, a line written twice too.
 * @param items The list's items: each a `{ line }` or a `{ path }`.
 * @param linesOf The lines a file of shared lines holds, given its path.
 * @public tsverify proves it through this export.
 */
export const everyLine: EveryLine = (items, linesOf) =>
  items.flatMap((item) => ('path' in item ? linesFor(linesOf, item.path) : [item.line]));

/** The lines `linesOf` holds for `file` among its own entries, none for a name it holds only through Object (`constructor`, say). */
const linesFor = (linesOf: Readonly<Record<string, readonly string[]>>, file: string) =>
  Object.entries(linesOf).find(([name]) => name === file)?.[1] ?? [];

/**
 * The items of a list field as `withSharedLines` takes them: a string as its own `{ line }`, a `{ path }` as it is; anything else none.
 * @param value The list field's value.
 */
export const listItemsOf = (value: readonly unknown[]) =>
  value.flatMap<ListItem>((item) =>
    typeof item === 'string' ? [{ line: item }] : isPathItem(item) ? [{ path: item.path }] : [],
  ) satisfies ListItem[];
