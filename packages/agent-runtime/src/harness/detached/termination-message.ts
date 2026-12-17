/**
 * A command's termination message, read as the kubelet reads a container's `terminationMessagePath`: once, when its process exits.
 * Imports node's `fs` and the command harness's pure vocabulary (`../command/vocabulary.ts`, for the cap) alone, as the worker
 * (`bin/ae-worker.ts`) that reads it does.
 */
import fs from 'node:fs';
import { TERMINATION_MESSAGE_BYTES } from '../command/vocabulary.ts';

/**
 * The text of the file at `file`, its first `TERMINATION_MESSAGE_BYTES` bytes — or `undefined` where it is missing or no regular
 * file. Opened without blocking, so a FIFO left there never holds the worker.
 * @param file The command's `config.terminationMessagePath`, read once at its process's exit.
 */
export const terminationMessageAt = (file: string) => {
  let fd: number;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  } catch {
    return undefined;
  }
  try {
    if (!fs.fstatSync(fd).isFile()) return undefined;
    const buf = Buffer.alloc(TERMINATION_MESSAGE_BYTES);
    let got = 0;
    while (got < buf.length) {
      const n = fs.readSync(fd, buf, got, buf.length - got, got);
      if (n === 0) break;
      got += n;
    }
    return buf.subarray(0, got).toString('utf8');
  } catch {
    return undefined;
  } finally {
    fs.closeSync(fd);
  }
};
