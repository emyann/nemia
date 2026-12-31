/** The face of `program/`: what a factory's program is and stands at, and what a read of its log is of, by name. */
export { isProgramTask, PROGRAM_HARNESS, PROGRAM_PREFIX, programSpecOf, writerOfIn } from './program.ts';
export type { ConditionWriter, ProgramStanding } from './program.ts';
export { callerActingIn } from './acts.ts';
export { lineShownIn, PROGRAM_LOG_BYTES, programFilingOf, programLogAsked, programPositionOf, programPositionText } from './log.ts';
