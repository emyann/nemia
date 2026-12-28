/**
 * `GET /api/runs/:runId/steps/:step/gate/files/:file?at=<commit>`: the before and the after of a file a gate lists, and each read that
 * serves nothing as the status and the cause a client reads. Which reads are taken is `gateFileAsked`'s, proved by its contract; what the
 * place holds at the path is `baseFileVerdict`'s, by its own.
 *
 * And the file asked as a thumbnail: what is made of a picture, and that what is none is served whole.
 *
 * On the stand-ins: the runtime's test engine and the test place.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import sharp from 'sharp';
import { testEngine } from 'agent-runtime/testing';
import { PlaceService, type PlaceOutcome, type PlaceRequests } from 'agent-orchestrator';
import { plantRun, testPlace } from 'agent-orchestrator/testing';
import type { Status } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);

/** What a gate's file is served under: its address names its commit, so what is there never changes. */
const KEPT = 'private, max-age=86400, immutable';

/** What a person approved before the branch: the page and a file no gate lists. */
const BEFORE = { 'docs/page.html': '<b>before</b>\n', 'notes.md': 'notes\n' };

/**
 * A run whose step `review` waits at a gate that lists `listed`, read at its two commits, and was answered before about `docs/old.html`,
 * at the commit `answered`; and whose step `plan` has none read.
 */
const planted = (id: string, listed = 'docs/page.html') => {
  const repo = scratch('nemia-api-gate-file-');
  const base = stand().world.repository(repo, BEFORE);
  const head = stand().world.branch(repo, 'work', { ...BEFORE, 'docs/page.html': '<b>after</b>\n' });
  const answered = stand().world.branch(repo, 'earlier', { ...BEFORE, 'docs/old.html': 'old\n' });
  const files = [{ path: 'docs/old.html', change: 'added', content: 'y', answer: 'decline' }];
  const filesAnswered = [{ try: 1, at: '2026-12-02T06:00:00.000Z', base, head: answered, files }];
  const owed = [{ path: listed, change: 'modified', content: 'x' }];
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo,
      workspace: repo,
      baseRef: base,
      branch: 'work',
      isolate: true,
      brief: 'Read it.',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: '2026-12-02T06:00:00.000Z',
      steps: {
        plan: { taskId: 't-plan' },
        review: { taskId: 't-review', gateFiles: { taskId: 't-review', base, head, owed, asked: '' }, filesAnswered },
      },
    }),
  );
  return { base, head, answered };
};

/**
 * The api's answer of `file` at `at` for the gate of `step` of `id`, its place's `read` answered by `own` where one is given, and what
 * `read` was asked.
 */
const asked = async (id: string, step: string, file: string, at: string, own?: PlaceOutcome<'read'>, as = '') => {
  const reads: PlaceRequests['read'][] = [];
  const { place } = stand();
  const layer = PlaceService.layer({
    ...place,
    ask: (verb, request, options) => {
      if (verb !== 'read') return place.ask(verb, request, options);
      reads.push(request as PlaceRequests['read']);
      return own ? Effect.succeed(own as PlaceOutcome<typeof verb>) : place.ask(verb, request, options);
    },
  });
  const address = `/api/runs/${id}/steps/${step}/gate/files/${encodeURIComponent(file)}?at=${at}${as}`;
  return { res: await appOver(engine(), stand(), layer).request(address), reads };
};

