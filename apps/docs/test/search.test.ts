import assert from 'node:assert/strict';
import { test } from 'vitest';
import { fromTransform } from '../src/search.ts';

test('the search dialog starts on its button', () => {
  const [button, dialog] = [
    { left: 900, top: 10, width: 200, height: 40 },
    { left: 400, top: 64, width: 640, height: 240 },
  ];
  const [x, y, across, down] = [...fromTransform(button, dialog).matchAll(/-?\d[\d.]*/g)].map(Number);
  assert.deepEqual(
    { left: dialog.left + x, top: dialog.top + y, width: dialog.width * across, height: dialog.height * down },
    { left: 900, top: 10, width: 200, height: 40 },
  );
});
