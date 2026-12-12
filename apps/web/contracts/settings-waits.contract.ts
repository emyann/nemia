/**
 * What waits on the person in a factory, as the banner above its settings' tabs lists it (apps/web, src/lib/factorySettings.ts,
 * `waitsOf`): the factory's own file that does not read, its rules file that does not read, an upgrade whose conflicts wait on a choice, a
 * program that is Down, and a place a harness does not trust. Each is listed exactly when it holds, once, and in the order of what it
 * stops: a file that does not read stops the factory, rules that do not read stop every run, an upgrade waits whole, a program stops
 * what waits on its conditions, and an untrusted place only withholds its own settings.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A thing that waits on the person, by the word the banner's row is marked with. */
export type SettingsWait = 'error' | 'rules' | 'conflicts' | 'down' | 'untrusted';

/**
 * What the banner reads: whether the factory's file does not read (`error`), whether its rules file does not read (`rulesRefused`), how
 * many conflicts of a waiting upgrade have no choice yet, how many of its programs are Down, and how many of its places are not trusted.
 */
export type SettingsWaitsRead = { error: boolean; rulesRefused: boolean; conflicts: number; down: number; untrusted: number };

/** Where each wait stands in the banner: what stops the most first. */
const PLACE: Record<SettingsWait, number> = { error: 0, rules: 1, conflicts: 2, down: 3, untrusted: 4 };

/** Whether `wait` holds of what was read. */
const holds = (read: SettingsWaitsRead, wait: SettingsWait) =>
  wait === 'error'
    ? read.error
    : wait === 'rules'
      ? read.rulesRefused
      : wait === 'conflicts'
        ? read.conflicts > 0
        : wait === 'down'
          ? read.down > 0
          : read.untrusted > 0;

/** Whether `waits` lists `wait` exactly when it holds of `read`. */
const listedExactlyWhenItHolds = (read: SettingsWaitsRead, waits: readonly SettingsWait[], wait: SettingsWait) =>
  waits.includes(wait) === holds(read, wait);

const waitsOfSpec = spec<(read: SettingsWaitsRead) => readonly SettingsWait[]>({
  requires: ({ input: [read] }) =>
    Number.isInteger(read.conflicts) &&
    read.conflicts >= 0 &&
    Number.isInteger(read.down) &&
    read.down >= 0 &&
    Number.isInteger(read.untrusted) &&
    read.untrusted >= 0,
  ensures: {
    fileThatDoesNotRead: {
      description: "The factory's own file that does not read is listed exactly when it does not",
      condition: ({ input: [read], output }) => listedExactlyWhenItHolds(read, output, 'error'),
    },
    rulesThatDoNotRead: {
      description: 'Its rules file that does not read is listed exactly when it does not',
      condition: ({ input: [read], output }) => listedExactlyWhenItHolds(read, output, 'rules'),
    },
    conflictsWaiting: {
      description: 'An upgrade is listed exactly when one of its conflicts has no choice yet',
      condition: ({ input: [read], output }) => listedExactlyWhenItHolds(read, output, 'conflicts'),
    },
    programDown: {
      description: 'A program Down is listed exactly when one is',
      condition: ({ input: [read], output }) => listedExactlyWhenItHolds(read, output, 'down'),
    },
    placeUntrusted: {
      description: 'An untrusted place is listed exactly when one is not trusted',
      condition: ({ input: [read], output }) => listedExactlyWhenItHolds(read, output, 'untrusted'),
    },
    whatStopsMostFirst: {
      description: 'Each wait is listed once, what stops the most first',
      condition: ({ output }) => output.every((wait, i) => i === 0 || PLACE[output.at(i - 1) ?? 'error'] < PLACE[wait]),
    },
  },
});
export type WaitsOf = Implementation<typeof waitsOfSpec>;
