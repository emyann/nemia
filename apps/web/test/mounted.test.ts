/**
 * A reader that mounts takes an answer read a moment ago (`askOnMount`) and reads one marked or older, as a client holds them.
 */
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { askOnMount, MOUNT_FRESH_MS, readsOnMount } from '../src/lib/api/mounted.ts';

test('an answer read a moment ago is taken, and one marked or older is read again', () => {
  assert.equal(readsOnMount(false, 0, MOUNT_FRESH_MS), false);
  assert.equal(readsOnMount(true, 0, MOUNT_FRESH_MS), true);
  assert.equal(readsOnMount(false, MOUNT_FRESH_MS, MOUNT_FRESH_MS), true);
});

test("a mounting observer reads nothing for a loader's answer, and reads an old or invalidated one", async () => {
  const client = new QueryClient();
  let reads = 0;
  const observe = (queryKey: string[]) =>
    new QueryObserver(client, {
      queryKey,
      queryFn: () => Promise.resolve(String((reads += 1))),
      refetchOnMount: askOnMount,
    }).subscribe(() => undefined);
  client.setQueryData(['fresh'], 'loaded');
  observe(['fresh'])();
  assert.equal(client.isFetching(), 0, "a loader's answer is taken");
  client.setQueryData(['old'], 'loaded', { updatedAt: 0 });
  const stopOld = observe(['old']);
  await vi.waitFor(() => assert.equal(reads, 1, 'an old answer is read again on mount'));
  stopOld();
  client.clear();
});
