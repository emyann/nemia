/**
 * The face of the feed's pure code: the line and what signs it, the fold, what a pass owes (`feed.ts`), and the closed table of reasons
 * the line names (`reason.ts`). A file outside this folder imports it here (`test/layout.test.ts`); the table itself, read and appended to,
 * is `feed.store.ts`'s, and the verbs are `feed.verb.ts`'s.
 */
export {
  DAEMON_STARTED,
  feedPhase,
  feedWords,
  FEED_VERSION,
  involvedOf,
  isRunLine,
  isStoreLine,
  isFactoryLine,
  isProposalLine,
  lineAsRead,
  REMOVED,
  LINE_WORDS,
  foldersLine,
  leftEndedLine,
  unkeptLine,
  startedLine,
  upgraded,
} from './feed.ts';
export type {
  FeedCloseout,
  FeedConflicts,
  FeedMissing,
  FeedClashes,
  FeedWaits,
  FeedNemia,
  FeedReadiness,
  FeedDenial,
  ClosedFeedLabels,
  FeedLabels,
  FeedLine,
  FeedWords,
  InvolvedKind,
  Once,
  ProposalLine,
  Reason,
  RunLine,
} from './feed.ts';
export { strayLine } from './stray-line.ts';
export { feedLineWords } from './said.ts';
export type { FeedAppended } from './published.ts';
export { feedCursorRead, feedCursorText } from './cursor.ts';
export type { FeedCursorRead } from './cursor.ts';
export type { FeedSpan } from './floor.ts';
export {
  codesOf,
  DENIED,
  lifecycleOf,
  LINE_SOURCES,
  messageOf,
  NOT_CHECKED,
  reasonOf,
  REASON_CODES,
  sourceOf,
  typeOf,
  waitsOf,
} from './reason.ts';
export type { Codes } from './reason.ts';
export {
  codedStep,
  ENGINE_REASON,
  PHASE_OF,
  REASON_OF,
  RUN_PHASES,
  RUN_REASONS,
  runCodes,
  STEP_PHASES,
  STEP_REASONS,
} from '../phase/phase.ts';
export type { AnswerVia, QualifiedStep, RunPhase, RunReason, StepPhase, StepReason, WaitOn } from '../phase/phase.ts';
