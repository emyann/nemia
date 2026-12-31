/**
 * An api for the package's tests, on loopback: the few requests a program makes, answered from what a test puts in it, with a watch
 * whose frames a test sends. And a clock a test moves, so that no test waits for a pause.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { onTestFinished, vi } from 'vitest';
import { apiOf } from '../src/api.ts';
import type { Clock } from '../src/clock.ts';
import { saidOf } from '../src/program.ts';
import { messageOf, type Working } from '../src/working.ts';

/** A clock that stands still until it is moved. */
export const heldClock = () => {
  let now = 1_000;
  const sleeping = new Set<{ readonly at: number; readonly wake: () => void }>();
  const clock: Clock = {
    now: () => now,
    sleep: (ms, signal) =>
      new Promise((resolve) => {
        const one = { at: now + ms, wake: () => (sleeping.delete(one), resolve()) };
        if (signal.aborted) return resolve();
        sleeping.add(one);
        signal.addEventListener('abort', one.wake, { once: true });
      }),
  };
  return {
    clock,
    /** Moves the time on, and wakes who waited for it. */
    move: (ms: number) => {
      now += ms;
      for (const one of sleeping) if (one.at <= now) one.wake();
    },
    /** How many wait for the time exactly so far from now. */
    waiting: (ms: number) => [...sleeping].filter(({ at }) => at === now + ms).length,
  };
};

type Watcher = { readonly of: string; readonly res: http.ServerResponse; readonly namespace: string };
type Served = { readonly metadata: { readonly name: string; readonly namespace: string }; readonly status: { readonly state: string } };
type Fed = { readonly metadata: { readonly name: string } };

/** A step that waits on the condition `name` on its try `tried`, the checks before it passed or not. */
export const waits = (name: string, { tried = 1, status = null as string | null, ahead = true } = {}) => ({
  name: 'implement',
  phase: 'running',
  reason: 'Checking',
  checks: [
    { name: 'local', verdict: { result: ahead ? 'passed' : 'running', exit: null } },
    { name, verdict: null, condition: { name, try: tried, status, reason: null, message: null, subject: null, link: null } },
  ],
});

/** A run as the api serves it, as much of it as the package reads. */
export const runOf = (name: string, status: object = {}, namespace = 'mill') => ({
  metadata: { name, namespace, creationTimestamp: '2026-01-01T00:00:00Z', labels: {} },
  spec: { brief: 'x', repo: null, branch: null, baseRef: null },
  status: { state: 'inFlight', phase: 'running', steps: [] as object[], setup: [] as object[], ...status },
});

/** An event of the feed at the cursor `at`. */
export const eventAt = (at: number, run: string, reason = 'RunFailed', labels: Record<string, string> = {}) => ({
  metadata: {
    name: String(at),
    resourceVersion: String(at),
    creationTimestamp: '2026-01-01T00:00:00Z',
    labels: { run, factory: 'mill', workflow: 'build', ...labels },
  },
  involved: { kind: 'Run', name: run },
  reason,
  message: `${run} ${reason}`,
});

