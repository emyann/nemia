/**
 * Whether the board sends a person from `/` to the welcome page, `/welcome` (`welcomeAsked`, src/lib/welcome.ts): a fresh store — no
 * harness activated and no factory filed but the default — whose person has not skipped the harness in this browser. Level-triggered: it
 * reads the readiness read as it is now, so a harness activated or a factory filed at a terminal takes the welcome away, and a store that
 * already has its harness is never onboarded again (its lapsed sign-in is Setup's to offer).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A piece of the readiness read, as far as the welcome goes: its name and area, its state, and the harness and part it is of, where it is a
 * harness's. The read's `factory` piece (area `factory`) is met once a factory is filed; the default factory files none.
 */
export type WelcomePieceRead = {
  readonly name: string;
  readonly area: string;
  readonly state: 'met' | 'missing' | 'unknown' | 'inactive';
  readonly harness?: { readonly name: string; readonly part: 'install' | 'sign-in' };
};

/** Whether `p` says a harness is activated: its install piece, met. */
const activated = (p: WelcomePieceRead) => p.harness !== undefined && p.harness.part === 'install' && p.state === 'met';

/** Whether `p` says a factory besides the default is filed: the read's factory piece, met. */
const filed = (p: WelcomePieceRead) => p.area === 'factory' && p.state === 'met';

const welcomeAskedSpec = spec<(pieces: readonly WelcomePieceRead[], skipped: boolean) => boolean>({
  ensures: {
    askedOnAFreshStore: {
      description: 'A store with no harness activated and no factory filed, whose person has not skipped, opens on the welcome',
      condition: ({ input: [pieces, skipped], output }) => skipped || pieces.some(activated) || pieces.some(filed) || output,
    },
    aSkipIsKept: {
      description: 'A person who skipped the harness in this browser is not sent to the welcome again',
      condition: ({ input: [, skipped], output }) => !skipped || !output,
    },
    neverOnceAHarnessIsActivated: {
      description: 'A store that has its harness, activated from the board, a terminal or an agent, is not onboarded again',
      condition: ({ input: [pieces], output }) => !pieces.some(activated) || !output,
    },
    neverOnceAFactoryIsFiled: {
      description: 'A store with a factory of its own is no fresh store, and opens on the board',
      condition: ({ input: [pieces], output }) => !pieces.some(filed) || !output,
    },
  },
});

/** `welcomeAsked`'s type, which src/lib/welcome.ts takes. */
export type WelcomeAsked = Implementation<typeof welcomeAskedSpec>;

/**
 * What Home does as a person enters it (`homeEntry`, src/lib/welcome.ts): `wait`, drawn but inert, until the readiness read answers;
 * `home`, the page as it is; or `welcome`, sent on to `/welcome`.
 */
export type HomeEntry = 'wait' | 'home' | 'welcome';

/** Whether `pieces` say a fresh store: no harness activated and no factory filed. */
const fresh = (pieces: readonly WelcomePieceRead[]) => !pieces.some(activated) && !pieces.some(filed);

/**
 * Home is drawn without waiting on the readiness read, the slowest of its reads, and waits on it only where its answer could send the
 * person to the welcome: never once they skipped in this browser, and never where the factories read already lists a factory of the
 * store's own, which a fresh store has none of. A readiness read that fails sends nowhere, as soon as it fails.
 */
const homeEntrySpec = spec<
  (pieces: readonly WelcomePieceRead[] | undefined, failed: boolean, listsAFactory: boolean, skipped: boolean) => HomeEntry
>({
  ensures: {
    aSkipStaysAtOnce: {
      description: 'A person who skipped in this browser stays on Home at once, whatever the readiness read says or has yet to say',
      condition: ({ input: [, , , skipped], output }) => !skipped || output === 'home',
    },
    aListedFactoryStaysAtOnce: {
      description: 'Where the factories read lists a factory of the store’s own, Home stays at once: the store is no fresh one',
      condition: ({ input: [, , listsAFactory], output }) => !listsAFactory || output === 'home',
    },
    aFailedReadStays: {
      description: 'A readiness read that failed, with no answer to read, leaves the person on Home',
      condition: ({ input: [pieces, failed], output }) => !(pieces === undefined && failed) || output === 'home',
    },
    waitsOnlyForAnAnswerThatCouldSendOn: {
      description:
        'Home waits exactly while the readiness read has neither answered nor failed, the person has not skipped, and no factory is listed',
      condition: ({ input: [pieces, failed, listsAFactory, skipped], output }) =>
        (output === 'wait') === (pieces === undefined && !failed && !listsAFactory && !skipped),
    },
    theAnswerDecides: {
      description:
        'Once the readiness read answered, a fresh store goes to the welcome and any other stays on Home, unless skipped or a factory is listed',
      condition: ({ input: [pieces, , listsAFactory, skipped], output }) =>
        pieces === undefined || listsAFactory || skipped ? true : output === (fresh(pieces) ? 'welcome' : 'home'),
    },
  },
});

/** `homeEntry`'s type, which src/lib/welcome.ts takes. */
export type HomeEntryOf = Implementation<typeof homeEntrySpec>;
