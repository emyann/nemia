/**
 * A running program's factories. A program of one factory serves that one until it is stopped; a shared one serves those its folder
 * names (`factories.json`), each as if it had a process of its own: its own place in the events, its own hooks at work, its own log and
 * its own end, so one that fails, or hangs, holds up no other. Whatever woke it, what is started and what is left is worked out from the
 * file as it stands (`servingDue`), and what the program works for is written beside it (`serving.json`) before a factory is started,
 * and once the last hook of one it left has ended.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { ProgramFactories, ProgramServing } from 'objects';
import type { ServingDueOf } from '../contracts/serving.contract.ts';
import { answering } from './answering.ts';
import { apiOf } from './api.ts';
import type { Clock } from './clock.ts';
import { hearing } from './hearing.ts';
import type { Said } from './program.ts';
import { messageOf, REOPEN_MS, type Working } from './working.ts';

/** How often the factories to serve are read again, whatever the folder's watch said. */
const BACKSTOP_MS = 2_000;

/** The most characters of a line of a shared program's log: a longer one is cut, so each piece says which factory it is about. */
const LINE_MOST = 60_000;

/** A program that runs, before any factory of it. */
export type Running = {
  readonly said: Said;
  /** The api's address. */
  readonly server: string;
  /** The program's token. */
  readonly token: string;
  readonly clock: Clock;
  /** Prints one line. */
  readonly log: (line: string) => void;
  /** Aborted when the program is stopped. */
  readonly signal: AbortSignal;
};

/** A factory the program is to serve. */
type Factory = ProgramFactories['factories'][number];

/**
 * Which factories to start serving, and which to leave: those named and not at work for, and those served and named no more. One left and
 * still ending its hooks is waited for, so a factory is never served twice at once.
 * @param named The factories the program is to serve now.
 * @param atWork Those it is at work for, one it left whose last hook has not ended included.
 * @public tsverify proves it by its contract.
 */
export const servingDue: ServingDueOf = (named, atWork) => ({
  start: named.filter((factory) => !atWork.some((one) => one.factory === factory)),
  leave: atWork.filter((one) => !one.leaving && !named.includes(one.factory)).map((one) => one.factory),
});

/** Prints each line of a message opened with the factory it is about, which that factory's log is read by. */
const aboutFactory = (log: Running['log'], factory: string) => (message: string) => {
  for (const line of message.split('\n'))
    for (let at = 0; at === 0 || at < line.length; at += LINE_MOST) log(`[factory/${factory}] ${line.slice(at, at + LINE_MOST)}`);
};

/** Waits until no hook is at work. */
const settled = async (atWork: Working['atWork']) => {
  while (atWork.size > 0) await Promise.allSettled(atWork);
};

/**
 * Serves one factory until the program is stopped or leaves it, and starts it again where it fails: `ended` once its last hook has.
 * @param running The program.
 * @param factory The factory, and the folder the program keeps its files in.
 * @param log Prints a line of the program's log about this factory.
 */
export const attached = (running: Running, factory: Factory, log: Running['log']) => {
  const { name, stateDirectory } = factory;
  const left = new AbortController();
  const signal = AbortSignal.any([running.signal, left.signal]);
  const { said, server, token, clock } = running;

  const once = async () => {
    const broken = new AbortController();
    const until = AbortSignal.any([signal, broken.signal]);
    const failed = (err: unknown) => {
      if (!until.aborted) log(`${said.name} failed: ${messageOf(err)}: it starts again`);
      broken.abort();
    };
    const api = apiOf({ server, factory: name, token, signal: until });
    const working = { said, factory: name, stateDirectory, api, clock, log, failed, signal: until, atWork: new Set() } satisfies Working;
    await Promise.all([
      ...(said.conditions.length + said.duties.length === 0 ? [] : [answering(working).catch(failed)]),
      ...(said.events.length === 0 ? [] : [hearing(working).catch(failed)]),
    ]);
    await settled(working.atWork);
  };

  const served = async () => {
    while (!signal.aborted) {
      await once();
      await clock.sleep(REOPEN_MS, signal);
    }
  };
  return { ended: served(), leave: () => left.abort() };
};

/** `text` written whole onto `file`, where it does not hold it already. */
const writtenWhole = (file: string, text: string) => {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return;
  const hidden = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}`);
  fs.writeFileSync(hidden, text);
  fs.renameSync(hidden, file);
};

/** Calls `wake` on each change in the folder `dir` until `signal` aborts, and never where the machine gives no watch of it. */
const watched = (dir: string, signal: AbortSignal, wake: () => void) => {
  try {
    fs.watch(dir, { signal }, wake).on('error', () => {});
  } catch {
    return;
  }
};

/**
 * Serves the factories the folder `dir` names, as it names them, until the program is stopped and every hook has ended.
 * @param running The program.
 * @param dir The folder Nemia hands a shared program (`RUNTIME_DIRECTORY`).
 */
export const servingShared = async (running: Running, dir: string) => {
  const { clock, log, signal } = running;
  const atWork = new Map<string, { leaving: boolean; readonly leave: () => void }>();
  const ends = new Set<Promise<void>>();
  let observedGeneration = 0;
  let wake = () => {};
  let unread: string | undefined;

  const say = () => {
    const serving = { observedGeneration, factories: [...atWork.keys()] } satisfies ProgramServing;
    writtenWhole(path.join(dir, 'serving.json'), `${JSON.stringify(serving)}\n`);
  };

  const begin = (factory: Factory) => {
    const { ended, leave } = attached(running, factory, aboutFactory(log, factory.name));
    atWork.set(factory.name, { leaving: false, leave });
    const end = ended.then(() => {
      ends.delete(end);
      atWork.delete(factory.name);
      wake();
    });
    ends.add(end);
  };

  const pass = () => {
    const told = JSON.parse(fs.readFileSync(path.join(dir, 'factories.json'), 'utf8')) as ProgramFactories;
    const due = servingDue(
      told.factories.map(({ name }) => name),
      [...atWork].map(([factory, { leaving }]) => ({ factory, leaving })),
    );
    for (const [name, one] of atWork)
      if (due.leave.includes(name)) {
        one.leaving = true;
        one.leave();
      }
    observedGeneration = told.generation;
    const starting = told.factories.filter(({ name }) => due.start.includes(name));
    for (const { name } of starting) atWork.set(name, { leaving: false, leave: () => {} });
    try {
      say();
    } catch (err) {
      for (const { name } of starting) atWork.delete(name);
      throw err;
    }
    for (const factory of starting) begin(factory);
  };

  watched(dir, signal, () => wake());
  while (!signal.aborted) {
    const woken = new AbortController();
    wake = () => woken.abort();
    try {
      pass();
      unread = undefined;
    } catch (err) {
      const why = messageOf(err);
      if (why !== unread) log(`the factories to serve could not be read (${why}): trying again`);
      unread = why;
    }
    await clock.sleep(BACKSTOP_MS, AbortSignal.any([signal, woken.signal]));
  }
  await Promise.all(ends);
};
