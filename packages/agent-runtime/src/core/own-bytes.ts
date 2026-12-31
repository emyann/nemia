/**
 * A read of a file a session can write: what stands at the path is the session's doing, so no link is followed out of the folder it was
 * given, and no FIFO is waited on, which would hold the engine.
 */
import fs from 'node:fs';

/** What an open answers of a path that holds no file of its own: nothing there, a link, or a socket. */
const NONE_OWN = ['ENOENT', 'ELOOP', 'ENXIO', 'EOPNOTSUPP'];

/**
 * The regular file at `file` opened to read, or undefined for anything else there. Opened without blocking, so a FIFO a session left there
 * never holds the engine.
 */
const regularOpened = (file: string, flags: number) => {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | flags);
  try {
    if (fs.fstatSync(fd).isFile()) return fd;
  } catch (err) {
    fs.closeSync(fd);
    throw err;
  }
  fs.closeSync(fd);
  return undefined;
};

/**
 * The bytes of the regular file at `file`, or undefined for anything else there. Opened without blocking, so a FIFO a session left there
 * never holds the engine.
 * @param file The file to read.
 * @param flags The open's own flags besides, as `fs.constants` names them.
 */
export const regularBytes = (file: string, flags = 0) => {
  const fd = regularOpened(file, flags);
  if (fd === undefined) return undefined;
  try {
    return fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
};

/**
 * The file `file` itself opened to read from any offset, in a folder sessions can write, or undefined where there is none or it is no
 * regular file: a link is never followed, and a FIFO or a socket never waited on. The caller closes it. Throws for a file that is there and
 * cannot be opened.
 * @param file The file to open.
 */
export const ownOpened = (file: string) => {
  try {
    return regularOpened(file, fs.constants.O_NOFOLLOW);
  } catch (err) {
    if (NONE_OWN.includes((err as NodeJS.ErrnoException).code ?? '')) return undefined;
    throw err;
  }
};

/**
 * The bytes of the file `file` itself, in a folder sessions can write, or null where there is none or it is no regular file, as `ownOpened`
 * opens it. Throws for a file that is there and cannot be read.
 * @param file The file to read.
 */
export const ownBytesOf = (file: string) => {
  const fd = ownOpened(file);
  if (fd === undefined) return null;
  try {
    return fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
};

/** What is at `at` itself, no link followed: undefined where nothing is, and where a session took the modes off a folder on the way. */
const itself = (at: string) => {
  try {
    return fs.lstatSync(at, { throwIfNoEntry: false });
  } catch {
    return undefined;
  }
};

/**
 * Whether `dir` is a folder itself, a link to one being none, and so is one that cannot be asked about.
 * @param dir The path asked about.
 */
export const isFolder = (dir: string) => itself(dir)?.isDirectory() === true;

/**
 * Whether `file` is a regular file itself, a link to one being none, and so is one that cannot be asked about.
 * @param file The path asked about.
 */
export const isOwnFile = (file: string) => itself(file)?.isFile() === true;

/**
 * The names in `dir`, none where it is not there or cannot be listed.
 * @param dir The folder listed.
 */
export const namesIn = (dir: string) => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};
