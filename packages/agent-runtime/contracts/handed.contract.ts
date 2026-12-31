/**
 * What the host does with the copy of a harness's sign-in it hands to walled sessions (agent-runtime, src/harness/handed.ts): Claude
 * Code's login, one MCP server's sign-in made in its browser, or Codex's sign-in.
 *
 * A harness keeps its sign-ins in a file of its own, refresh tokens included, which no walled session is given. The host copies out of it
 * what a session may read, the access token and its expiry, each copy alone in a folder. A sign-in is refreshed by the harness itself, run
 * outside the wall, so its file stays the only holder of a refresh token.
 *
 * - `handedStepOf`: given the sign-in as the harness's file holds it (`kept`, null for none), whether a copy is there (`handed`), the time
 *   and the margin before an expiry, whether the host asks for a refresh (`refresh`), writes the copy again (`write`), removes it
 *   (`remove`) or leaves it (`keep`). After a refresh was tried, the caller asks again with `refreshable: false`, so a refresh that could
 *   not reach the provider still leaves the copy as the file says.
 *
 * The reading of both files, the run of the harness and the pace of the asks (`refreshTurnOf`, mcp-token.contract.ts) are the caller's.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A sign-in as the harness's own file holds it: when its access token lapses, null where it never does; whether a refresh may be asked for
 * it, a refresh token being held; and whether the copy the sessions read says the same token and expiry, false where there is no copy.
 */
export type KeptSignIn = { readonly expiresAt: number | null; readonly refreshable: boolean; readonly agrees: boolean };

/** What the host does with the copy: asks the harness for a refresh, writes it again, removes it, or leaves it as it is. */
export type HandedStep = 'refresh' | 'write' | 'remove' | 'keep';

/** The largest instant or margin, in whole milliseconds, a clock gives: half of 2^53, so that no difference of two rounds. */
const CLOCK_BOUND = 2 ** 52;

/** Whether `ms` is a whole number of milliseconds a clock gives, none or more. */
const span = (ms: number) => Number.isInteger(ms) && ms >= 0 && ms <= CLOCK_BOUND;

/** Whether the sign-in lapses within `marginMs` of `now`, or has lapsed, and can be refreshed. */
const owesRefresh = (kept: KeptSignIn, now: number, marginMs: number) =>
  kept.refreshable && kept.expiresAt !== null && now >= kept.expiresAt - marginMs;

const handedStepSpec = spec<(kept: KeptSignIn | null, handed: boolean, now: number, marginMs: number) => HandedStep>({
  requires: ({ input: [kept, , now, marginMs] }) =>
    span(now) && span(marginMs) && (kept === null || kept.expiresAt === null || span(kept.expiresAt)),
  ensures: {
    aSignInGoneIsTakenBack: {
      description: "A sign-in the harness no longer holds, signed out or refused by its provider, is taken out of the sessions' reach",
      condition: ({ input: [kept, handed], output }) => kept !== null || !handed || output === 'remove',
    },
    nothingHeldAndNothingHandedIsLeft: {
      description: 'With no sign-in held and no copy handed, there is nothing to do',
      condition: ({ input: [kept, handed], output }) => kept !== null || handed || output === 'keep',
    },
    aSignInAboutToLapseIsRefreshed: {
      description: 'A sign-in that lapses within the margin, or has lapsed, is refreshed where it can be',
      condition: ({ input: [kept, , now, marginMs], output }) => kept === null || !owesRefresh(kept, now, marginMs) || output === 'refresh',
    },
    aCopyThatDiffersIsWrittenAgain: {
      description: 'With no refresh owed, a copy that is missing or says another token than the harness holds is written again',
      condition: ({ input: [kept, , now, marginMs], output }) =>
        kept === null || owesRefresh(kept, now, marginMs) || kept.agrees || output === 'write',
    },
    aCopyThatAgreesIsLeft: {
      description: 'With no refresh owed, a copy that says what the harness holds is left, so an idle pass writes nothing',
      condition: ({ input: [kept, , now, marginMs], output }) =>
        kept === null || owesRefresh(kept, now, marginMs) || !kept.agrees || output === 'keep',
    },
  },
});
export type HandedStepOf = Implementation<typeof handedStepSpec>;
