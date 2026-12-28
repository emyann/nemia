/** The board's colours on the docs (`src/theme.ts`): read from the board's own theme, each scheme under its theme, none of them missing. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { boardColours, HUES, ROLES } from '../src/theme.ts';

const APP = path.join(import.meta.dirname, '..');

/** A scratch repository whose board gives each role `light` and `dark`, but the roles in `without` in its dark scheme. */
const boardWith = (without: readonly string[] = []) => {
  const root = scratch('docs-theme-');
  const given = (value: string, roles: readonly string[]) => roles.map((role) => `    ${role}: ${value};`).join('\n');
  const sheet = (file: string, roles: readonly string[]) => {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    const dark = given(
      'black',
      roles.filter((role) => !without.includes(role)),
    );
    fs.writeFileSync(
      path.join(root, file),
      `:root {\n${given('white', roles)}\n}\n\n@media (prefers-color-scheme: dark) {\n  :root {\n${dark}\n  }\n}\n`,
    );
  };
  sheet('packages/ui/theme/theme.css', ROLES);
  sheet('packages/ui/styles/meanings.css', HUES);
  return root;
};

test('the board’s dark scheme is the docs’ own, and its light one is under the light theme', () => {
  const [dark, light] = boardColours(boardWith()).split(":root[data-theme='light']");
  assert.ok(dark.includes(`${ROLES[0]}:black`) && !dark.includes('white'), dark);
  assert.ok(light.includes(`${ROLES[0]}:white`) && !light.includes('black'), light);
});

test('REFUSED: a role the board gives no longer in one of its schemes, by its name', () => {
  assert.throws(() => boardColours(boardWith([ROLES[2]])), { cause: { role: ROLES[2] } });
  assert.throws(() => boardColours(boardWith([HUES[0]])), { cause: { role: HUES[0] } });
});

test('the roles read are those the site draws with, all given by the board', () => {
  const drawn = ['src/styles/board.css', 'src/landing/landing.css', 'astro.config.mjs']
    .map((file) => fs.readFileSync(path.join(APP, file), 'utf8'))
    .join('\n');
  const used = new Set([...drawn.matchAll(/var\((--md-sys-color-[\w-]+)/g)].map((m) => m[1]));
  assert.deepEqual([...used].sort(), [...ROLES].sort());
  const hues = new Set([...drawn.matchAll(/var\((--(?:meaning|diff)-[\w-]+)/g)].map((m) => m[1]));
  assert.deepEqual([...hues].sort(), [...HUES].sort());
  assert.doesNotThrow(() => boardColours(path.join(APP, '..', '..')));
});
