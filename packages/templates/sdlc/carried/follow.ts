/**
 * How sdlc's two programs, `land.ts` and `ci-watch.ts`, follow the factory's unfinished runs: the api's watch of the runs list, opened
 * with `fetch` in the program's own process at `$NEMIA_SERVER` (the url of the api ticking the store, which the daemon puts in the
 * program's environment) with the program's session token, the program's clock and the wait for the next pass (`pace.ts` decides when).
 * The watch is narrowed to the runs the passes read, so it holds on a store whose full list is past the api's answer bound; a run that
 * finishes leaves it as a frame (DELETED). A frame says only that something moved (`wakes`: all but a BOOKMARK): each pass reads the
 * runs afresh, so a missed or repeated frame changes nothing a full pass does not set right within one backstop, and an api that
 * restarts is found again within one. Where `NEMIA_SERVER` is not set (a Nemia older than this template, or a daemon with no api), no
 * watch is opened, the passes go on every backstop, and the program says so once. It imports `pace.ts` and Node's built-ins: the run
 * freezes the carried folder whole.
 */
import { type PassKind, nextPass, wakes } from './pace.ts';

/** The least seconds from a pass's beginning to a woken pass's, so a burst of frames is one pass. */
export const FLOOR_SECONDS = 5;

/** The program's own clock in whole milliseconds, which a change of the system's time never moves. */
const tick = () => Math.round(performance.now());

/** The field selector of the runs the programs follow and pass over: the runs not finished, as argv, spelt once. */
export const UNFINISHED = ['--field-selector', 'status.state!=finished'] as const;

/** The scope of `nemia get runs` for the factory the program serves: its factory (`$WF_FACTORY`), else every one. */
export const runsScope = () => (process.env.WF_FACTORY ? ['-n', process.env.WF_FACTORY] : ['-A']);

/** The url of the runs' watch at `server`: the factory's runs (`$WF_FACTORY`), else every one's, the unfinished only. */
const watchUrl = (server: string) => {
  const base = server.replace(/\/+$/, '');
  const factory = process.env.WF_FACTORY;
  const path = factory ? `/api/namespaces/${encodeURIComponent(factory)}/runs` : '/api/runs';
  return `${base}${path}?watch=true&fieldSelector=${encodeURIComponent(UNFINISHED[1])}`;
};

/** The `type` of the frame a server-sent block's data holds, or undefined where it is no JSON object with a string `type`. */
const typeOf = (data: string) => {
  try {
    const type = (JSON.parse(data) as { type?: unknown } | null)?.type;
    return typeof type === 'string' ? type : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Passes at once, then forever: each pass woken by a frame of the runs' watch, at least one floor after the last pass, or full, one
 * backstop after the last full one. The watch is of the unfinished runs, and is opened before each wait where none is open, and again
 * after it ends.
 * @param tag What a line the program says on stderr starts with.
 * @param backstopSeconds The most seconds from one full pass's beginning to the next's.
 * @param pass One pass, of the kind that began it; it runs synchronously, and a frame that comes while it runs wakes the next.
 */
export async function followRuns(tag: string, backstopSeconds: number, pass: (kind: PassKind) => void) {
  const clock = { fullAt: 0, passAt: 0, lined: false, backstop: Math.round(backstopSeconds * 1000), floor: FLOOR_SECONDS * 1000 };
  let open: AbortController | undefined;
  let onLine = () => {};
  const server = process.env.NEMIA_SERVER?.trim();
  if (!server) {
    process.stderr.write(
      `${tag}: NEMIA_SERVER is not set (an older Nemia does not hand a program its api's url), so no watch of the runs is opened: the passes go on every ${backstopSeconds} s alone\n`,
    );
  }
  const start = () => {
    if (open || !server) return;
    const mine = new AbortController();
    open = mine;
    const ended = (said: string) => {
      if (open !== mine) return;
      open = undefined;
      process.stderr.write(
        `${tag}: the watch of the runs ended (${said}): the passes go on every ${backstopSeconds} s, and it is started again after the next pass\n`,
      );
    };
    const token = process.env.WF_SESSION_TOKEN;
    fetch(watchUrl(server), {
      headers: { accept: 'text/event-stream', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      signal: mine.signal,
    })
      .then(async (response) => {
        if (!response.ok || response.body === null) return ended(String(response.status));
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let text = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return ended('closed');
          const blocks = (text + decoder.decode(value, { stream: true })).split('\n\n');
          text = blocks.pop() ?? '';
          for (const block of blocks) {
            const data = block
              .split('\n')
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).replace(/^ /, ''))
              .join('\n');
            if (!data || !wakes({ type: typeOf(data) })) continue;
            clock.lined = true;
            onLine();
          }
        }
      })
      .catch((err: Error & { cause?: { code?: string } }) => ended(err.cause?.code ?? err.message));
  };
  process.on('exit', () => open?.abort());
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
