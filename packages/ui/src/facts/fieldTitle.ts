/** How a name written by a machine is said to a person: a reason code as words, and a field's name as the title over what it holds. */

/**
 * A writer's reason code as lower-case words: split before a capital that follows a lower-case letter or a digit, and before the last
 * capital of a run of capitals that a lower-case letter follows. No contract proves it: the verifier does not read `replace` or
 * `toLowerCase` (tsverify, docs/reads.md), so the rows of test/wait-line.test.ts hold it.
 * @param code The writer's reason code, whatever the store carries.
 */
export function reasonWords(code: string) {
  return code
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase();
}

/**
 * A field's name as a part's title: its words in sentence case, as `workedOut` reads "Worked out".
 * @param name The field's name.
 */
export function partTitle(name: string) {
  const words = reasonWords(name);
  return words.charAt(0).toUpperCase() + words.slice(1);
}
