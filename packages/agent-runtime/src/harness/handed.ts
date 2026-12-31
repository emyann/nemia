/**
 * The copy of a harness's sign-in the host hands to walled sessions, kept fresh, whatever the harness. A harness keeps its sign-ins in a
 * file of its own, refresh tokens included, which no walled session is granted; the host copies out what one session may read (`Copy`),
 * and has the harness itself, run outside the wall on that file, refresh what is due (`Handing`). How a harness's file is read and how it
 * is asked are the harness's own: `claude/handed.ts`, `codex/handed.ts`.
 *
 * Each copy is alone in a folder of its own, granted to read: a file the host renames into a granted folder is seen by a running session,
 * so a copy is removed and its folder never. A copy only follows the harness's file, and everything is worked out from what is on disk, so
 * a restart loses nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { HandedStepOf } from '../../contracts/handed.contract.ts';
import { replaceFile } from '../core/replace.ts';
import { REFRESH_MARGIN_MS } from './mcp-token.ts';

/**
 * What the host does with the copy of a sign-in it hands to walled sessions (`contracts/handed.contract.ts`).
 * @param kept The sign-in as the harness's own file holds it, null for none.
 * @param handed Whether a copy is there.
 * @param now The time, in milliseconds since the epoch.
 * @param marginMs How long before its expiry a sign-in is due a refresh.
 * @public
 */
export const handedStepOf: HandedStepOf = (kept, handed, now, marginMs) => {
  if (kept === null) return handed ? 'remove' : 'keep';
  if (kept.refreshable && kept.expiresAt !== null && now >= kept.expiresAt - marginMs) return 'refresh';
  return kept.agrees ? 'keep' : 'write';
};

/** How long one refresh by a harness may take before it is given up on, in milliseconds. */
export const RENEW_MS = 20_000;

/**
 * One copy: its `file`, the sign-in it copies as `stored`, the harness's file read, holds it, and the text the copy says it in, which
 * marks a refresh under way until `refreshingUntil` where a reader waits on one.
 */
export type Copy<Stored> = {
  readonly file: string;
  readonly kept: (stored: Stored) => { readonly expiresAt: number | null; readonly refreshable: boolean } | undefined;
  readonly text: (stored: Stored, refreshingUntil?: number) => string;
};

/**
 * One copy, how the harness's file it follows is read (`stored`, which may wait for one being written), how the harness is asked for a
 * refresh (`ask`, ended by its signal), and how long that may take, in milliseconds, `RENEW_MS` where absent.
 */
export type Handing<Stored> = {
  readonly copy: Copy<Stored>;
  readonly stored: () => Stored | Promise<Stored>;
  readonly ask: (stop: AbortSignal) => Promise<unknown>;
  readonly withinMs?: number | undefined;
};

/**
 * The folder the path `parts` names, made for its owner alone where it is not there.
 * @param parts The folder's path, by its parts.
 */
export const folderMade = (...parts: readonly string[]) => {
  const folder = path.join(...parts);
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  return folder;
};

/** The refreshes under way in this process, by the copy's file: each asked once, however many need it. */
const renewing = new Map<string, { readonly until: number; readonly done: Promise<void> }>();

/** The text of `file`, undefined where there is none. */
const textOf = (file: string) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
};

/** What `copy` needs, given what the harness's file holds. A mark of a refresh under way here is no difference. */
const stepOf = <Stored>(copy: Copy<Stored>, stored: Stored, now: number, refreshable: boolean) => {
  const kept = copy.kept(stored);
  const said = textOf(copy.file);
  const until = renewing.get(copy.file)?.until;
  const agrees = kept !== undefined && (said === copy.text(stored) || (until !== undefined && said === copy.text(stored, until)));
  const asked = kept === undefined ? null : { expiresAt: kept.expiresAt, refreshable: refreshable && kept.refreshable, agrees };
  return handedStepOf(asked, said !== undefined, Math.round(now), REFRESH_MARGIN_MS);
};

/**
 * `copy` made to say what the harness's file holds, with no refresh asked; its folder is there already, and stays.
 * @param copy The copy.
 * @param stored The harness's file, read.
 */
