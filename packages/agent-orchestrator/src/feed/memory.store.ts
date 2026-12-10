/**
 * The Feed door's memory stand-in: a fresh layer of `FeedDoor` per call, the feed held in a keyspace of its own in memory (`:memory:`),
 * opened when a method first runs and kept, and built by `feedDoorOver` over `feedRows` as the store's layer is, so a read's cursor and
 * each appended line are checked the one way on both. A test gives it its program — `Effect.provide(program, feedDoorMemory())` — where it
 * needs the feed and nothing of the disk; the walks (`test/feed-walks.ts`) hold it to what the store answers.
 *
 * A test's alone: no file of `src` imports it (`test/boundary.test.ts`, `STAND_INS`).
 */
import { Layer } from 'effect';
import { memoryKeyspace } from '../keyspace/keyspace.store.ts';
import { FeedDoor, feedDoorOver, feedRows } from './feed.store.ts';

/** A fresh Feed door over a keyspace in memory: no feed written. */
export const feedDoorMemory = () => Layer.succeed(FeedDoor)(feedDoorOver(feedRows(memoryKeyspace())));
