/**
 * What a walled Codex session's home rests on is read from the source of the pinned Codex and measured on it, and documented by nobody: a
 * sign-in of the mode `chatgptAuthTokens` in `auth.json` with no refresh token, the file read again on a 401, the renewal the app-server
 * makes. So a new pin is refused here until each is measured again, as `docs/harness.md` says them, *Codex's home, per walled session*.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CODEX_PIN } from '../src/harness/codex/vocabulary.ts';

const DOC = 'docs/harness.md';
const HEADING = "## Codex's home, per walled session";

/** What to do where the section was not measured on `pin`. */
const owed = (pin: string) =>
  `${DOC}, ${HEADING.slice(3)}, was not measured on Codex ${pin}, the pin. On a scratch home, with that Codex and a stand-in server, ask each question of its table again, change src/harness/codex/ where an answer moved, and then name ${pin} in its first line.`;

/** The refusal of `doc`'s section for `pin`; undefined where the version the section says it was measured on is the pin. */
const pinRefusal = (doc: string, pin: string) => {
  const section = doc.split(`${HEADING} (`)[1]?.split('\n## ')[0] ?? '';
  return /Measured on Codex \*\*([\d.]+)\*\*/.exec(section)?.[1] === pin ? undefined : owed(pin);
};

test('the section says it was measured on the Codex the runtime pins', () => {
  const doc = fs.readFileSync(path.join(import.meta.dirname, '..', DOC), 'utf8');
  assert.equal(pinRefusal(doc, CODEX_PIN), undefined);
});

test('REFUSED: a pin the section was not measured on, and a section that names none', () => {
  const measured = `${HEADING} (2026-12-30)\n\nMeasured on Codex **1.2.3**.\n\n## Next\n\nMeasured on Codex **1.2.4**.\n`;
  assert.equal(pinRefusal(measured, '1.2.3'), undefined);
  assert.ok(pinRefusal(measured, '1.2.4'));
  assert.ok(pinRefusal('Measured on Codex **1.2.3**.', '1.2.3'));
});
