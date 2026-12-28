/** The face of `branches/`: what a run's result branches touched and where they stand, and a trial merge in words, re-exported by name. */
export {
  accountSteps,
  askedOf,
  branchesAsked,
  branchesToRead,
  countsLine,
  countsOf,
  inFullLines,
  lessonLine,
  lessonOf,
  matches,
  NO_RADIUS,
  parseGlobs,
  resultBranchesOf,
  resultSteps,
  mergedOver,
  tipBranches,
  tipsSeen,
  touchedLines,
} from './branches.ts';
export { mergeWord, mergeWordOf } from './merges.ts';
export type { MergeWord, StandingMerge } from './merges.ts';
