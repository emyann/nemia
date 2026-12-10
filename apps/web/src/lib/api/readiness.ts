/**
 * The readiness read (`GET /api/readiness`, `objects`' `Readiness`): every piece the server needs to run its factories, in place
 * or missing, each with its fixes; a fix the server runs started (`POST /api/readiness/fixes`, a `Fix`), and its output followed as
 * server-sent events at `fixOutputPath`, each event's data decoded by `objects`' schema of it (`FIX_STREAM_SCHEMAS`); a harness's check
 * turn started (`POST /api/readiness/turns`) and read until it settles (`turnQuery`); and the store's milestones (`milestonesQuery`).
 */
import { queryOptions } from '@tanstack/react-query';
import type { Schema } from 'effect';
import { Fix, type FixStart, HarnessSignIn, HarnessSignInCode, HarnessTurn, Readiness, ServerRead, type SignInStateWord } from 'objects';
import { askOnMount } from './mounted.ts';
import { call, partOf, read, write } from './objects.ts';

/** How often the read is made again while a page shows it: the server sweeps its needs once a minute. */
const READINESS_EVERY_MS = 60_000;

/**
 * The readiness read, which the Setup page and the frame's banner both read: one key, so a fix's end reads both again. Home's loader
 * starts it, and a reader that mounts a moment after takes its answer (`askOnMount`).
 */
export const readinessQuery = queryOptions({
  queryKey: ['readiness'],
  queryFn: () => call((c) => c.readiness.read(), read(Readiness)),
  refetchInterval: READINESS_EVERY_MS,
  refetchOnMount: askOnMount,
});

/**
 * A fix started by the server: its id and phase, the output it printed so far, and the pattern of the code its output shows.
 * @param start The fix to start, as the readiness read names it.
 */
export const startFix = (start: FixStart) =>
  call(
    (c) => c.readiness.fix({ payload: start }),
    write(Fix, 'The fix may have started: read the Setup page again before starting it again.'),
  );

/**
 * Where a fix's output is followed, as server-sent events: `output`, a chunk of what it printed; `ended`, its end, its data the `Fix`.
 * @param id The fix's id, as its start answered.
 */
export const fixOutputPath = (id: string) => `/api/readiness/fixes/${encodeURIComponent(id)}/output`;

/** The data of the stream's events: `output` is text as printed, never JSON, so only `ended` is decoded. */
type FixStreamData = { ended: Fix };

/** The schema of each decoded event of a fix's stream: `ended`'s data is `objects`' `Fix`. */
export const FIX_STREAM_SCHEMAS: { readonly [K in keyof FixStreamData]: Schema.Decoder<FixStreamData[K]> } = { ended: Fix };

/**
 * A check turn started through a harness, or the one of it still running: its id, and its check, running.
 * @param harness The harness's name, as the readiness read names it.
 */
export const startTurn = (harness: string) =>
  call(
    (c) => c.readiness.turn({ payload: { harness } }),
    write(HarnessTurn, 'The check turn may have started: read the page again before starting it again.'),
  );

/** How often a check turn is read while it runs. */
const TURN_EVERY_MS = 1_000;

/**
 * A check turn as it stands, read every second while it runs and no more once it settled.
 * @param id The turn's id, as its start answered.
 */
export const turnQuery = (id: string) =>
  queryOptions({
    queryKey: ['readiness', 'turns', id],
    queryFn: () => call((c) => c.readiness.turnOf({ params: { id } }), read(HarnessTurn)),
    refetchInterval: (query) => (query.state.data?.check.state === 'running' ? TURN_EVERY_MS : false),
  });

/** The store's milestones on the way to its first run that succeeded, read as often as the readiness read. */
export const milestonesQuery = queryOptions({
  queryKey: ['readiness', 'milestones'],
  queryFn: () =>
    call((c) => c.server.server({ query: { include: 'milestones' } }), read(ServerRead)).then((r) => partOf(r.milestones, 'milestones')),
  refetchInterval: READINESS_EVERY_MS,
});

/** Said where a sign-in write's answer is lost, so a person reads the state before asking again. */
const SIGN_IN_ASKED = 'The sign-in may have changed: read its state again before asking again.';

/**
 * Start signing `harness`'s own account in: resolves with the sign-in waiting, its address to open and when it stops waiting. Rejects
 * with a `WriteRefusal`: no account sign-in for the harness (404), one already waiting (409), the daemon's own environment setting the
 * token (422), the caller not an admin (403).
 * @param harness The harness's name, as its sign-in piece names it.
 */
export const startHarnessSignIn = (harness: string) =>
  call((c) => c.readiness.signIn({ params: { harness } }), write(HarnessSignIn, SIGN_IN_ASKED));

/** How often a sign-in is read in each word it stands in: every 2 seconds while one waits, never else. */
const SIGN_IN_READ_EVERY_MS: Readonly<Record<SignInStateWord, number | false>> = {
  none: false,
  waiting: 2_000,
  connected: false,
  expired: false,
  failed: false,
};

/**
 * `harness`'s sign-in as the server holds it, read every 2 seconds while it waits and no more once it ends.
 * @param harness The harness's name.
 */
export const harnessSignInQuery = (harness: string) =>
  queryOptions({
    queryKey: ['readiness', 'sign-ins', harness],
    queryFn: () => call((c) => c.readiness.signInState({ params: { harness } }), read(HarnessSignIn)),
    refetchInterval: (query) => (query.state.data ? SIGN_IN_READ_EVERY_MS[query.state.data.state] : false),
  });

/**
 * The one-time code the person pasted back, handed to the waiting sign-in: resolves with its state, connected or failed. Rejects with
 * a `WriteRefusal` saying what the paste was where it is no code, never its text.
 * @param harness The harness's name.
 * @param code What the person pasted.
 */
export const sendHarnessSignInCode = (harness: string, code: string) =>
  call(
    (c) => c.readiness.signInCode({ params: { harness }, payload: { code } satisfies HarnessSignInCode }),
    write(HarnessSignIn, SIGN_IN_ASKED),
  );

/**
 * Cancel `harness`'s waiting sign-in: its state then reads none.
 * @param harness The harness's name.
 */
export const cancelHarnessSignIn = (harness: string) =>
  call((c) => c.readiness.signInCancel({ params: { harness } }), write(HarnessSignIn, SIGN_IN_ASKED));
