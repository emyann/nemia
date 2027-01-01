/**
 * The nodes of a view that hold one another (`circling`), found in time in proportion to the nodes and the children they list: each node is
 * taken off once, and only those that hold it are looked at again. Pure.
 */

/** A node, by its key, and the keys it lists. */
type Listing = { readonly key: string; readonly children: readonly string[] };

/**
 * The nodes left once each that lists none of the others is taken off, until no more go, in the order given; and, for each node given, the
 * nodes that list it, one for each time they do.
 */
const peeled = (nodes: readonly Listing[]) => {
  const holders = new Map<string, string[]>(nodes.map(({ key }) => [key, []]));
  const held = new Map<string, number>();
  for (const { key, children } of nodes) {
    let count = 0;
    for (const child of children) {
      const holding = holders.get(child);
      if (holding === undefined) continue;
      holding.push(key);
      count += 1;
    }
    held.set(key, count);
  }
  const off = nodes.flatMap(({ key }) => (held.get(key) === 0 ? [key] : []));
  for (const key of off)
    for (const holder of holders.get(key) ?? []) {
      const count = (held.get(holder) ?? 0) - 1;
      held.set(holder, count);
      if (count === 0) off.push(holder);
    }
  return { left: nodes.filter(({ key }) => held.get(key) !== 0), holders };
};

/**
 * The keys of the nodes that hold themselves through their children, and of those between two such, in the order given; none where every
 * node ends. A node that only leads into a circle, or only hangs from one, is not named.
 * @param nodes The nodes of a view, each with the keys it lists; one that names no node is not followed.
 */
export const circling = (nodes: readonly Listing[]) => {
  const { left, holders } = peeled(nodes);
  return peeled(left.map(({ key }) => ({ key, children: holders.get(key) ?? [] }))).left.map(({ key }) => key);
};
