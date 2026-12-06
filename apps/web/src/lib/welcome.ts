/**
 * Whether the board sends a person from `/` to the welcome page, `/welcome` (`welcomeAsked`, proved by `contracts/welcome.contract.ts`):
 * a fresh store — no harness activated and no factory filed — whose person has not skipped the harness in this browser. Pure, over the
 * readiness read as it is now, so a harness activated or a factory filed at a terminal takes the welcome away.
 */
import type { HomeEntryOf, WelcomeAsked } from '../../contracts/welcome.contract.ts';

/**
 * Whether the welcome is asked: no harness's install piece met, no factory piece met, and no skip kept in this browser.
 * @param pieces The readiness read's pieces.
 * @param skipped Whether the person skipped the harness in this browser.
 */
export const welcomeAsked: WelcomeAsked = (pieces, skipped) =>
  !skipped &&
  !pieces.some((p) => p.harness !== undefined && p.harness.part === 'install' && p.state === 'met') &&
  !pieces.some((p) => p.area === 'factory' && p.state === 'met');

/**
 * What Home does as a person enters it (`HomeEntry`, proved by `contracts/welcome.contract.ts`): it stays at once for a person who
 * skipped or where the factories read lists a factory of the store's own, waits for the readiness read only where its answer could send
 * the person on, and goes by `welcomeAsked` once it answers; a read that failed sends nowhere.
 * @param pieces The readiness read's pieces, undefined until it answers.
 * @param failed Whether the readiness read failed.
 * @param listsAFactory Whether the factories read lists a factory besides the default.
 * @param skipped Whether the person skipped the harness in this browser.
 */
export const homeEntry: HomeEntryOf = (pieces, failed, listsAFactory, skipped) =>
  skipped || listsAFactory ? 'home' : pieces !== undefined ? (welcomeAsked(pieces, false) ? 'welcome' : 'home') : failed ? 'home' : 'wait';
