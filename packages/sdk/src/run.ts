/** What a program's bundle runs: `run(program)`, its last line, which the build writes. No author imports this entry. */
import { CLOCK } from './clock.ts';
import { declarationOf } from './declaration.ts';
import { type Said, saidOf } from './program.ts';
import { attached, type Running, servingShared } from './serving.ts';

/** How long a stopped program waits for the hooks at work. */
const STOP_MS = 5_000;

/** What Nemia gives every program's process, each with what it is for. */
const GIVEN = { NEMIA_SERVER: "the api's address", WF_SESSION_TOKEN: "the program's token" } as const;

/** What it gives a program of one factory besides. */
const ONE = { WF_FACTORY: "the factory's name", STATE_DIRECTORY: "the program's state folder" } as const;

/** Prints one line where a program's log is read. */
const log = (line: string) => void process.stderr.write(`${line}\n`);

/** What the process was not given of `names`, in words. */
const lacking = (names: Readonly<Record<string, string>>) =>
  Object.entries(names)
    .filter(([name]) => !process.env[name]?.trim())
    .map(([name, what]) => `${name} (${what})`);

/** Runs the program until it is stopped, or answers that what Nemia gives a program is not there. */
const serve = async (said: Said) => {
  const { NEMIA_SERVER: server = '', WF_SESSION_TOKEN: token = '', RUNTIME_DIRECTORY: dir = '' } = process.env;
  const missing = lacking(dir.trim() === '' ? { ...GIVEN, ...ONE } : GIVEN);
  if (missing.length > 0) {
    log(
      `${said.name}: not started: no ${missing.join(', ')}. Nemia sets each for a program of a factory: declare the program in a template or an add-on, and start it with the factory`,
    );
    return 1;
  }
  const stopped = new AbortController();
  for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => stopped.abort());
  const { signal } = stopped;
  const running = { said, server, token, clock: CLOCK, log, signal } satisfies Running;
  const { WF_FACTORY: name = '', STATE_DIRECTORY: stateDirectory = '' } = process.env;
  const ended = dir.trim() === '' ? attached(running, { name, stateDirectory }, log).ended : servingShared(running, dir);
  const late = new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true })).then(() =>
    CLOCK.sleep(STOP_MS, new AbortController().signal),
  );
  await Promise.race([ended, late]);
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
