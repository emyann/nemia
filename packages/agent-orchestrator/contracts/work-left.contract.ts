/**
 * What a folder step left in its work folder when it signed off, which its step warns of (agent-orchestrator, src/store-files/folders.ts;
 * no code yet): whether the folder is counted now (`leftDue`), and whether one file of it counts (`isLeftBehind`). A file left there goes
 * with the folder; one in the step's files folder is kept. The step succeeds either way.
 *
 * Steps that continue one another's session work in one folder. What is left in it is said by the last of them that signed off, so no file
 * is counted for two.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A step's try: the step, the try's number and its task. */
export type StepAt = { readonly step: string; readonly try: number; readonly task: string };

const leftDueSpec = spec<(last: StepAt | null, counted: StepAt | null) => boolean>({
  ensures: {
    nobodySignedOff: {
      description: 'A folder no step signed off in is not counted: the step at work may still move its files',
      condition: ({ input: [last], output }) => last !== null || !output,
    },
    aSignOffIsCountedOnce: {
      description: 'A folder is counted exactly where the last try that signed off in it is not the one it was counted at',
      condition: ({ input: [last, counted], output }) =>
        last === null ||
        output === (counted === null || counted.step !== last.step || counted.try !== last.try || counted.task !== last.task),
    },
  },
});
export type LeftDue = Implementation<typeof leftDueSpec>;

/**
 * A regular file of a work folder: whether the run copied it in, being under the folder's own `given/`, its size in bytes and when it was
 * last written, in ms.
 */
export type WorkFile = { readonly given: boolean; readonly size: number; readonly writtenMs: number };

/** The file at the same path in the files folder of a step that worked there, null where there is none. */
export type WorkCopy = Pick<WorkFile, 'size' | 'writtenMs'> | null;

/** Whether `copy` is the file as it stands: of its size, and written no earlier than it was. */
const holds = (copy: WorkCopy, file: WorkFile) => copy !== null && copy.size === file.size && copy.writtenMs >= file.writtenMs;

const isLeftBehindSpec = spec<(file: WorkFile, copy: WorkCopy) => boolean>({
  ensures: {
    whatTheRunCopiedInIsNotLeft: {
      description: 'What the run itself copied in is never counted',
      condition: ({ input: [file], output }) => !file.given || !output,
    },
    aFileAlreadyCopiedIsNotLeft: {
      description: 'A file the files folder holds as it stands is not counted',
      condition: ({ input: [file, copy], output }) => !holds(copy, file) || !output,
    },
    everyOtherFileIs: {
      description: 'Every other file counts, one written again since it was copied among them',
      condition: ({ input: [file, copy], output }) => file.given || holds(copy, file) || output,
    },
  },
});
export type IsLeftBehind = Implementation<typeof isLeftBehindSpec>;
