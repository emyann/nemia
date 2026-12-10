/**
 * How sdlc's two programs, `land.ts` and `ci-watch.ts`, follow the factory's unfinished runs: one child of
 * `nemia get runs --watch`, the program's clock and the wait for the next pass (`pace.ts` decides when). The watch is narrowed to the
 * runs the passes read, so it holds on a store whose full list is past the api's answer bound; a run that finishes leaves it as a line
 * (DELETED). A line of the child says only that something moved: each pass reads the
 * runs afresh, so a missed or repeated line changes nothing a full pass does not set right within one backstop. It imports `pace.ts` and
 * Node's built-ins: the run freezes the carried folder whole.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { type PassKind, nextPass } from './pace.ts';

/** The least seconds from a pass's beginning to a woken pass's, so a burst of lines is one pass. */
export const FLOOR_SECONDS = 5;

/** The program's own clock in whole milliseconds, which a change of the system's time never moves. */
const tick = () => Math.round(performance.now());

/** The field selector of the runs the programs follow and pass over: the runs not finished, as argv, spelt once. */
export const UNFINISHED = ['--field-selector', 'status.state!=finished'] as const;

/** The scope of `nemia get runs` for the factory the program serves: its factory (`$WF_FACTORY`), else every one. */
export const runsScope = () => (process.env.WF_FACTORY ? ['-n', process.env.WF_FACTORY] : ['-A']);

/**
 * Passes at once, then forever: each pass woken by a line of the runs' watch, at least one floor after the last pass, or full, one
 * backstop after the last full one. The watch is of the unfinished runs, and is started before each wait where none runs, and again
 * after it ends.
 * @param tag What a line the program says on stderr starts with.
 * @param backstopSeconds The most seconds from one full pass's beginning to the next's.
 * @param pass One pass, of the kind that began it; it runs synchronously, and a line that comes while it runs wakes the next.
 */
export async function followRuns(tag: string, backstopSeconds: number, pass: (kind: PassKind) => void) {
  const clock = { fullAt: 0, passAt: 0, lined: false, backstop: Math.round(backstopSeconds * 1000), floor: FLOOR_SECONDS * 1000 };
  let child: ChildProcess | undefined;
  let onLine = () => {};
  const start = () => {
    if (child) return;
    const mine = spawn('nemia', ['get', 'runs', ...runsScope(), ...UNFINISHED, '--watch', '-o', 'name'], {
      stdio: ['ignore', 'pipe', 'inherit'],
      env: process.env,
    });
    child = mine;
    mine.stdout.on('data', () => {
      clock.lined = true;
      onLine();
    });
    const ended = (said: string) => {
      if (child !== mine) return;
      child = undefined;
      process.stderr.write(
        `${tag}: the watch of the runs ended (${said}): the passes go on every ${backstopSeconds} s, and it is started again after the next pass\n`,
      );
    };
    mine.on('exit', (code, signal) => ended(String(code ?? signal)));
    mine.on('error', (err) => ended(err.message));
  };
  process.on('exit', () => child?.kill());
  const begin = (kind: PassKind) => {
    const now = tick();
    clock.passAt = now;
    if (kind === 'full') clock.fullAt = now;
    clock.lined = false;
    pass(kind);
  };
  begin('full');
  for (;;) {
    start();
    const kind = await new Promise<PassKind>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const decide = () => {
        const next = nextPass(clock);
        clearTimeout(timer);
        timer = setTimeout(
          () => {
            onLine = () => {};
            resolve(next.kind);
          },
          Math.max(0, next.at - tick()),
        );
      };
      onLine = decide;
      decide();
    });
    begin(kind);
  }
}
