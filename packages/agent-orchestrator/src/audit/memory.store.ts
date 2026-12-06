/** The Audit door's memory stand-in: its entries held in a keyspace of its own in memory (`memoryKeyspace`). A test's alone. */
import { Layer } from 'effect';
import { memoryKeyspace } from '../keyspace/keyspace.store.ts';
import { AuditDoor, auditRecords } from './audit.store.ts';

/** A fresh Audit door over a keyspace in memory: nothing recorded. */
export const auditDoorMemory = () => Layer.succeed(AuditDoor)(auditRecords(memoryKeyspace()));
