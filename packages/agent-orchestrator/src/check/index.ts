/**
 * The check feature: what a step's `check:` runs and means (`check.ts`), and what its failure policy says of a refusal
 * (`check-policy.ts`). What it is mounted is a part of its own (`check-mounts/`), which reads the factory: this face loads none of it.
 */
export {
  attemptVerdict,
  CHECK_DEADLINE_SECONDS,
  CHECK_NICENESS,
  CHECK_RESULTS,
  CHECK_TAIL_LINES,
  checkArgv,
  checkedWord,
  checkContract,
  checksContract,
  checkEnvOf,
  type CheckHanded,
  checkHandedSection,
  type CheckRefusal,
  type CheckResult,
  type CheckVerdict,
  checkVerdictOf,
  checkEnding,
  checkEndingOfView,
  type CheckEnding,
  INSTALL_ARGS,
  keptOutput,
  lastLines,
  REFUSAL_FILE_BYTES,
  REFUSAL_LINES,
  refusalSection,
  refusalsSection,
  reportedLines,
  UNPROVISIONED,
  type Verdict,
  verdictWord,
} from './check.ts';
export { checkUnblock } from './check-unblock.ts';
export {
  checkFailureAction,
  checkFailurePolicyLine,
  checkFailurePolicyOf,
  checkFailurePolicyWritten,
  type CheckFailurePolicy,
} from './check-policy.ts';
export { checksDue, checksPhase, checkStandings, currentCheckTask, decidingCheckTask, stepChecksDue } from './checks-due.ts';
export { checkingOf } from './checking-on.ts';
export { checksOf, checksWritten, waitChecksOf } from './checks-plan.ts';
export { checkRemedies, remedyPressable } from './check-remedies.ts';
