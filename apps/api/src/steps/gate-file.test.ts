/**
 * `GET /api/runs/:runId/steps/:step/gate/files/:file?at=<commit>`: the before and the after of a file a gate lists, and each read that
 * serves nothing as the status and the cause a client reads. Which reads are taken is `gateFileAsked`'s, proved by its contract; what the
 * place holds at the path is `baseFileVerdict`'s, by its own.
 *
 * On the stand-ins: the runtime's test engine and the test place.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { PlaceService, type PlaceOutcome, type PlaceRequests } from 'agent-orchestrator';
import { plantRun, testPlace } from 'agent-orchestrator/testing';
import type { Status } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);

/** What a person approved before the branch: the page and a file no gate lists. */
const BEFORE = { 'docs/page.html': '<b>before</b>\n', 'notes.md': 'notes\n' };

/** A run whose step `review` waits at a gate that lists `docs/page.html`, read at its two commits, and whose step `plan` has none read. */
const planted = (id: string) => {
  const repo = scratch('nemia-api-gate-file-');
  const base = stand().world.repository(repo, BEFORE);
  const head = stand().world.branch(repo, 'work', { ...BEFORE, 'docs/page.html': '<b>after</b>\n' });
  const owed = [{ path: 'docs/page.html', change: 'modified', content: 'x' }];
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
      steps: { plan: { taskId: 't-plan' }, review: { taskId: 't-review', gateFiles: { taskId: 't-review', base, head, owed, asked: '' } } },
    }),
  );
  return { base, head };
};

/**
 * The api's answer of `file` at `at` for the gate of `step` of `id`, its place's `read` answered by `own` where one is given, and what
 * `read` was asked.
 */
const asked = async (id: string, step: string, file: string, at: string, own?: PlaceOutcome<'read'>) => {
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
  const address = `/api/runs/${id}/steps/${step}/gate/files/${encodeURIComponent(file)}?at=${at}`;
  return { res: await appOver(engine(), stand(), layer).request(address), reads };
};

test('a listed file is served before and after, each as its commit has it, as text that never runs and is never kept', async () => {
  const { base, head } = planted('gate-file-served');
  const before = (await asked('gate-file-served', 'review', 'docs/page.html', base)).res;
  const after = (await asked('gate-file-served', 'review', 'docs/page.html', head)).res;
  assert.deepEqual([before.status, await before.text()], [200, BEFORE['docs/page.html']]);
  assert.deepEqual([after.status, await after.text()], [200, '<b>after</b>\n']);
  assert.equal(after.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(after.headers.get('cache-control'), 'no-store');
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
