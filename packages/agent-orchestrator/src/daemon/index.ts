/** The face of `daemon/`: who ticks the store, off its lease, and how that is said, re-exported by name. */
export {
  DAEMON_FILE,
  daemonLine,
  DEFAULT_EVERY_MS,
  elapsedMs,
  everyOf,
  holderName,
  holderWords,
  lastPassWords,
  livenessLine,
  livenessWords,
  MAX_EVERY_MS,
  STALE_FLOOR_MS,
  staleAfterMs,
  START_WORDS,
  takeoverLine,
} from './daemon.ts';
export type { DaemonFile, DaemonStanding, Identity, Instant, LeaseRelease, Liveness, Standing } from './daemon.ts';
