/**
 * Which keys of a step a template writes by one of its settings (`${{ settings.<name> }}`): read off the template's own copy of the step,
 * where the line is not yet rendered. Pure.
 */

/** The frontmatter of a step's text, as lines: none where the file has none. */
function frontmatterOf(text: string) {
  const lines = text.split('\n');
  if (lines[0]?.trim() !== '---') return [];
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
  return end === -1 ? [] : lines.slice(1, end);
}

/**
 * The keys whose line, in the frontmatter of a template's own copy of a step, holds a template expression (`${{`): a key of a harness's
 * block among them, and a list item or a continuation counted to the key it is under. The body is never read, and an expression on a line
 * with no key above it names none.
 * @param text The template's copy of the step's file, unrendered.
 */
export function templatedKeysOf(text: string) {
  const found = new Set<string>();
  const under: Array<{ indent: number; key: string }> = [];
  for (const line of frontmatterOf(text)) {
    const [, space = '', key] = /^(\s*)([A-Za-z][\w-]*):/.exec(line) ?? [];
    const indent = space.length;
    if (key !== undefined) {
      while (under.length && (under.at(-1)?.indent ?? 0) >= indent) under.pop();
      under.push({ indent, key });
      if (line.includes('${{')) found.add(key);
    } else if (line.includes('${{')) {
      const owner = under.at(-1);
      if (owner !== undefined) found.add(owner.key);
    }
  }
  return [...found];
}
