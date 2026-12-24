/**
 * A read of a file a session can write: what stands at the path is the session's doing, so no link is followed out of the folder it was
 * given, and no FIFO is waited on, which would hold the engine.
 */
import fs from 'node:fs';

/**
 * The bytes of the regular file at `file`, or undefined for anything else there. Opened without blocking, so a FIFO a session left there
 * never holds the engine.
 * @param file The file to read.
 * @param flags The open's own flags besides, as `fs.constants` names them.
 */
export const regularBytes = (file: string, flags = 0) => {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | flags);
  try {
    return fs.fstatSync(fd).isFile() ? fs.readFileSync(fd) : undefined;
  } finally {
    fs.closeSync(fd);
  }
};

/**
 * The bytes of the file `file` itself, in a folder sessions can write, or null where there is none or it is no regular file: a link is
 * never followed, and a FIFO or a socket never waited on. Throws for a file that is there and cannot be read.
 * @param file The file to read.
 */
export const ownBytesOf = (file: string) => {
  try {
    return regularBytes(file, fs.constants.O_NOFOLLOW) ?? null;
  } catch (err) {
    if (['ENOENT', 'ELOOP', 'ENXIO'].includes((err as NodeJS.ErrnoException).code ?? '')) return null;
    throw err;
  }
};
