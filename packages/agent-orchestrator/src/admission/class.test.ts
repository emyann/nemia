import { test } from 'vitest';
import assert from 'node:assert/strict';
import { classBreaks, heldBy, requestClassOf } from './class.ts';
import { FACTORY_WORDS_WORDS } from 'objects';

/** A switch a fixture's spec takes. */
const flag = (name: string, side?: 'cli' | 'api') => ({ flag: name, ...(side ? { only: { side } } : {}) });

test('REFUSED: a read classed as a write, and a write classed as a read', () => {
  assert.deepEqual(
    classBreaks([
      { name: 'ls', writes: false, class: 'act' },
      { name: 'rm', writes: true, class: 'read' },
      { name: 'show', writes: false, class: 'read' },
      { name: 'tick', writes: true, class: 'none' },
    ]),
    ['ls writes nothing and is classed "act": class it \'read\'', "rm writes and is classed 'read': class it as the write it is"],
  );
});

test('REFUSED: a flag of a command that reads bare in neither its setsBy nor its readsBy; a flag the api alone takes is no call of hers', () => {
  const c = { bare: 'read', sets: 'ask', setsBy: ['--clear'], readsBy: ['--repo'] } as const;
  const spec = { flags: [flag('--clear'), flag('--repo'), flag('--frob'), flag('--words', 'api')] };
  assert.deepEqual(classBreaks([{ name: 'agents custom', writes: true, class: c, spec }]), [
    "agents custom's --frob is in neither its setsBy nor its readsBy: say whether it sets or reads",
  ]);
});

test('REFUSED: a name that extends an answer or a prompt by a word in another class, which the rule on the shorter name would override', () => {
  assert.deepEqual(
    classBreaks([
      { name: 'approve', writes: true, class: 'answer' },
      { name: 'approve now', writes: true, class: 'act' },
      { name: 'agents', writes: false, class: 'read' },
      { name: 'agents write', writes: true, class: 'ask' },
      { name: 'approved', writes: false, class: 'read' },
    ]),
    ['approve now is classed "act" under approve, classed "answer", whose rule covers it: rename it, or class it "answer"'],
  );
});

test("REFUSED: asksAlways on a class but ask, and a write of the person's rules for auto not asked always", () => {
  assert.deepEqual(
    classBreaks([
      { name: 'policy', writes: false, class: 'read' },
      { name: 'policy propose', writes: true, class: 'act' },
      { name: 'policy confirm', writes: true, class: 'ask', asksAlways: true },
      { name: 'policy rm', writes: true, class: 'ask' },
      { name: 'cancel', writes: true, class: 'answer', asksAlways: true },
    ]),
    [
      "policy rm writes the person's rules for auto and is not asked always: give it asksAlways, so no allow at a prompt reaches it",
      "cancel asks always and is classed \"answer\": asksAlways is a prompt's, so class it 'ask' or drop it",
    ],
  );
});

test('REFUSED: a write that reads under --dry-run left out of asksAlways, one that writes nothing, and one whose spec lacks the flag', () => {
  const c = { bare: 'ask', readsUnder: '--dry-run' } as const;
  const spec = { flags: [flag('--dry-run')] };
  assert.deepEqual(classBreaks([{ name: 'upgrade', writes: true, class: c, asksAlways: true, spec }]), []);
  const broken = (given: Partial<Parameters<typeof classBreaks>[0][number]>) =>
    classBreaks([{ name: 'upgrade', writes: true, class: c, asksAlways: true, spec, ...given }]);
  assert.equal(broken({ asksAlways: undefined }).length, 1);
  assert.match(broken({ asksAlways: undefined }).join(), /asksAlways/);
  assert.equal(broken({ writes: false }).length, 1);
  assert.match(broken({ writes: false }).join(), /writes nothing/);
  assert.equal(broken({ spec: { flags: [] } }).length, 1);
  assert.match(broken({ spec: { flags: [] } }).join(), /--dry-run/);
});

test("an agent's put of a factory's words is judged by the body: the words are out of reach, where the instruction is kept is asked, a read runs", () => {
  const entry = FACTORY_WORDS_WORDS;
  const judged = (method: string, payload?: unknown) => requestClassOf(entry, { method, payload });
  assert.equal(judged('GET'), 'read');
  for (const place of [{ path: 'NEMIA.md' }, { store: true }, null]) assert.equal(judged('PUT', { place }), 'ask', JSON.stringify(place));
  for (const body of [{ rules: 'x' }, { rules: null }, { instruction: 'x' }, { instruction: null }, { place: { store: true }, rules: 'x' }])
    assert.equal(judged('PUT', body), 'none', JSON.stringify(body));
});

test('the person keeps a call classed ask or none, and no other', () => {
  assert.deepEqual(
    (['read', 'act', 'answer', 'ask', 'none'] as const).map((c) => [c, heldBy(c)]),
    [
      ['read', false],
      ['act', false],
      ['answer', false],
      ['ask', true],
      ['none', true],
    ],
  );
});