/** The api, listening until the test is done. */
export const standIn = async () => {
  const state = {
    runs: new Map<string, Served>(),
    events: [] as Fed[],
    end: 0,
    settings: [] as object[],
    /** The settings of a factory other than `mill`, by its name. */
    settingsOf: new Map<string, readonly object[]>(),
    /** The oldest cursor the feed still holds. */
    oldest: 0,
    down: false,
    refuse: undefined as { code: number; reason: string; message: string } | undefined,
  };
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  const seen: string[] = [];
  const watchers = new Set<Watcher>();
  const frame = (res: http.ServerResponse, type: string, object: object) => res.write(`data: ${JSON.stringify({ type, object })}\n\n`);
  const all = (of: string, type: string, object: object, namespace = 'mill') => {
    for (const one of watchers) if (one.of === of && one.namespace === namespace) frame(one.res, type, object);
  };
  const answer = (res: http.ServerResponse, code: number, body: object) => {
    res.writeHead(code, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const watch = (of: string, res: http.ServerResponse, namespace = 'mill') => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.flushHeaders();
    const one = { of, res, namespace };
    watchers.add(one);
    res.on('close', () => watchers.delete(one));
  };
  const events = (query: URLSearchParams, res: http.ServerResponse, namespace: string) => {
    const after = Number(query.get('resourceVersion'));
    if (query.get('watch') !== 'true') return answer(res, 200, { items: [], metadata: { resourceVersion: String(state.end) } });
    if (after < state.oldest || after > state.end) return answer(res, 410, { reason: 'Gone', message: 'the feed moved' });
    watch('events', res, namespace);
    for (const event of state.events) if (Number(event.metadata.name) > after) frame(res, 'ADDED', event);
    return frame(res, 'BOOKMARK', { metadata: { resourceVersion: String(state.end) } });
  };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '', 'http://api');
    seen.push(`${req.method} ${url.pathname}`);
    if (state.down) return req.destroy();
    let text = '';
    req.on('data', (chunk) => (text += chunk));
    return req.on('end', () => {
      if (req.method === 'PUT') {
        if (state.refuse !== undefined) return answer(res, state.refuse.code, state.refuse);
        writes.push({ path: url.pathname, body: JSON.parse(text) });
        return answer(res, 200, {});
      }
      const [, , of, name = ''] = url.pathname.split('/');
      if (of === 'factories') {
        const settings = name === 'mill' ? state.settings : (state.settingsOf.get(name) ?? []);
        return answer(res, 200, { status: { settings: { settings } } });
      }
      if (url.pathname.endsWith('/events')) return events(url.searchParams, res, name);
      if (url.searchParams.get('watch') === 'true') return watch('runs', res, name);
      const items = [...state.runs.values()].filter((run) => run.metadata.namespace === name);
      return answer(res, 200, { items, metadata: { resourceVersion: '1' } });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return {
    server: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    state,
    writes,
    seen,
    watching: (of: 'runs' | 'events', namespace = 'mill') => [...watchers].some((one) => one.of === of && one.namespace === namespace),
    /** Puts a run as it stands now, and tells who watches. */
    put: (run: Served) => {
      state.runs.set(run.metadata.name, run);
      all('runs', 'MODIFIED', run, run.metadata.namespace);
    },
    /** Takes a run out of the selection, and tells who watches. */
    drop: (name: string) => {
      const run = state.runs.get(name);
      state.runs.delete(name);
      if (run !== undefined) all('runs', 'DELETED', run, run.metadata.namespace);
    },
    /** Writes an event, and tells who watches. */
    emit: (event: Fed, namespace = 'mill') => {
      state.events.push(event);
      state.end = Number(event.metadata.name);
      all('events', 'ADDED', event, namespace);
    },
    /** Sends an event again to who watches. */
    repeat: (event: Fed) => all('events', 'ADDED', event),
    /** Makes the feed again from nothing: its cursors count up from `end`, so it gives again those it gave before, and every watch ends. */
    rebuild: (end: number) => {
      state.events = [];
      state.end = end;
      for (const { res } of watchers) res.end();
    },
    /** Ends every watch, as an api that stops does. */
    cut: () => {
      for (const { res } of watchers) res.end();
    },
  };
};

/**
 * A program at work on the stand-in `api`, until the test is done or it is stopped; its log, and the clock it reads. `pass` moves the time
 * on by a pause once `count` wait it out: time moved before the program rests would never end its rest.
 */
export const working = (api: { readonly server: string }, program: unknown, stateDirectory = '') => {
  const { clock, move, waiting } = heldClock();
  const stopped = new AbortController();
  onTestFinished(() => stopped.abort());
  const said = saidOf(program);
  if (said === undefined) throw new Error('no program');
  const lines: string[] = [];
  const { signal } = stopped;
  const made: Working = {
    said,
    factory: 'mill',
    stateDirectory,
    api: apiOf({ server: api.server, factory: 'mill', token: 'a token', signal }),
    clock,
    log: (line) => lines.push(line),
    failed: (err) => lines.push(messageOf(err)),
    signal,
    atWork: new Set(),
  };
  const pass = async (ms: number, count = 1) => {
    await until(() => waiting(ms) >= count);
    move(ms);
  };
  return { made, lines, move, pass, stop: () => stopped.abort() };
};

/** Waits until `holds` does. */
export const until = (holds: () => boolean) => vi.waitUntil(holds, { timeout: 10_000, interval: 5 });
