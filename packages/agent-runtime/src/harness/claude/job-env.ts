/**
 * The environment a Claude Code session the engine runs to its end is given, a job's or an attached one's, laid over the
 * engine's own. A job's turn ends with its result, and a command left running in the background then reports to nothing, so
 * background tasks are off: the Bash tool offers no run-in-background option, and a call that gives it is refused (2.1.358). A call given
 * no timeout may then run as long as Claude Code lets any call run, 10 minutes, where by default it is cut at 2. A session Claude Code
 * refuses to start says why on a result of its own (`CLAUDE_CODE_STARTUP_FAILURE_RESULTS`, `startupRefusalOf`), where without it most
 * reasons end on stderr alone, which the SDK does not hand on. From SDK 0.3.337 a run in which auto mode could not check an action ends
 * in error and `query()` throws (`CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR` opts out): that would end a long-lived session past its
 * turn, and fail a job on a classifier outage, so the runtime opts out, as before 0.3.337 (0.3.358 still reads the variable; its
 * askWhenAutoModeCannotCheck, which would send such an action to `canUseTool`, is not set, since a job has nobody to ask); the
 * result still carries the reason of each such denial, which the runtime reads onto it (`Denial.unchecked`, `unchecked.ts`).
 */
export const CLAUDE_JOB_ENV: Record<string, string> = {
  CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1',
  BASH_DEFAULT_TIMEOUT_MS: '600000',
  CLAUDE_CODE_STARTUP_FAILURE_RESULTS: '1',
  CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR: '1',
};
