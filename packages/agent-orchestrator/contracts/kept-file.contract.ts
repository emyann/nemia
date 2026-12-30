/**
 * Whether what a process keeps of a file or a folder of the store is handed back, or the disk is read again (agent-orchestrator,
 * src/file-reads/kept-file.ts, `keptFileOf`): asked by every read of a request that answers (`src/file-reads/file-reads.store.ts`), once
 * for each path, after one `stat` of it. A cache of a read, in memory alone and never a source of truth: a file edited by hand shows on
 * the next request.
 *
 * What is kept is trusted by its mark alone — the device, the inode, the size and the two times the `stat` answers — and never where the
 * path had changed so shortly before it was read that a second write could leave the mark as it was, since a file system's clock ticks
 * coarser than writes come. What ships with the running code is the one exception: it changes with a release, which starts another
 * process, so it is read once and asked no `stat`.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the process keeps of a path, beside its content: the mark it had, when that changed and when it was read, in whole milliseconds. */
export type KeptMark = { readonly mark: string; readonly changedAt: number; readonly readAt: number };

/** What a read of a path knows before it reads the content. */
export type KeptFileInputs = {
  /** What the process keeps of the path, none where it keeps nothing. */
  readonly kept: KeptMark | undefined;
  /** The path's mark now, none where nothing is there, or where it ships with the running code and is asked no `stat`. */
  readonly mark: string | undefined;
  /** Whether the path ships with the running code. */
  readonly shipped: boolean;
  /** How long after a change a path is read again whatever its mark says, in milliseconds. */
  readonly settling: number;
  /** Whether the program verifies what memory answers (`WF_VERIFY_REST`). */
  readonly verify: boolean;
};

/** What the read does: hand back what is kept, or read the disk and keep what it finds. */
export type KeptFileVerdict = 'kept' | 'read';

/** Whether the path had been left alone for `settling` when it was read; a change dated after the read is none. */
const settled = (kept: KeptMark, settling: number) => kept.readAt - kept.changedAt >= settling;

/** A time or a span as the store gives it: whole milliseconds, whose difference is exact. */
const wholeMs = (at: number) => Number.isSafeInteger(at) && at >= 0;

const keptFileSpec = spec<(inputs: KeptFileInputs) => KeptFileVerdict>({
  requires: ({ input: [i] }) => wholeMs(i.settling) && (i.kept === undefined || (wholeMs(i.kept.readAt) && wholeMs(i.kept.changedAt))),
  ensures: {
    nothingKeptIsRead: {
      description: 'A path the process keeps nothing of is read from the disk',
      condition: ({ input: [i], output }) => i.kept !== undefined || output === 'read',
    },
    movedIsRead: {
      description: 'A path of the store whose mark moved since it was read, or that is gone, is read again',
      condition: ({ input: [i], output }) => i.shipped || i.kept?.mark === i.mark || output === 'read',
    },
    justChangedIsRead: {
      description: 'A path of the store read within the settling time of its last change is read again, its mark the same or not',
      condition: ({ input: [i], output }) => i.shipped || i.kept === undefined || settled(i.kept, i.settling) || output === 'read',
    },
    verifyReadsAfresh: {
      description: 'A program that verifies what memory answers reads every path afresh',
      condition: ({ input: [i], output }) => !i.verify || output === 'read',
    },
    shippedIsReadOnce: {
      description: 'A path that ships with the running code is read once: what is kept of it is handed back for the life of the process',
      condition: ({ input: [i], output }) => i.verify || !i.shipped || i.kept === undefined || output === 'kept',
    },
    unmovedIsKept: {
      description: 'A path of the store that had settled when it was read and has the same mark is handed back, its content not read',
      condition: ({ input: [i], output }) =>
        i.verify || i.kept === undefined || i.kept.mark !== i.mark || !settled(i.kept, i.settling) || output === 'kept',
    },
  },
});

/** `keptFileOf`'s type, which `src/file-reads/kept-file.ts` takes. */
export type KeptFileOf = Implementation<typeof keptFileSpec>;
