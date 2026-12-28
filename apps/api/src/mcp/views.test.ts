/**
 * What a view of the feed does where its watch ends with an ERROR (`feedViews`, over a `fetch` of the test's own): one of 410 goes on
 * from the feed's end, any other under 500 closes the view and tells its holder, and one of 500 or more is asked again from the last
 * position the watch sent, its holder kept.
 */
import '../../test/harness.ts';
import { test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { API_VERSION, Forbidden, Gone, InternalError } from 'objects';
import { until } from '../../test/waits.ts';
import { type ApiError, statusOfRefused } from '../objects/refused.ts';
import { bookmarkOf, errorFrameOf } from '../watch/frames.ts';
import type { FeedView } from './resources.ts';
import { feedViews } from './views.ts';

const VIEW: FeedView = { uri: 'nemia:///api/events', path: '/api/events', selectors: [] };

/**
 * A view held over an api whose first watch sends a BOOKMARK at `seen` then an ERROR of `refused`, and whose later ones stay open; its
 * feed ends at `end-1`, then `end-2`, and so on, each time it is asked. Answers the positions the watches were asked from, and how many
 * times the holder was told the view closed.
 */
async function heldOver(t: TestContext, refused: ApiError) {
  const asked: (string | null)[] = [];
  const told = { closed: 0, ends: 0 };
  const fetching = {
    fetch: (request: Request) => {
      const query = new URL(request.url).searchParams;
      if (query.get('watch') !== 'true')
        return Response.json({
          apiVersion: API_VERSION,
          kind: 'EventList',
          metadata: { resourceVersion: `end-${++told.ends}` },
          items: [],
        });
      asked.push(query.get('resourceVersion'));
      const frames = [bookmarkOf('Event', 'seen'), errorFrameOf(statusOfRefused(refused))].map(({ data }) => `data: ${data}\n\n`);
      return new Response(asked.length === 1 ? frames.join('') : new ReadableStream());
    },
  };
  const views = feedViews(
    () => fetching,
    () => undefined,
  );
  const held = await views.hold(VIEW, new Request('http://x/mcp'), () => told.closed++);
  assert.ok(held.kind === 'held');
  t.onTestFinished(held.release);
  return { views, asked, told };
}

test("an ERROR of 410 asks the feed's end and watches from it", async (t) => {
  const { views, asked, told } = await heldOver(t, new Gone({ message: 'compacted' }));
  await until(t, () => asked.length === 2, 'the watch asked again', { everyMs: 20 });
  assert.deepEqual(asked, ['end-1', 'end-2']);
  assert.deepEqual([told.closed, views.live()], [0, 1]);
});

test('an ERROR of 403 closes the view and tells its holder', async (t) => {
  const { views, asked, told } = await heldOver(t, new Forbidden({ message: 'not yours' }));
  await until(t, () => told.closed === 1, 'the holder told', { everyMs: 20 });
  assert.equal(views.live(), 0);
  assert.deepEqual(asked, ['end-1']);
});

test('an ERROR of 500 is asked again from the last position, the holder kept', async (t) => {
  const { views, asked, told } = await heldOver(t, new InternalError({ message: 'the disk is gone' }));
  await until(t, () => asked.length === 2, 'the watch asked again', { everyMs: 20 });
  assert.deepEqual(asked, ['end-1', 'seen']);
  assert.deepEqual([told.closed, views.live()], [0, 1]);
});
