/**
 * What each item of a list of objects is called in the list (`itemNamesOf`): the values under the keys its schema picked, written short. A
 * path is said by its end, and by as much more of it as tells it from another path of the same list.
 */

/** A value that can be said in a name: a text that is not blank, or a number. */
const said = (value: unknown): value is string | number => (typeof value === 'string' && value.trim() !== '') || typeof value === 'number';

/** Whether a text is a path: it holds a slash, no space, and is no address. */
const isPath = (value: string | number) =>
  typeof value === 'string' && /^\S*\/\S*$/.test(value) && !value.includes('://') && /[^/]/.test(value);

/** The last `many` segments of a path. */
const endOf = (path: string, many: number) => path.split('/').filter(Boolean).slice(-many).join('/');

/** A path by its end, one segment more until no other of `texts` ends the same, or all of it. */
const shortest = (path: string, texts: readonly string[]) => {
  const most = path.split('/').filter(Boolean).length;
  let many = 1;
  while (many < most && texts.some((other) => other !== path && endOf(other, many) === endOf(path, many))) many += 1;
  return endOf(path, many);
};

/** The values that name `item`: those under the keys `name`, or else its first text. */
const partsOf = (item: Readonly<Record<string, unknown>>, name: readonly string[]) => {
  const named = name.map((key) => item[key]).filter(said);
  const first = Object.values(item).find((value): value is string => typeof value === 'string' && said(value));
  return named.length > 0 || first === undefined ? named : [first];
};

/**
 * Each item's name as the list shows it, in the list's order: a path and its number joined by a colon, any other values by a middle dot; an
 * item with nothing to say by its place, from 1.
 * @param items The list.
 * @param name The keys whose values name an item, in order.
 */
export function itemNamesOf(items: readonly Readonly<Record<string, unknown>>[], name: readonly string[]) {
  const parts = items.map((item) => partsOf(item, name));
  const texts = parts.flat().filter((value) => typeof value === 'string');
  return parts.map((values, i) =>
    values.length === 0
      ? String(i + 1)
      : values
          .map((value, at) => {
            const before = values[at - 1];
            const joined = before === undefined ? '' : isPath(before) && typeof value === 'number' ? ':' : ' · ';
            return `${joined}${isPath(value) ? shortest(String(value), texts) : value}`;
          })
          .join(''),
  );
}
