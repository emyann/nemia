/**
 * A factory's add-ons against the places they are read from (agent-orchestrator, src/factory/applied/pins.ts). `pinStanding` says how one
 * add-on the factory pinned stands now that its place is read, and `addOnsNext` what a factory whose add-ons stand so is to do before its
 * template can be assembled with them: nothing, move those at another version or under a new name, or settle first the one no move
 * settles. The upgrade's
 * preview, the filing, `nemia factory resolve` and the `Applied` condition judge by both alike, so a client is offered a move only where
 * every add-on in the way is one a move settles. Whether the add-ons, once moved, fit the template and each other is `assembledTree`'s.
 * Pure: nothing is moved by either.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** An add-on's files by their version and the digest of their content: as the factory pinned them, or as their place holds them now. */
export type AddOnFiles = { readonly version: string; readonly digest: string };

/**
 * How a pinned add-on stands: `Held`, its place holds the files pinned; `Moved`, its place holds another version, which an upgrade that
 * names the add-on takes; `Renamed`, its place is gone and an add-on kept beside it declares it was this one (`takesOver`,
 * `add-on-renames.contract.ts`), which an upgrade that names the new one takes; `Changed`, its place holds other files under the version
 * pinned, which no upgrade takes; `Unread`, its place is gone or holds no add-on that passes its check, and none declares it.
 */
export type PinStanding = 'Held' | 'Moved' | 'Renamed' | 'Changed' | 'Unread';

/**
 * What is next for a factory's add-ons: nothing (`Assemble`), a move of those at another version or name (`Move`), or a fault to settle
 * (`Settle`).
 */
export type AddOnsNext = 'Assemble' | 'Move' | 'Settle';

const pinStandingSpec = spec<(pin: AddOnFiles, now: AddOnFiles | null, renamed: boolean) => PinStanding>({
  ensures: {
    unreadWhereNothingReads: {
      description: 'An add-on is unread exactly where its place holds no add-on that passes its check, and none declares it was this one',
      condition: ({ input: [, now, renamed], output }) => (output === 'Unread') === (now === null && !renamed),
    },
    renamedWhereItsPlaceIsGone: {
      description:
        'An add-on is renamed only where its own place no longer reads: one still there under its name is never replaced unasked',
      condition: ({ input: [, now, renamed], output }) => (output === 'Renamed') === (now === null && renamed),
    },
    movedByVersionAlone: {
      description: 'An add-on read at another version than the one pinned has moved, newer or older, whatever its files',
      condition: ({ input: [pin, now], output }) => now === null || now.version === pin.version || output === 'Moved',
    },
    changedUnderItsVersion: {
      description: 'Other files under the version pinned are a change of the add-on, never a move to offer',
      condition: ({ input: [pin, now], output }) =>
        now === null || now.version !== pin.version || now.digest === pin.digest || output === 'Changed',
    },
    heldAsPinned: {
      description: 'An add-on read at the version and with the files pinned is held',
      condition: ({ input: [pin, now], output }) =>
        now === null || now.version !== pin.version || now.digest !== pin.digest || output === 'Held',
    },
  },
});

/** `pinStanding`'s type, which `src/factory/applied/pins.ts` takes. */
export type PinStandingOf = Implementation<typeof pinStandingSpec>;

/** Whether no move settles an add-on that stands so. */
const isFault = (standing: PinStanding) => standing === 'Changed' || standing === 'Unread';

const addOnsNextSpec = spec<(standings: readonly PinStanding[]) => AddOnsNext>({
  ensures: {
    faultSettledFirst: {
      description: 'One add-on no move settles is to be settled first, however many others have moved: no move is offered beside it',
      condition: ({ input: [standings], output }) => standings.some(isFault) === (output === 'Settle'),
    },
    moveWhereOnlyMoved: {
      description: 'A move is what is next exactly where an add-on has moved or was renamed, and none is at fault',
      condition: ({ input: [standings], output }) =>
        (standings.some((one) => one === 'Moved' || one === 'Renamed') && !standings.some(isFault)) === (output === 'Move'),
    },
  },
});

/** `addOnsNext`'s type, which `src/factory/applied/pins.ts` takes. */
export type AddOnsNextOf = Implementation<typeof addOnsNextSpec>;
