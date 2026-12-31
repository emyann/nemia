/**
 * The face of `release/`: what a session ran on and the words it is shown in (`sessionRelease`, `sessionRanOn`, `ranOnWords`), the
 * daemon's release on its lease (`leaseRelease`), the entry a service points at (`pointedEntry`), the words of a release's trial and
 * of a checkout (`trialRefusal`, `checkoutPromiseLine`) with the setting that lets one act (`ON_INSTALLED`), and whether a release is an
 * archive's install (`archiveInstall`).
 */
export {
  archiveInstall,
  checkoutPromiseLine,
  leaseRelease,
  ON_INSTALLED,
  pointedEntry,
  ranOnWords,
  sessionRanOn,
  sessionRelease,
  trialRefusal,
  type Running,
  type SessionHarness,
  type SessionRelease,
} from './release.ts';
export { upgradeCarries } from './carry.ts';
