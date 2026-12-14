/**
 * The engine's side of the wake: a Unix socket under the store's root (`wakeSocketOf`) that the detached workers send a session's name
 * on once they have written its end, read as a stream of task ids. The socket opens only when the stream runs, and closes, its file
 * removed, when the stream ends. A message only wakes: the run file is the record.
 */
import { Cause, Effect, Queue, Stream } from 'effect';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { TaskId } from '../../core/model.ts';
import { EndedRefused } from './ended-refused.ts';
import { taskOfWake, wakeSocketOf } from './wake.ts';

/** Whether another process listens on `socket`: a connection that is refused or finds no file is nobody, and a file it leaves is stale. */
const listened = (socket: string) =>
  new Promise<boolean>((resolve) => {
    const probe = net.createConnection(socket);
    probe.on('connect', () => {
      probe.destroy();
      resolve(true);
    });
    probe.on('error', (e: NodeJS.ErrnoException) => {
      if (e.code === 'ECONNREFUSED') fs.rmSync(socket, { force: true });
      resolve(false);
    });
  });

/**
 * What to do about a socket that could not be listened on, by what the error was.
 * @param e The error `listen` raised.
 * @param socket The socket's path.
 */
const adviceOf = (e: NodeJS.ErrnoException, socket: string) => {
  if (e.code === 'EADDRINUSE') return `another process holds it: end that subscriber, or remove ${socket} if none runs`;
  if (e.code === 'ENOENT') return 'the store root does not exist: create it, or name one that does';
  if (e.code === 'EACCES') return `the folder cannot be written: give this user write access to ${path.dirname(socket)}`;
  if (e.code === 'EINVAL' || e.code === 'ENAMETOOLONG') return 'the path is too long for a Unix socket: use a shorter store root';
  return 'the look still finds every end; check the folder and the store root';
};

/**
 * The task ids sessions' workers wake the engine under `root` with, one for each line a worker sends, in the order they arrive. Fails with
 * `EndedRefused` when another process listens on the store's socket, or the socket cannot be listened on (a path of 108 bytes or more).
 * @param root The engine's store root, whose `wake.sock` is listened on.
 */
export const endedOf = (root: string) =>
  Stream.callback<TaskId, EndedRefused>(
    Effect.fn(function* (queue) {
      const socket = wakeSocketOf(root);
      const refused = (why: string) =>
        new EndedRefused({
          reason: 'NoSocket',
          message: `cannot listen for sessions' ends on ${socket} (${Buffer.byteLength(socket)} bytes): ${why}`,
        });
      if (yield* Effect.promise(() => listened(socket)))
        return yield* refused(
          'another process listens there, and one process subscribes per store: end it, or read ends with the look alone',
        );
      const server = net.createServer((connection) => {
        let held = '';
        const take = (line: string) => {
          const task = taskOfWake(line);
          if (task === undefined) return;
          try {
            Queue.offerUnsafe(queue, TaskId.read(task));
          } catch {}
        };
        connection.setEncoding('utf8');
        connection.on('error', () => connection.destroy());
        connection.on('data', (text: string) => {
          const lines = (held + text).split('\n');
          held = lines.pop() ?? '';
          for (const line of lines) take(line);
        });
        connection.on('end', () => {
          take(held);
          held = '';
        });
      });
      yield* Effect.acquireRelease(
        Effect.callback<void, EndedRefused>((resume) => {
          server.once('error', (e) => resume(Effect.fail(refused(`${e.message}: ${adviceOf(e, socket)}`))));
          server.listen(socket, () => {
            server.on('error', (e) => Queue.failCauseUnsafe(queue, Cause.fail(refused(e.message))));
            resume(Effect.void);
          });
        }),
        () =>
          Effect.sync(() => {
            server.close();
            fs.rmSync(socket, { force: true });
          }),
      );
    }),
  );
