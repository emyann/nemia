/**
 * The stats reviewer's `changes` list read as the three lists his checks hold to his verdicts: the cards to file (`create` items), to
 * remove (`delete`) and to amend (`patch`), each item as the check reads a card (name, version, body, labels, files). Pure, and never run
 * alone: `cards.ts` and `groom.ts` import it.
 */

/**
 * The closeout with its `changes` laid out as `cards`, `remove` and `amend`, or the refusal where it names no list of changes.
 * @param closeout The closeout, parsed.
 * @param refuse How the check refuses: it throws its own refusal with these words.
 */
export function withLists(closeout: Record<string, unknown>, refuse: (message: string) => never) {
  const changes = closeout.changes;
  if (!Array.isArray(changes))
    return refuse('the closeout names no `changes` list: sign off with one, empty when nothing is to be filed, amended or removed');
  const of = (action: string) =>
    changes.flatMap((c: unknown) => {
      if (c === null || typeof c !== 'object' || (c as { action?: unknown }).action !== action) return [];
      const { kind: _kind, action: _action, ...item } = c as Record<string, unknown>;
      return [item];
    });
  return { ...closeout, cards: of('create'), remove: of('delete'), amend: of('patch') };
}
