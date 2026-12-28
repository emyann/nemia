/**
 * The memory of template readings: what of a tree makes another reading, what is never kept, what goes past the bound, and what
 * `WF_VERIFY_REST` refuses. Trees held in memory, no door; the wiring of the memory into the factory controller's pass is
 * `factory/applied/rendered.verb.test.ts`'s.
 */
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { describe, test } from 'vitest';
import { contentDigest, type TreeFile } from '../archive/archive.ts';
import type { ModelLists } from '../workflow/index.ts';
import type { TemplateTree } from './door/templates.store.ts';
import { READINGS_KEPT, templateReads, templateReadingsMemo, TemplateReadings, type TemplateReadingsMemo } from './readings.verb.ts';

const manifest = (kind: string, name: string, spec: string) =>
  `apiVersion: nemia.dev/v1alpha1\nkind: ${kind}\nmetadata:\n  name: ${name}\nspec:\n  version: 1.0.0\n${spec}`;

/** The tree of a folder `name` holding `files`, digested as the door digests one. */
const tree = (name: string, files: readonly TreeFile[], more: Partial<TemplateTree> = {}) =>
  ({ name, files: [...files], problems: [], digest: contentDigest(name, files), ...more }) satisfies TemplateTree as TemplateTree;

const file = (at: string, text: string, mode = 0o644) => ({ path: at, mode, bytes: Buffer.from(text) }) satisfies TreeFile;

const TEAM = [file('nemia.yaml', manifest('FactoryTemplate', 'team', '')), file('workflows/dev/run.sh', 'true\n')];
const EXTRA = [file('nemia.yaml', manifest('AddOn', 'extra', ''))];

/** What `use` answers of the readings, over `memo`; over none, each made anew. */
const over = <A>(memo: TemplateReadingsMemo | undefined, use: (reads: Effect.Success<ReturnType<typeof templateReads>>) => A) =>
  Effect.runSync(Effect.provideService(Effect.map(templateReads(), use), TemplateReadings, memo));

/** What the effect `use` makes of the readings answers, over `memo`. */
const run = <A>(
  memo: TemplateReadingsMemo | undefined,
  use: (reads: Effect.Success<ReturnType<typeof templateReads>>) => Effect.Effect<A, unknown>,
) => Effect.runPromise(Effect.provideService(Effect.flatMap(templateReads(), use), TemplateReadings, memo));

describe('a tree is checked once while nothing it is made from has changed', () => {
  test('the same content, read into another tree, is served the reading made of the first', () => {
    const memo = templateReadingsMemo();
    const first = over(memo, (reads) => reads.checked(tree('team', TEAM)));
    assert.equal(
      over(memo, (reads) => reads.checked(tree('team', [...TEAM]))),
      first,
    );
    assert.equal(memo.made.checked, 1);
  });

  const others: Record<string, readonly [TemplateTree, ModelLists?]> = {
    'a byte': [tree('team', [TEAM[0], file('workflows/dev/run.sh', 'fals\n')])],
    'a mode': [tree('team', [TEAM[0], file('workflows/dev/run.sh', 'true\n', 0o755)])],
    "a problem of its read, which its digest doesn't hold": [tree('team', TEAM, { problems: [{ file: 'a', message: 'is a link' }] })],
    "the order its files are read in, which its digest doesn't hold": [tree('team', [...TEAM].reverse())],
    'the models the harnesses list': [tree('team', TEAM), { claude: [] }],
  };
  for (const [what, [other, lists]] of Object.entries(others))
    test(`${what} changed is another reading`, () => {
      const memo = templateReadingsMemo();
      over(memo, (reads) => reads.checked(tree('team', TEAM)));
      const read = over(memo, (reads) => reads.checked(other, lists));
      assert.equal(memo.made.checked, 2);
      assert.deepEqual(
        read,
        over(undefined, (reads) => reads.checked(other, lists)),
      );
    });

  test('a tree with no digest is checked each time and never kept', () => {
    const memo = templateReadingsMemo();
    const undigested = tree('team', TEAM, { digest: undefined });
    for (let i = 0; i < 2; i++) over(memo, (reads) => reads.checked(undigested));
    assert.deepEqual([memo.checked.size, memo.made.checked], [0, 0]);
  });
});

test('a template is assembled once with the same add-ons, and again where one of them, its place or their order changed', async () => {
  const memo = templateReadingsMemo();
  const other = tree('other', [file('nemia.yaml', manifest('AddOn', 'other', ''))]);
  const extra = tree('extra', EXTRA);
  const assembled = (...addOns: readonly (TemplateTree & { source?: string })[]) =>
    run(memo, (reads) => reads.assembled(tree('team', TEAM), addOns));
  const first = await assembled(extra, other);
  assert.equal(await assembled(tree('extra', EXTRA), other), first);
  assert.equal(memo.made.assembled, 1);
  await assembled(other, extra);
  await assembled({ ...extra, source: 'elsewhere' }, other);
  await assembled(tree('extra', [...EXTRA, file('steps/a.sh', 'true\n')]), other);
  assert.equal(memo.made.assembled, 4);
  assert.deepEqual(first, await run(undefined, (reads) => reads.assembled(tree('team', TEAM), [extra, other])));
});

describe('a render is kept under the parts its caller names', () => {
  test('one that fails is not kept, and the next read makes it again', async () => {
    const memo = templateReadingsMemo();
    let made = 0;
    const make = Effect.suspend(() => (++made === 1 ? Effect.fail('not yet') : Effect.succeed({ made })));
    await assert.rejects(run(memo, (reads) => reads.rendered(['a'], make)));
    assert.deepEqual(await run(memo, (reads) => reads.rendered(['a'], make)), { made: 2 });
    assert.deepEqual(await run(memo, (reads) => reads.rendered(['a'], make)), { made: 2 });
    assert.equal(memo.made.rendered, 1);
  });

  test('past the bound the one read longest ago goes, and the one just read stays', async () => {
    const memo = templateReadingsMemo();
    const read = (at: number) => run(memo, (reads) => reads.rendered([at], Effect.succeed({ at })));
    for (let at = 0; at < READINGS_KEPT; at++) await read(at);
    await read(0);
    await read(READINGS_KEPT);
    assert.deepEqual([memo.rendered.size, memo.made.rendered], [READINGS_KEPT, READINGS_KEPT + 1]);
    await read(0);
    assert.equal(memo.made.rendered, READINGS_KEPT + 1, 'the first was read again before the bound was passed, so it stayed');
    await read(1);
    assert.equal(memo.made.rendered, READINGS_KEPT + 2, 'the second was the one read longest ago');
  });

  test('where the readings are verified, one that differs from a fresh one is refused, and one that does not is served', async () => {
    const memo = templateReadingsMemo(() => true);
    let made = 0;
    const same = () => run(memo, (reads) => reads.rendered(['same'], Effect.succeed({ files: ['a'] })));
    assert.equal(await same(), await same());
    const moving = () =>
      run(memo, (reads) =>
        reads.rendered(
          ['moving'],
          Effect.sync(() => ({ made: ++made })),
        ),
      );
    await moving();
    await assert.rejects(moving());
  });
});
