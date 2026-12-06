/**
 * The wake: the one line a detached worker sends on the engine's socket once it has written its run's end, and what the engine reads
 * of it. It imports Node's built-ins alone, since the worker is dependency-free. A wake only says which task the next pass has an end
 * to take: the run file stays the record.
 */
import net from 'node:net';
import path from 'node:path';
import type { TaskOfWake } from '../../../contracts/wake.contract.ts';

/** How long a worker waits on its send, in milliseconds: its end is on disk by then, so a listener that never reads costs no more. */
export const WAKE_MS = 500;

/** What every session name begins with: the engine's join key (`nameFor`), `ae/<task id>/<attempt>`. */
const PREFIX = 'ae/';

const isAttemptNumber = (text: string) => text.length > 0 && !text.includes('/');

const restOf = (line: string) => line.slice(PREFIX.length);
const taskPart = (line: string) => restOf(line).slice(0, restOf(line).indexOf('/'));
const attemptPart = (line: string) => restOf(line).slice(restOf(line).indexOf('/')).slice(1);
const isSessionName = (line: string) => line.startsWith(PREFIX) && restOf(line).indexOf('/') > 0 && isAttemptNumber(attemptPart(line));

/**
 * Where the engine under `root` listens for a session's end.
 * @param root The engine's store root (`AE_ROOT`).
 */
export const wakeSocketOf = (root: string) => path.join(root, 'wake.sock');

/**
 * The task a line read off the socket names: the session name's task, and none for any line that is not a session name.
 * @param line One line a connection sent, without its newline.
 */
export const taskOfWake: TaskOfWake = (line) => (isSessionName(line) ? taskPart(line) : undefined);

/**
 * Sends `name`, a session's name, as one line on `socket`, and resolves once it is written, refused, or `WAKE_MS` has passed. Never
 * rejects: a message with nobody to hear it is dropped, and the next look finds the end.
 * @param socket The engine's socket (`wakeSocketOf`).
 * @param name The session's name, as the engine names it.
 */
export const sendWake = (socket: string, name: string) =>
  new Promise<void>((resolve) => {
    const client = net.createConnection(socket);
    const timer = setTimeout(() => client.destroy(), WAKE_MS);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    client.on('error', () => client.destroy());
    client.on('close', done);
    client.on('connect', () => client.end(`${name}\n`));
  });
