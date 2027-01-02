/**
 * What the store takes on the disk: the reading a sweep of the daemon takes of it (`disk.verb.ts`) and what becomes of each part, served
 * off the last one kept (`storage.verb.ts`). The fates are `storage-fate.ts`'s.
 */
export { unreadByPart, type DiskReading } from './disk.ts';
