/** The programs the README shows, written as files: what a reader copies is what the tests build and type-check. */
import fs from 'node:fs';
import path from 'node:path';

const README = path.join(import.meta.dirname, '../README.md');
const OUTSIDE = path.join(import.meta.dirname, 'fixtures/outside');

/**
 * Writes each program of the README into `dir`, by the name on its block, with the module of the author's one of them imports.
 * @param dir The folder they are written in.
 */
export const readmeInto = (dir: string) => {
  const blocks = [...fs.readFileSync(README, 'utf8').matchAll(/^```ts (\S+\.ts)\n([\s\S]*?)^```$/gm)];
  for (const [, name = '', text = ''] of blocks) fs.writeFileSync(path.join(dir, name), text);
  fs.cpSync(OUTSIDE, dir, { recursive: true });
  return blocks.map(([, name = '']) => name);
};
