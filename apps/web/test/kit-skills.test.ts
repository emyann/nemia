import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const web = path.resolve(import.meta.dirname, '..');
const skills = path.join(web, '.claude', 'skills');

const release = JSON.parse(fs.readFileSync(path.join(web, 'src', 'components', 'ui', 'ds', 'RELEASE.json'), 'utf8')) as {
  version: string;
  project: Record<string, { exact: string; loose: string }>;
};

/** The kit's `exact` digest of a file's text (`digests` in the kit's `changed.mjs`), as `RELEASE.json` records it.
 * @param text the file's text */
const exact = (text: string) =>
  createHash('sha256')
    .update(text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'))
    .digest('hex');

test("the kit's skills are pinned by the kit's release record, file for file", () => {
  const held = fs
    .readdirSync(skills, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(web, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
  const recorded = Object.keys(release.project)
    .filter((file) => file.startsWith('.claude/skills/'))
    .sort();
  assert.deepEqual(held, recorded);
  for (const file of held) assert.equal(exact(fs.readFileSync(path.join(web, file), 'utf8')), release.project[file]?.exact, file);
});
