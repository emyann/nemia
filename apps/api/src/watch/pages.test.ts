/**
 * What a watch's pager asks of its list (`pagesOf`): a page refused for its length asked again from the same place at half the size, the
 * size that fitted kept for the pages after it, and any other refusal the end of the pages, asked once. Which of the three an answer is
 * decided as, and the size asked again, are `pageJudged`'s, proved by its contract.
 */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { pagesOf } from './pages.ts';

/** A refusal 422 whose cause is `reason`. */
const refusal = (reason: string) =>
  Response.json(
    {
      kind: 'Status',
      apiVersion: 'nemia/v1',
      status: 'Failure',
      code: 422,
      reason: 'Invalid',
      message: 'No.',
      details: { causes: [{ reason }] },
    },
    { status: 422 },
  );

/** A list of `held` objects that answers at most `fits` of them, refusing a longer page with `reason`, and each page it was asked. */
const listOf = (held: number, fits: number, reason: string) => {
  const asked: string[] = [];
  const list = (request: Request) => {
    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get('limit'));
    const from = Number(searchParams.get('continue') ?? 0);
    asked.push(`${from}+${limit}`);
    if (limit > fits) return refusal(reason);
    const items = Array.from({ length: Math.min(limit, held - from) }, (_, i) => ({
      apiVersion: 'nemia/v1',
      kind: 'Run',
      metadata: { name: `r-${from + i}`, creationTimestamp: '2026-10-04T10:00:00.000Z', resourceVersion: '1' },
    }));
    const next = from + limit < held ? { continue: String(from + limit) } : {};
    return Response.json({ apiVersion: 'nemia/v1', kind: 'RunList', metadata: next, items });
  };
  return { asked, list };
};

/** Every page of `list`, asked 8 objects at first: how many objects each held, and what the pages ended with. */
const read = async (list: (request: Request) => Response) => {
  const pages = pagesOf(list, new URL('http://api/api/runs'), 8, new Headers());
  const sizes: number[] = [];
  let next = await pages.next();
  while (next.done !== true) {
    sizes.push(next.value.items.length);
    next = await pages.next();
  }
  return { sizes, ended: next.value };
};

test('a page too long is asked again at half from the same place, and the size that fitted is kept', async () => {
  const { asked, list } = listOf(5, 2, 'AnswerTooLong');
  const { sizes, ended } = await read(list);
  assert.deepEqual(asked, ['0+8', '0+4', '0+2', '2+2', '4+2']);
  assert.deepEqual(sizes, [2, 2, 1]);
  assert.equal(ended, undefined, 'the list is read whole');
});

test('a refusal for anything else ends the pages, asked once', async () => {
  const { asked, list } = listOf(5, 2, 'FieldValueNotSupported');
  const { sizes, ended } = await read(list);
  assert.deepEqual(asked, ['0+8']);
  assert.deepEqual(sizes, []);
  assert.equal(ended?.refused.status, 422);
  assert.equal(ended?.tooLongAfter, undefined);
});
