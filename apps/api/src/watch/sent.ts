/**
 * The objects one open watch has sent and not deleted (`sentKeys`), by their keys alone, `<namespace>/<name>`: what tells an object that
 * comes into the watch's selection from one that moved in it, and which objects a DELETED is due for. A change is looked up by its name,
 * since a run's change says no namespace, so what a change costs does not grow with what the watch has sent.
 */

/** An object a change is about: its namespace, or null where the change says none, and its name, or null for all of a namespace. */
type Changed = { readonly namespace: string | null; readonly name: string | null };

/** The keys a watch has sent. */
export type SentKeys = ReturnType<typeof sentKeys>;

/**
 * The keys a watch has sent, `initial` to begin with, each found by the name in it.
 * @param initial The keys sent before the first change.
 */
export const sentKeys = (initial: Iterable<string> = []) => {
  const keys = new Set<string>();
  const byName = new Map<string, Set<string>>();
  const nameIn = (key: string) => key.slice(key.indexOf('/') + 1);
  const inNamespace = (key: string, namespace: string | null) => namespace === null || key.slice(0, key.indexOf('/')) === namespace;
  const add = (key: string) => {
    keys.add(key);
    const named = byName.get(nameIn(key));
    if (named === undefined) byName.set(nameIn(key), new Set([key]));
    else named.add(key);
  };
  for (const key of initial) add(key);
  return {
    add,
    has: (key: string) => keys.has(key),
    delete: (key: string) => {
      keys.delete(key);
      const named = byName.get(nameIn(key));
      named?.delete(key);
      if (named?.size === 0) byName.delete(nameIn(key));
    },
    of: ({ namespace, name }: Changed) =>
      [...(name === null ? keys : (byName.get(name) ?? []))].filter((key) => inNamespace(key, namespace)),
  };
};
