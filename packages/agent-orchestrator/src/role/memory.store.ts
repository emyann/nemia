/**
 * The Role door's memory stand-in: a fresh layer of `RoleDoor` per call, its records held in a keyspace of its own in memory
 * (`memoryKeyspace`), built by `roleDoorOver` over `roleRecords` as the rooted door is, so the walks hold one code; and the Ungranted
 * door's, by `ungrantedRecords`. A test's alone: no file of `src` imports it (`test/boundary.test.ts`, `STAND_INS`).
 */
import { Layer } from 'effect';
import { memoryKeyspace } from '../keyspace/keyspace.store.ts';
import { RoleDoor, roleDoorOver, roleRecords } from './role.store.ts';
import { UngrantedDoor, ungrantedRecords } from './ungranted.store.ts';

/** A fresh Role door over a keyspace in memory: nothing written. */
export const roleDoorMemory = () => Layer.succeed(RoleDoor)(roleDoorOver(roleRecords(memoryKeyspace())));

/** A fresh Ungranted door over a keyspace in memory: nothing recorded. */
export const ungrantedDoorMemory = () => Layer.succeed(UngrantedDoor)(ungrantedRecords(memoryKeyspace()));
