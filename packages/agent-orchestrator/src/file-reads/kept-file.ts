/**
 * Whether what a process keeps of a file or a folder is handed back, or the disk is read again (`file-reads.store.ts` asks it before each
 * read of a content). Its laws are `contracts/kept-file.contract.ts`. Pure.
 */
import type { KeptFileOf } from '../../contracts/kept-file.contract.ts';

/**
 * What a read of a path does: `kept`, hand back what the process keeps of it, or `read`, read the disk and keep what it finds.
 * @param inputs What the process keeps of the path, its mark now, and whether it ships with the running code.
 */
export const keptFileOf: KeptFileOf = ({ kept, mark, shipped, settling, verify }) => {
  if (verify || kept === undefined) return 'read';
  if (shipped) return 'kept';
  return kept.mark === mark && kept.readAt - kept.changedAt >= settling ? 'kept' : 'read';
};
