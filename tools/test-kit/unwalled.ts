/**
 * A test's machine cannot wall its sessions, on any host: a test's stand-in harness writes its files in the test's own scratch, which a
 * walled session cannot reach. The seat (`seat.ts`) puts `UNWALLED` first on PATH: its `bwrap` makes no wall, and
 * its `true` fails for the runtime's probe of macOS's Seatbelt, whose program has one path and no stand-in. So the probe reads the wall
 * missing, as on a machine that lacks it, and that `true` can only take a wall away. On such a machine a session starts
 * only on a person's word, so a test whose store runs sessions on the real engine writes it there, `allowBare`: the product has no other
 * way.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The folder of the stand-in programs that make no wall. */
export const UNWALLED = path.join(import.meta.dirname, 'unwalled');

/** `PATH` with the machine's own wall back: what a test of the real wall runs under. */
export const pathWithWall = (env: string = process.env.PATH ?? '') =>
  env
    .split(path.delimiter)
    .filter((entry) => entry !== UNWALLED)
    .join(path.delimiter);

/**
 * The store `home` given a person's word that its sessions run bare, as `nemia bare allow` writes it; the same folder back.
 * @param home The store's root, made where it is not there.
 */
export const allowBare = (home: string) => {
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(path.join(home, 'bare.json'), `${JSON.stringify({ at: '2026-12-01T00:00:00.000Z', by: 'a test' })}\n`);
  return home;
};
