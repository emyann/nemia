/** What a program's bundle runs: `run(program)`, its last line, which the build writes. No author imports this entry. */
import manifest from '../package.json' with { type: 'json' };
import { answering } from './answering.ts';
import { apiOf } from './api.ts';
import { CLOCK } from './clock.ts';
import { declarationOf } from './declaration.ts';
import { hearing } from './hearing.ts';
import { type Said, saidOf } from './program.ts';
import type { Working } from './working.ts';

/** How long a stopped program waits for the hooks at work. */
const STOP_MS = 5_000;

/** What Nemia gives a program's process, each with what it is for. */
const GIVEN = {
  NEMIA_SERVER: "the api's address",
  WF_FACTORY: "the factory's name",
  WF_SESSION_TOKEN: "the program's token",
  STATE_DIRECTORY: "the program's state folder",
} as const;

/** Prints one line where a program's log is read. */
const log = (line: string) => void process.stderr.write(`${line}\n`);

/** Runs the program until it is stopped, or answers that what Nemia gives a program is not there. */
const serve = async (said: Said) => {
  const missing = Object.entries(GIVEN).filter(([name]) => !process.env[name]?.trim());
  if (missing.length > 0) {
    const names = missing.map(([name, what]) => `${name} (${what})`).join(', ');
    log(
      `${said.name}: not started: no ${names}. Nemia sets each for a program of a factory, from Nemia ${manifest.version} on: declare the program in a template or an add-on, and start it with the factory`,
    );
    return 1;
  }
  const { NEMIA_SERVER: server = '', WF_FACTORY: factory = '', WF_SESSION_TOKEN: token = '', STATE_DIRECTORY: dir = '' } = process.env;
  const stopped = new AbortController();
  for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => stopped.abort());
  const { signal } = stopped;
  const api = apiOf({ server, factory, token, signal });
  const working = { said, factory, api, clock: CLOCK, log, signal, atWork: new Set() } satisfies Working;
  await Promise.all([
    ...(said.conditions.length + said.duties.length === 0 ? [] : [answering(working)]),
    ...(said.events.length === 0 ? [] : [hearing(working, dir)]),
  ]);
  await Promise.race([Promise.allSettled(working.atWork), CLOCK.sleep(STOP_MS, new AbortController().signal)]);
  return 0;
};

/**
 * Runs a program as Nemia starts it, until it is stopped; asked `--describe`, prints its document as JSON instead and ends.
 * @param program What the author's file exports as its default.
 */
export const run = async (program: unknown) => {
  const said = saidOf(program);
  if (said === undefined) {
    log('the file exports no program as its default: end it with `export default <the program>`');
    process.exit(1);
  }
  if (process.argv.includes('--describe')) {
    process.stdout.write(`${JSON.stringify({ document: declarationOf(said), settings: said.settings })}\n`);
    return;
  }
  process.exit(await serve(said));
};