export const synced = <Stored>(copy: Copy<Stored>, stored: Stored) => {
  const need = stepOf(copy, stored, Date.now(), false);
  if (need === 'write') replaceFile(copy.file, copy.text(stored), { mode: 0o600 });
  if (need === 'remove') fs.rmSync(copy.file, { force: true });
};

/** `ask` waited for at most `ms`, then told to stop; how it ended is not told, since the file says it. */
const bounded = async (ask: (stop: AbortSignal) => Promise<unknown>, ms: number) => {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  await Promise.race([ask(stop.signal).catch(() => undefined), late]);
  clearTimeout(timer);
  stop.abort();
};

/**
 * The sign-in of a copy refreshed by its harness, then copied again as the file says, whether or not it could be. The copy is marked
 * meanwhile, since the provider may end the old token first. Two that need it wait on one ask.
 */
const renewed = <Stored>({ copy, stored, ask, withinMs: ms = RENEW_MS }: Handing<Stored>) => {
  const running = renewing.get(copy.file);
  if (running !== undefined) return running.done;
  const until = Date.now() + ms;
  const run = async () => {
    try {
      const now = await stored();
      if (copy.kept(now) !== undefined) replaceFile(copy.file, copy.text(now, until), { mode: 0o600 });
      await bounded(ask, ms);
    } finally {
      const after = await stored();
      renewing.delete(copy.file);
      synced(copy, after);
    }
  };
  const done = Promise.resolve().then(run);
  renewing.set(copy.file, { until, done });
  return done;
};

/**
 * The copy of `handing` brought up to date, its sign-in refreshed first where due.
 * @param handing The copy and how its sign-in is refreshed.
 */
export const settled = async <Stored>(handing: Handing<Stored>) => {
  const stored = await handing.stored();
  if (stepOf(handing.copy, stored, Date.now(), true) === 'refresh') return renewed(handing);
  synced(handing.copy, stored);
};

/**
 * How long until `copy` needs the host, none where it does now, null where it never will by the clock.
 * @param copy The copy.
 * @param stored The harness's file, read.
 * @param now The time, in milliseconds since the epoch.
 */
export const leftMsOf = <Stored>(copy: Copy<Stored>, stored: Stored, now: number) => {
  if (stepOf(copy, stored, now, true) !== 'keep') return 0;
  const kept = copy.kept(stored);
  if (kept === undefined || !kept.refreshable || kept.expiresAt === null) return null;
  return kept.expiresAt - REFRESH_MARGIN_MS - Math.round(now);
};

/** A harness's own sign-in file, and what follows it: the folder it is in, its name, the folder a copy of it is handed in, and the sync. */
export type Watched = {
  readonly folder: () => string;
  readonly file: string;
  readonly handedIn: string;
  readonly sync: () => void;
};

/**
 * A watch of a harness's own sign-in file for the scope's life, which syncs the copies as the file is replaced: the person's own harness
 * may refresh a token and so end the one a session reads. The effect given back starts it, once, when a session has been handed a copy.
 * The tick is the backstop, so a watch that cannot be made is logged and left, and one that failed is started again by the next.
 * @param at The file watched and what follows it.
 */
export const signInWatch = (at: Watched) =>
  Effect.map(
    Effect.acquireRelease(
      Effect.sync(() => ({ state: 'none' as 'none' | 'watching' | 'left', close: () => {} })),
      (watch) => Effect.sync(() => watch.close()),
    ),
    (watch) =>
      Effect.suspend(() => {
        const folder = at.folder();
        if (watch.state !== 'none' || !fs.existsSync(at.handedIn) || !fs.existsSync(folder)) return Effect.void;
        return Effect.try(() => {
          const watcher = fs.watch(folder, { persistent: false }, (_, file) => {
            if (file !== at.file) return;
            try {
              at.sync();
            } catch {
              return;
            }
          });
          watcher.on('error', () => {
            watcher.close();
            watch.state = 'none';
          });
          watch.close = () => watcher.close();
          watch.state = 'watching';
        }).pipe(
          Effect.catch((e) => {
            watch.state = 'left';
            return Effect.logWarning(`${folder} is not watched, so a sign-in changed there reaches walled sessions at the next tick`, e);
          }),
        );
      }),
  );