test('a listed file is served before and after, each as its commit has it, as text that never runs, kept for a day', async () => {
  const { base, head } = planted('gate-file-served');
  const before = (await asked('gate-file-served', 'review', 'docs/page.html', base)).res;
  const after = (await asked('gate-file-served', 'review', 'docs/page.html', head)).res;
  assert.deepEqual([before.status, await before.text()], [200, BEFORE['docs/page.html']]);
  assert.deepEqual([after.status, await after.text()], [200, '<b>after</b>\n']);
  assert.equal(after.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(after.headers.get('cache-control'), KEPT);
});

test('a file only an earlier answer names is served at the commit it was answered at, and REFUSED at one of another list', async () => {
  const { head, answered } = planted('gate-file-answered');
  const then = (await asked('gate-file-answered', 'review', 'docs/old.html', answered)).res;
  assert.deepEqual([then.status, await then.text()], [200, 'old\n']);
  const now = (await asked('gate-file-answered', 'review', 'docs/old.html', head)).res;
  const causes = ((await now.json()) as Status).details?.causes?.map((c) => `${c.reason} ${c.field}`);
  assert.deepEqual([now.status, causes], [404, ['FieldValueInvalid query.at']]);
});

/** What the api answers of a file of `bytes` named `name`, which the gate lists, asked as a thumbnail. */
const thumbnailAsked = async (name: string, bytes: Uint8Array) => {
  const { head } = planted('gate-file-thumbnail', name);
  const at = { [head]: { [name]: { kind: 'file', id: 'x', size: bytes.length, bytes } } } as const;
  const { res } = await asked('gate-file-thumbnail', 'review', name, head, { answer: { at } }, '&as=thumbnail');
  return { res, body: Buffer.from(await res.arrayBuffer()) };
};

/** A PNG of `width` by `height` pixels, no two rows of it alike, as a page's picture is, under `top` rows of red. */
const picture = (width: number, height: number, top = 0) =>
  sharp(
    Uint8Array.from({ length: width * height * 3 }, (_, i) => (i < width * top * 3 ? (i % 3 ? 0 : 255) : (i * 31 + (i >> 7)) % 251)),
    { raw: { width, height, channels: 3 } },
  )
    .png()
    .toBuffer();

test('a picture asked as a thumbnail is a small WebP of its top in the proportions of a plate, kept for a day', async () => {
  const whole = await picture(1200, 3000, 750);
  const { res, body } = await thumbnailAsked('docs/page.png', whole);
  assert.deepEqual([res.status, res.headers.get('content-type'), res.headers.get('cache-control')], [200, 'image/webp', KEPT]);
  const { format, width, height } = await sharp(body).metadata();
  assert.deepEqual([format, width, height], ['webp', 320, 200]);
  assert.ok(body.length < whole.length, `${body.length} bytes of ${whole.length}`);
  const [red = 0, green = 255, blue = 255] = await sharp(body).extract({ left: 160, top: 100, width: 1, height: 1 }).raw().toBuffer();
  assert.ok(red > 200 && green < 50 && blue < 50, `its middle is ${red}, ${green}, ${blue}`);
});

test('a picture smaller than a thumbnail is not enlarged', async () => {
  const { body } = await thumbnailAsked('docs/icon.png', await picture(50, 40));
  const { width, height } = await sharp(body).metadata();
  assert.deepEqual([width, height], [50, 40]);
});

describe('what no thumbnail is made of is served whole, in its own type', () => {
  for (const [name, text, type] of [
    ['notes.md', 'notes\n', 'text/plain; charset=utf-8'],
    ['mark.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>', 'image/svg+xml'],
    ['broken.png', 'no picture', 'image/png'],
  ] as const)
    test(name, async () => {
      const { res, body } = await thumbnailAsked(name, Buffer.from(text));
      assert.deepEqual([res.status, res.headers.get('content-type'), body.toString()], [200, type, text]);
    });
});

test('REFUSED: a path that climbs out is a 400 at the path, and the place is not asked', async () => {
  const { head } = planted('gate-file-path');
  const { res, reads } = await asked('gate-file-path', 'review', '../notes.md', head);
  assert.equal(res.status, 400);
  assert.deepEqual(
    ((await res.json()) as Status).details?.causes?.map((c) => c.field),
    ['params.file'],
  );
  assert.deepEqual(reads, []);
});

describe('REFUSED: each read that serves nothing is its own status and cause', () => {
  const unread = { unread: { verb: 'read', said: 'it was stopped', at: '2026-12-02T06:00:00.000Z' } } as const;
  for (const [what, step, file, at, own, status, cause] of [
    ['a gate whose files are not read', 'plan', 'docs/page.html', undefined, undefined, 404, 'FieldValueRequired params.step'],
    ['a file the gate does not list', 'review', 'notes.md', undefined, undefined, 404, 'FieldValueNotFound params.file'],
    ['a commit the gate did not read at', 'review', 'docs/page.html', 'f'.repeat(40), undefined, 404, 'FieldValueInvalid query.at'],
    ['a commit that is gone', 'review', 'docs/page.html', undefined, { refused: 'gone' }, 404, 'FieldValueNotFound query.at'],
    ['a place not heard', 'review', 'docs/page.html', undefined, unread, 502, undefined],
  ] as const)
    test(what, async () => {
      const { head } = planted('gate-file-refused');
      const { res } = await asked('gate-file-refused', step, file, at ?? head, own);
      const said = (await res.json()) as Status;
      assert.equal(res.status, status, said.message);
      assert.deepEqual([said.details?.kind, said.details?.name], ['Run', 'gate-file-refused']);
      assert.equal(said.details?.causes?.map((c) => `${c.reason} ${c.field}`).join(), cause);
    });
});
