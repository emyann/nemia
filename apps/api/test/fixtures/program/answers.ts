/**
 * The program `test/program-sdk.boundary.test.ts` builds and runs in a factory: it does a duty, answers a condition with the setting it is
 * handed, and keeps a line for each event it hears.
 */
import fs from 'node:fs';
import path from 'node:path';
import { program } from '@nemia/sdk';

const answers = program({
  name: 'answers',
  description: 'Answers a condition and a duty, and hears each run that started.',
  settings: { tone: 'string' },
});

answers.condition('checked', { states: ['Running', 'Passed'] }, ({ settings, was }) =>
  was.status === null
    ? { status: 'Unknown', reason: 'Running', again: 1 }
    : { status: 'True', reason: 'Passed', message: `checked in a ${settings.tone} tone` },
);

answers.duty('ready', { phase: 'setup' }, () => ({ status: 'True' }));

answers.on('RunStarted', { workflow: 'hold' }, ({ event }) =>
  fs.appendFileSync(path.join(process.env.STATE_DIRECTORY ?? '', 'heard'), `${event.run}\n`),
);

export default answers;
