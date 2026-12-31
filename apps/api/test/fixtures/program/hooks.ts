/**
 * The hooks of the programs `test/program-sdk.boundary.test.ts` builds and runs: a duty done, a condition answered with the setting it is
 * handed, and a line kept for each event heard, in the factory's state folder and in its log.
 */
import fs from 'node:fs';
import path from 'node:path';
import { program } from '@nemia/sdk';

/**
 * The program `answers`.
 * @param shared Whether factories share it.
 */
export const answering = (shared: boolean) => {
  const answers = program({
    name: 'answers',
    description: 'Answers a condition and a duty, and hears each run that started.',
    shared,
    settings: { tone: 'string' },
  });

  answers.condition('checked', { states: ['Running', 'Passed'] }, ({ settings, was }) =>
    was.status === null
      ? { status: 'Unknown', reason: 'Running', again: 1 }
      : { status: 'True', reason: 'Passed', message: `checked in a ${settings.tone} tone` },
  );

  answers.duty('ready', { phase: 'setup' }, () => ({ status: 'True' }));

  answers.on('RunStarted', { workflow: 'hold' }, ({ event, stateDirectory, log }) => {
    fs.appendFileSync(path.join(stateDirectory, 'heard'), `${event.run}\n`);
    log(`heard ${event.run}`);
  });

  return answers;
};
