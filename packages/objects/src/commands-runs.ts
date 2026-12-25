/**
 * The words of the run's verbs: start, retry, approve, route, refresh, say, cancel, hold, assign, wait, rm, prune and the store's pause.
 * The group is cut by concept into files beside this one (`commands-runs-<concept>.ts`): what acts on one run as it stands, what answers
 * what waits on a person, what lets go of runs that are over, the pause, and the start. This file lists them, and is the group's one door
 * to `index.ts`. Pure.
 */
import type { CommandWords } from './command.ts';
import {
  BY_CAP,
  CANCEL_WORDS,
  HOLD_WORDS,
  holdRefusal,
  RELEASE_WORDS,
  REFRESH_WORDS,
  refreshRefusal,
  RESEND_WORDS,
  ROUTE_WORDS,
  WAIT_WORDS,
  waitRefusal,
  WHY_CAP,
} from './commands-runs-act.ts';
import { ASSIGN_WORDS } from './commands-runs-assign.ts';
import { CONDITION_WORDS } from './commands-runs-condition.ts';
import { EXEC_WORDS } from './commands-runs-exec.ts';
import { APPROVE_WORDS, approveRefusal, declineTyped, RETRY_WORDS, retryRefusal, SAY_WORDS } from './commands-runs-answer.ts';
import { PRUNE_WORDS } from './commands-runs-forget.ts';
import {
  BARE_WORDS,
  PAUSE_TIMEOUT_WORDS,
  PAUSE_WORDS,
  pauseRefusal,
  pauseTimeoutCheck,
  RESUME_WORDS,
  timeoutRefusal,
} from './commands-runs-pause.ts';
import { START_WORDS } from './commands-runs-start.ts';

export {
  APPROVE_WORDS,
  ASSIGN_WORDS,
  BARE_WORDS,
  BY_CAP,
  CANCEL_WORDS,
  CONDITION_WORDS,
  EXEC_WORDS,
  HOLD_WORDS,
  PAUSE_TIMEOUT_WORDS,
  PAUSE_WORDS,
  PRUNE_WORDS,
  REFRESH_WORDS,
  RELEASE_WORDS,
  RESEND_WORDS,
  RESUME_WORDS,
  RETRY_WORDS,
  ROUTE_WORDS,
  SAY_WORDS,
  START_WORDS,
  WAIT_WORDS,
  WHY_CAP,
  approveRefusal,
  declineTyped,
  holdRefusal,
  pauseRefusal,
  pauseTimeoutCheck,
  refreshRefusal,
  retryRefusal,
  timeoutRefusal,
  waitRefusal,
};

/** The group's words, in the order the help lists them. */
export const RUN_WORDS = [
  START_WORDS,
  RETRY_WORDS,
  APPROVE_WORDS,
  ROUTE_WORDS,
  CONDITION_WORDS,
  EXEC_WORDS,
  REFRESH_WORDS,
  SAY_WORDS,
  CANCEL_WORDS,
  HOLD_WORDS,
  RELEASE_WORDS,
  ASSIGN_WORDS,
  RESEND_WORDS,
  WAIT_WORDS,
  PRUNE_WORDS,
  PAUSE_WORDS,
  PAUSE_TIMEOUT_WORDS,
  RESUME_WORDS,
  BARE_WORDS,
] as const satisfies readonly CommandWords[];
