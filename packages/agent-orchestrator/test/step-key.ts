import fs from 'node:fs';
import path from 'node:path';

/**
 * The key `key` set to `value` in the frontmatter of the file `file` of `dir`: its line replaced where it has one, else written first
 * (after the `kind:` line where the file says one); a file with no frontmatter is a step of its own kind, which the line opens.
 * @param dir the folder holding the template or the tree
 * @param file the file, from `dir`
 * @param key the frontmatter key
 * @param value what the key's line says
 */
export function setKey(dir: string, file: string, key: string, value: string) {
  const at = path.join(dir, file);
  const text = fs.readFileSync(at, 'utf8');
  const line = `${key}: ${value}`;
  const has = new RegExp(`^${key}: .*$`, 'm');
  const opening = /^---\n(kind: [a-z]+\n)?/.exec(text);
  const next = opening
    ? has.test(text)
      ? text.replace(has, () => line)
      : text.replace(opening[0], () => `${opening[0]}${line}\n`)
    : `---\nkind: step\n${line}\n---\n${text}`;
  fs.writeFileSync(at, next);
}
