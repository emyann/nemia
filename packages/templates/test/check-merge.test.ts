/**
 * An upgrade of sdlc that changes implement's check, merged into a factory's tree by `nemia factory upgrade --dry-run` on a scratch
 * store, as an
 * operator previews it, run on its entry's handler. The template's next version adds a check after `parts` to the checks of `build` and
 * of `quick` and names it in the sentence of build's implement note that lists the check's scripts. A factory that spliced a check of its
 * own into those checks and that sentence, by hand, conflicts on both; a factory that set its own check by the `implementCheck` setting,
 * and changed only a line of its own elsewhere, merges with no conflict.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FACTORY_UPGRADE } from 'agent-orchestrator';
import { copyOf, handled, rendered, SDLC, storeEnv } from './template.ts';

/** The template the factories are applied from, which the test then moves to its next version in place. */
const TEMPLATE = copyOf(SDLC);

/** The end of the parts check in a step file's flow list of checks, up to the next check. */
const PARTS_END = `/parts.ts" check', after: [ probe ] }, `;

/** The own check's end and the next check's start, whose `after:` names the check the next version adds after parts. */
const OWN_END = 'after: [ parts ] }, { name: local';

/** Where the probe check ends in a rendered step file's flow list of checks: first in build's, after size in quick's. */
const PROBE_END: Record<string, string> = {
  build: `/probe.ts" check', after: [] }, `,
  quick: `/probe.ts" check', after: [ size ] }, `,
};

/** A sentence of build's implement note, as sdlc writes it, which a factory and the next version may both change. */
const LISTED = '**When your check refuses**, the run tries you again';

const TREES = await rendered([
  { name: 'spliced', template: TEMPLATE },
  { name: 'setting', template: TEMPLATE, sets: ['implementCheck=own-check'] },
]);

/** The tree of the factory `name`, and an environment on the store it is in. */
function factory(name: string) {
  const at = TREES[name];
  assert.ok(at?.tree, `${name} was rendered: ${JSON.stringify(at?.conditions)}`);
  return { tree: at.tree, env: storeEnv(path.dirname(at.store)) };
}

/** `file` of `folder` with `from` replaced by `to`, which it must hold once. */
function rewrite(folder: string, file: string, from: string, to: string) {
  const text = fs.readFileSync(path.join(folder, file), 'utf8');
  assert.equal(text.split(from).length - 1, 1, `${file} holds ${from} once`);
  fs.writeFileSync(path.join(folder, file), text.replace(from, to));
}

/** Each factory's tree as its operator left it: one spliced its own check into sdlc's line and sentence, one changed a line of its own. */
function leftByOperators() {
  const spliced = factory('spliced').tree;
  for (const workflow of ['build', 'quick'])
    rewrite(
      spliced,
      `workflows/${workflow}/implement.md`,
      PROBE_END[workflow] ?? '',
      `${PROBE_END[workflow] ?? ''}{ name: mine, run: "{ own-check; }", after: [ probe ] }, `,
    );
  rewrite(spliced, 'workflows/build/implement.md', LISTED, LISTED.replace('refuses**', 'refuses** (`own-check`)'));
  fs.appendFileSync(path.join(factory('setting').tree, 'RULES.md'), '\nA rule of our own.\n');
}
leftByOperators();

/** The template's next version: its patch bumped, a check added to both check lines after parts.ts, and named where the note lists
 * them. */
const NEXT = (() => {
  const manifest = path.join(TEMPLATE, 'nemia.yaml');
  const version = /^ {2}version: (\d+)\.(\d+)\.(\d+)$/m.exec(fs.readFileSync(manifest, 'utf8'));
  assert.ok(version, 'nemia.yaml says its version');
  const next = `${version[1]}.${version[2]}.${Number(version[3]) + 1}`;
  rewrite(TEMPLATE, 'nemia.yaml', version[0], `  version: ${next}`);
  for (const workflow of ['build', 'quick']) {
    const file = `workflows/${workflow}/implement.md`;
    rewrite(TEMPLATE, file, PARTS_END, `${PARTS_END}{ name: added, run: "{ echo added; }", after: [ parts ] }, `);
    rewrite(TEMPLATE, file, OWN_END, OWN_END.replace('parts', 'added'));
  }
  rewrite(TEMPLATE, 'workflows/build/implement.md', LISTED, LISTED.replace('refuses**', 'refuses** (`added.ts`)'));
  return next;
})();

/**
 * What `nemia factory upgrade --dry-run <name> --to` the next version previews, run on its entry's handler: each conflict's place, and
 * what merged.
 */
async function diffOf(name: string) {
  const { env } = factory(name);
  const plan = await handled(env, FACTORY_UPGRADE, [name, '--to', NEXT, '--dry-run']);
  if (!('kind' in plan) || plan.kind !== 'upgrade')
    return assert.fail(`nemia factory upgrade --dry-run ${name} previews no upgrade: ${JSON.stringify(plan)}`);
  const { merge } = plan;
  return {
    at: merge.conflicts.map((c) => c.at),
    merged: merge.merged.map((m) => `${m.at} ${m.from}`),
    said: JSON.stringify({ conflicts: merge.conflicts.map((c) => c.at), merged: merge.merged }),
  };
}

test("REFUSED: a check of its own spliced into sdlc's check line and sentence conflicts where the next version changes them", async () => {
  const diff = await diffOf('spliced');
  for (const at of ['workflows/build/implement.md#checks', 'workflows/quick/implement.md#checks'])
    assert.ok(diff.at.includes(at), `${at} conflicts:\n${diff.said}`);
  assert.ok(
    diff.at.some((at) => at.startsWith('workflows/build/implement.md:')),
    `and so does the sentence of the note both changed:\n${diff.said}`,
  );
});

test('a check of its own set by implementCheck merges with no conflict when the next version changes the check line and its sentence', async () => {
  const diff = await diffOf('setting');
  assert.deepEqual(diff.at, [], diff.said);
  for (const workflow of ['build', 'quick'])
    assert.ok(diff.merged.includes(`workflows/${workflow}/implement.md template`), `${workflow}'s change merges in:\n${diff.said}`);
  assert.ok(diff.merged.includes('RULES.md factory'), `and the line of its own stays:\n${diff.said}`);
});
