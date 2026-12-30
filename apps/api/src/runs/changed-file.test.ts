/**
 * `GET /api/runs/:name/changed/files/:file?at=<commit>`: the two sides of a picture a run's branch changed, at the addresses its record
 * gives, each read that serves nothing as the status and the cause a client reads, and what the app keeps between two reads. Which reads
 * are let is held by the orchestrator's `test/changed-file.boundary.test.ts`.
 *
 * On the stand-ins: the runtime's test engine and the test place.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import sharp from 'sharp';
import { testEngine } from 'agent-runtime/testing';
import { PlaceService, type PlaceOutcome, type PlaceVerb } from 'agent-orchestrator';
import { keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import type { RunRecordRead, Status } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);

/** A run whose branch `work` changed the picture `a.png`. */
const planted = (id: string) => {
  const repo = scratch('nemia-api-changed-file-');
  const base = stand().world.repository(repo, { 'shots/a.png': 'before\n' });
  const head = stand().world.branch(repo, 'work', { 'shots/a.png': 'after\n' });
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo,
      workspace: repo,
      baseRef: base,
      branch: 'main',
      isolate: true,
      brief: 'Draw it.',
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [{ name: 'draw', kind: 'step', after: [], body: 'Draw it.', harness: 'claude' }]),
      createdAt: '2026-12-02T06:00:00.000Z',
      steps: { draw: { taskId: null, branch: 'work' } },
    }),
  );
  return { base, head };
};

/** One app over the test place, whose verb `own` names is answered so, and the verbs asked of the place. */
const over = (own: { readonly [V in PlaceVerb]?: PlaceOutcome<V> } = {}) => {
  const verbs: PlaceVerb[] = [];
  const { place } = stand();
  const layer = PlaceService.layer({
    ...place,
    ask: (verb, request, options) => {
      verbs.push(verb);
      const answer = own[verb];
      return answer ? Effect.succeed(answer) : place.ask(verb, request, options);
    },
  });
  return { app: appOver(engine(), stand(), layer), verbs };
};

const addressOf = (id: string, at: string, file = 'shots/a.png') => `/api/runs/${id}/changed/files/${encodeURIComponent(file)}?at=${at}`;

test('a changed picture is served at both addresses its record gives, kept for a day, off one report for the two', async () => {
  planted('changed-served');
  const { app, verbs } = over();
  const { changed } = (await (await app.request('/api/runs/changed-served/record?include=changed')).json()) as RunRecordRead;
  const [branch] = changed?.branches ?? [];
  assert.ok(branch && 'pictures' in branch, JSON.stringify(changed));
  const [{ before, after }] = branch.pictures;
  const was = verbs.filter((verb) => verb === 'report').length;
  const [old, now] = [await app.request(before!), await app.request(after!)];
  assert.deepEqual([old.status, await old.text(), now.status, await now.text()], [200, 'before\n', 200, 'after\n']);
  assert.equal(now.headers.get('cache-control'), 'private, max-age=86400, immutable');
  assert.ok(now.headers.get('etag'), 'with the tag it is asked again by once the day is over');
  assert.equal(verbs.filter((verb) => verb === 'report').length - was, 1);
});

test('a preview is made at one size with the other picture of its pair, which is read at its own address', async () => {
  const { base, head } = planted('changed-pair');
  const picture = (width: number, height: number) =>
    sharp(
      Uint8Array.from({ length: width * height * 3 }, (_, i) => (i * 31 + (i >> 7)) % 251),
      { raw: { width, height, channels: 3 } },
    )
      .png()
      .toBuffer();
  const [small, large] = [await picture(400, 300), await picture(3000, 3000)];
  const at = {
    [base]: { 'shots/a.png': { kind: 'file', id: 'x', size: small.length, bytes: small } },
    [head]: { 'shots/a.png': { kind: 'file', id: 'y', size: large.length, bytes: large } },
  } as const;
  const { app } = over({ read: { answer: { at } } });
  const drawnWidth = async (beside: string) => {
    const res = await app.request(`${addressOf('changed-pair', base)}&as=preview${beside}`);
    const [, data = ''] = /;base64,([^"]+)"/.exec(await res.text()) ?? [];
    return { width: (await sharp(Buffer.from(data, 'base64')).metadata()).width, kept: res.headers.get('cache-control') };
  };
  const { width, kept } = await drawnWidth(`&beside=${encodeURIComponent(addressOf('changed-pair', head))}`);
  assert.ok(width < 400, `${width} wide beside one of 3000`);
  assert.equal(kept, 'private, max-age=86400, immutable', 'the other was read, so the answer is kept');
});

test('REFUSED: a path that climbs out is a 400 at the path, and the place is not asked', async () => {
  const { head } = planted('changed-path');
  const { app, verbs } = over();
  const res = await app.request(addressOf('changed-path', head, '../a.png'));
  const causes = ((await res.json()) as Status).details?.causes?.map((c) => c.field);
  assert.deepEqual([res.status, causes, verbs], [400, ['params.file'], []]);
});

test('REFUSED: a place not heard is a 502, at its report as at its read; a picture no branch changed a 404', async () => {
  const { head } = planted('changed-refused');
  const said = { said: 'it was stopped', at: '2026-12-02T06:00:00.000Z' };
  const statusOf = async (own: Parameters<typeof over>[0], file?: string) => {
    const res = await over(own).app.request(addressOf('changed-refused', head, file));
    return [res.status, ((await res.json()) as Status).details?.name];
  };
  assert.deepEqual(await statusOf({ report: { unread: { verb: 'report', ...said } } }), [502, 'changed-refused']);
  assert.deepEqual(await statusOf({ read: { unread: { verb: 'read', ...said } } }), [502, 'changed-refused']);
  assert.deepEqual(await statusOf({}, 'shots/b.png'), [404, 'changed-refused']);
});
