/**
 * What the release's tools share: the refusal they exit 1 with, a bounded command, and a download refused unless its sha256 is the one
 * pinned (`node.json`, `bwrap.json`). The repository's own, never shipped as code a package runs; it imports nothing installed.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';

/** The bound on one command or download: `npm ci` on a cold runner is the slowest. */
const CALL_MS = 20 * 60_000;

/** A refusal: its message says what to do, and the tool exits 1 with it. */
export class Refusal extends Error {}

/**
 * The sha256 of a file, in hex.
 * @param file The file read.
 */
export const sha256Of = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/**
 * Runs `command`, inheriting the output, and refuses on a non-zero exit, naming the command.
 * @param command The program.
 * @param args Its arguments.
 * @param cwd The folder it runs in.
 */
export const run = (command: string, args: string[], cwd: string) => {
  const ran = spawnSync(command, args, { cwd, stdio: 'inherit', timeout: CALL_MS });
  if (ran.status !== 0)
    throw new Refusal(
      `${command} ${args.join(' ')} failed in ${cwd} (${ran.error?.message ?? `exit ${String(ran.status)}`}): fix it and run again`,
    );
};

/** A pinned download that changed or never came: the sha256 it is held to, and the one received, undefined where nothing was. */
export class Unpinned extends Refusal {
  readonly expected: string;
  readonly received: string | undefined;
  constructor(what: string, expected: string, received: string | undefined, next: string) {
    super(`${what}: expected sha256 ${expected}, received ${received ?? 'none'}. ${next}`);
    this.expected = expected;
    this.received = received;
  }
}

/** What a download is held to: its address, the sha256 pinned for it, and the file of this folder that pins it. */
export type Pinned = { url: string; sha256: string; pin: string };

/**
 * Downloads a pinned file, and refuses one that does not come or whose sha256 is another, naming the sum expected and the one received.
 * @param pinned The address, the sum it is held to and the file that pins it.
 * @param file Where the download is written.
 */
export const fetched = async ({ url, sha256, pin }: Pinned, file: string) => {
  const absent = (why: string) =>
    new Unpinned(`${url} ${why}`, sha256, undefined, `Run again, or check the address in tools/release/${pin}`);
  const body = await fetch(url, { signal: AbortSignal.timeout(CALL_MS) })
    .then(async (answer) => {
      if (!answer.ok) throw absent(`answered ${answer.status}`);
      return Buffer.from(await answer.arrayBuffer());
    })
    .catch((error: unknown) => {
      throw error instanceof Refusal ? error : absent(`did not download (${String(error)})`);
    });
  fs.writeFileSync(file, body);
  const got = sha256Of(file);
  if (got !== sha256)
    throw new Unpinned(`${url} changed`, sha256, got, `Move the pin in tools/release/${pin} only to a sum its publisher gives`);
  return file;
};
