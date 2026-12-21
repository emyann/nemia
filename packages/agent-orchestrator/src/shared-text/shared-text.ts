/**
 * Long texts shared among the runs a process reads: a run's record freezes its workflow, whose step bodies, factory rules and
 * instructions are the same text in every run started on it, and each parse of a record makes its own copy. A table keyed by content
 * answers each such text as one string (`sharedTexts`), so the memos that keep every run's record keep one copy of each text, not one a
 * run. A cache of values, never a source of truth: the strings are equal, so the record, its JSON and every comparison read as before.
 */

/** The shortest text the table shares: below it a copy costs less than the table's entry. */
export const SHARED_TEXT_MIN = 1024;

/** How many characters of text one table holds before it lets go of the one used least recently. */
export const SHARED_TEXT_CHARS = 32 * 1024 * 1024;

/**
 * A reviver for `JSON.parse` that swaps each string of `SHARED_TEXT_MIN` characters or more for the table's equal one, adding it where
 * the table has none and letting go of the least recently used texts past `maxChars` in all. Its `holds` says whether the table holds a
 * text equal to the one given, which is how a test sees that a reader goes through the table.
 * @param maxChars The most characters of text the table holds.
 */
export const sharedTexts = (maxChars: number) => {
  const table = new Map<string, string>();
  let held = 0;
  const revive = (_key: string, value: unknown) => {
    if (typeof value !== 'string' || value.length < SHARED_TEXT_MIN) return value;
    const known = table.get(value);
    if (known !== undefined) {
      table.delete(known);
      table.set(known, known);
      return known;
    }
    table.set(value, value);
    held += value.length;
    for (const [text] of table) {
      if (held <= maxChars || text === value) break;
      table.delete(text);
      held -= text.length;
    }
    return value;
  };
  return Object.assign(revive, { holds: (text: string) => table.has(text) });
};

/** The process's one table of shared texts, for the Run door's records and the frozen steps alike: one per reader would copy each text. */
export const processTexts = sharedTexts(SHARED_TEXT_CHARS);
