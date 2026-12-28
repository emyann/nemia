/**
 * `GET /api/runs/:name/base/files/:file`: each answer of the run's place as the status and the cause a client reads, and a file served
 * under the headers that keep an agent's text from running. What each read comes to is `baseFileVerdict`'s, proved by its contract.
 *
 * On the stand-ins: the runtime's test engine and the test place, over which some rows answer `read` themselves.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import sharp from 'sharp';
import { testEngine } from 'agent-runtime/testing';
import { PlaceService, type PlaceAnswers, type PlaceOutcome, type PlaceRequests } from 'agent-orchestrator';
import { plantRun, testPlace } from 'agent-orchestrator/testing';
import { FILE_LIMIT, type Status } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);

/** What a run's record holds whatever it works in. */
const RECORD = { brief: 'Read it.', workflowDir: path.join(root, 'no-such-workflow'), createdAt: '2026-12-02T06:00:00.000Z', steps: {} };

/** A run on a repository of the test place, whose base holds `a.md` and `docs/b.html` and whose `main` has changed `a.md` since. */
const planted = (id: string, baseRef?: string) => {
  const repo = scratch('nemia-api-base-');
  const base = stand().world.repository(repo, { 'a.md': 'before\n', 'docs/b.html': '<b>b</b>\n' });
  stand().world.branch(repo, 'main', { 'a.md': 'after\n' });
  plantRun(root, id, JSON.stringify({ ...RECORD, id, repo, workspace: repo, baseRef: baseRef ?? base, branch: 'main', isolate: true }));
};

/** The api's answer of `file` at the base of `id`, its place's `read` answered by `own` where one is given, and what `read` was asked. */
const asked = async (id: string, file: string, own?: (request: PlaceRequests['read']) => PlaceOutcome<'read'>, query = '') => {
  const reads: PlaceRequests['read'][] = [];
  const { place } = stand();
  const layer = PlaceService.layer({
    ...place,
    ask: (verb, request, options) => {
      if (verb !== 'read') return place.ask(verb, request, options);
      const read = request as PlaceRequests['read'];
      reads.push(read);
      return own ? Effect.succeed(own(read) as PlaceOutcome<typeof verb>) : place.ask(verb, request, options);
    },
  });
  const res = await appOver(engine(), stand(), layer).request(`/api/runs/${id}/base/files/${encodeURIComponent(file)}${query}`);
  return { res, reads };
};

/** What the place answers of the one path asked at the one commit asked. */
const answering = (at: NonNullable<PlaceAnswers['read']['at'][string]>[string]) => (request: PlaceRequests['read']) => ({
  answer: { at: Object.fromEntries(request.at.map((rev) => [rev, Object.fromEntries(request.paths.map((p) => [p, at]))])) },
});

test("a file is served as it was at the run's base, whatever the run made of it since, as text that never runs, asked again each time", async () => {
  planted('base-served');
  const { res } = await asked('base-served', 'a.md');
  assert.equal(res.status, 200, await res.clone().text());
  assert.equal(await res.text(), 'before\n');
  const nested = (await asked('base-served', 'docs/b.html')).res;
  assert.equal(await nested.text(), '<b>b</b>\n', 'a path encoded whole as one segment');
  assert.equal(nested.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(nested.headers.get('cache-control'), 'private, no-cache');
  assert.ok(nested.headers.get('etag'), 'with the tag it is asked again by');
  assert.equal(nested.headers.get('x-content-type-options'), 'nosniff');
  assert.match(nested.headers.get('content-security-policy') ?? '', /default-src 'none'.*sandbox/);
});

test('a picture at the base is asked as a preview, made small with the one it is shown beside at the base', async () => {
  planted('base-preview');
  const of = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: '#000', noise: { type: 'gaussian', mean: 128, sigma: 60 } } })
      .png()
      .toBuffer();
  const files: Readonly<Record<string, Uint8Array>> = { 'a.png': await of(800, 450), 'b.png': await of(800, 1800) };
  const own = ({ at, paths }: PlaceRequests['read']) =>
    ({
      answer: {
        at: Object.fromEntries(
          at.map((rev) => [
            rev,
            Object.fromEntries(
              paths.map((p) => [p, { kind: 'file', id: p, size: files[p]?.length ?? 0, bytes: files[p] ?? null }] as const),
            ),
          ]),
        ),
      },
    }) satisfies PlaceOutcome<'read'>;
  const beside = encodeURIComponent('/api/runs/base-preview/base/files/b.png');
  const { res, reads } = await asked('base-preview', 'a.png', own, `?as=preview&beside=${beside}`);
  assert.deepEqual(
    [res.status, res.headers.get('content-type'), res.headers.get('cache-control')],
    [200, 'image/svg+xml', 'private, no-cache'],
  );
  assert.match(await res.text(), /^<svg [^>]*width="800" height="450"/);
  assert.deepEqual(
    reads.flatMap(({ paths }) => paths),
    ['a.png', 'b.png'],
  );
});

describe('REFUSED: a path no file route takes is a 400 at the path, and the place is not asked', () => {
  for (const file of ['../a.md', '/etc/passwd', 'docs//b.html', 'docs/../a.md'])
    test(file, async () => {
      planted('base-paths');
      const { res, reads } = await asked('base-paths', file);
      assert.equal(res.status, 400);
      assert.deepEqual(
        ((await res.json()) as Status).details?.causes?.map((c) => c.field),
        ['params.file'],
      );
      assert.deepEqual(reads, []);
    });
});

describe('REFUSED: each read that serves nothing is its own status and cause, never a 500', () => {
  const unread = { unread: { verb: 'read', said: 'it was stopped', at: '2026-12-02T06:00:00.000Z' } } as const;
  for (const [what, id, file, own, status, cause] of [
    ['nothing at the path', 'base-row', 'nope.md', undefined, 404, 'FieldValueNotFound params.file'],
    ['a directory', 'base-row', 'docs', undefined, 404, 'FieldValueNotSupported params.file'],
    ['a base the place lacks', 'base-lost', 'a.md', undefined, 404, 'FieldValueNotFound spec.baseRef'],
    ['a place that refuses', 'base-row', 'a.md', () => ({ refused: 'gone' }), 404, 'FieldValueNotFound spec.baseRef'],
    ['a run in folders', 'base-folder', 'a.md', undefined, 404, 'FieldValueRequired spec.baseRef'],
    [
      'a file past the limit',
      'base-row',
      'a.md',
      answering({ kind: 'file', id: 'x', size: Number(FILE_LIMIT) + 1, bytes: null }),
      422,
      'FieldValueInvalid params.file',
    ],
    ['a place not heard', 'base-row', 'a.md', () => unread, 502, undefined],
    ['no such run', 'base-nowhere', 'a.md', undefined, 404, undefined],
  ] as const)
    test(what, async () => {
      planted('base-row');
      planted('base-lost', 'f'.repeat(40));
      plantRun(root, 'base-folder', JSON.stringify({ ...RECORD, id: 'base-folder', place: { kind: 'folder' }, workspace: root }));
      const { res } = await asked(id, file, own);
      const said = (await res.json()) as Status;
      assert.equal(res.status, status, said.message);
      assert.deepEqual([said.details?.kind, said.details?.name], ['Run', id]);
      assert.equal(said.details?.causes?.map((c) => `${c.reason} ${c.field}`).join(), cause);
    });
});
