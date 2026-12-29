/**
 * The guard on what the board's scripts hold (`e2e/firstLoad.ts`), put to scripts that break it, each once: `home-files` puts it to the
 * built board.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { LEFT_OUT, wronglyHeld } from './e2e/firstLoad.ts';

const REPO = path.resolve(import.meta.dirname, '..', '..', '..');
const sourceOf = (file: string) => fs.readFileSync(path.join(REPO, file), 'utf8');

/** The words of every part Home does not draw, as a script a page loads holds them. */
const LATER =
  'data-step-part|No step of it has a check.|What to do|The default factory starts runs from Workflows.|No factory: chosen at start|Plain folders|' +
  'Reading the wall…|Nemia asks every browser for a token.|nemia.blocks.layout|text-[1.15em]|recharts|[--include';

const FIRST = new Set(['index.js']);
const held = (index: string, later: string, read = sourceOf) =>
  wronglyHeld(
    [
      { name: 'index.js', text: index },
      { name: 'later.js', text: later },
    ],
    FIRST,
    read,
  );

test('scripts that hold each part apart from the first load, and nothing the build leaves out, pass', () => {
  assert.equal(held('the frame', LATER), undefined);
});

test('REFUSED: a part in the first load, and one no script holds', () => {
  for (const words of LATER.split('|')) {
    assert.match(held(words, LATER) ?? '', /index\.js/, words);
    assert.match(held('the frame', LATER.replace(words, '')) ?? '', /LOADED_LATER/, words);
  }
});

test('REFUSED: what the build leaves out in any script, and words of it its source no longer writes', () => {
  for (const { words, source } of LEFT_OUT) {
    assert.match(held('the frame', `${LATER}|${words}`) ?? '', /later\.js/, words);
    const reworded = (file: string) => (file === source ? '' : sourceOf(file));
    assert.match(held('the frame', LATER, reworded) ?? '', /LEFT_OUT/, words);
  }
});
