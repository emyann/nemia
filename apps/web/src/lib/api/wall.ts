/**
 * The machine's wall (`GET /api/wall`, `objects`' `Wall`): whether it walls its sessions, the commands that mend it, and the person's
 * word that they may run bare, given by `PUT /api/wall/bare` and taken back by `DELETE`. Each write answers the wall as it reads then.
 */
import { queryOptions } from '@tanstack/react-query';
import { Wall } from 'objects';
import { call, read, write } from './objects.ts';

/** How often the wall is read again: the feed says nothing of it, so a word given at a terminal shows within this. */
const WALL_EVERY_MS = 60_000;

/** The machine's wall. Its key is under the readiness read's, so what reads that again (a fix that ended) reads the wall again too. */
export const wallQuery = queryOptions({
  queryKey: ['readiness', 'wall'],
  queryFn: () => call((c) => c.server.wall(), read(Wall)),
  refetchInterval: WALL_EVERY_MS,
});

/**
 * Lets the store's sessions run bare where the machine makes no wall. Rejects with the api's refusal, as for an agent's session.
 * @param why Why, as the person said it; none or empty for no words.
 */
export const allowBare = (why?: string) =>
  call((c) => c.server.allowBare({ payload: why ? { why } : {} }), write(Wall, 'May be allowed already. Read the board first.'));

/** Takes the person's word back. Rejects as `allowBare` does. */
export const disallowBare = () => call((c) => c.server.disallowBare(), write(Wall, 'May be taken back already. Read the board first.'));
