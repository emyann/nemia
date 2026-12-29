/**
 * The calls of Nemia's api a program makes, each an entry of `REQUESTS`, and the one file that calls `fetch`: the token, the bound of a
 * call and the reading of a refusal are decided here alone. It takes the types of what is served from `objects` and no value of it:
 * the api's typed client weighs over a megabyte and 55 MB of memory in every program. `test/requests.test.ts` holds each entry to an
 * endpoint of the api.
 */
import type {
  Event,
  EventList,
  ExecEnded,
  ExecOutput,
  Factory,
  Run as ServedRun,
  RunConditionWrite,
  RunDutyWrite,
  RunExec,
  RunList,
  StepRead,
} from 'objects';
import { NemiaError } from './error.ts';
import type { Closeout, Code, Ended, Nemia } from './types.ts';

/** Every request, by its method, its path as the api declares it and the query keys it sends. */
export const REQUESTS = {
  runs: { method: 'GET', path: '/api/namespaces/:namespace/runs', query: ['fieldSelector', 'continue', 'watch', 'resourceVersion'] },
  run: { method: 'GET', path: '/api/namespaces/:namespace/runs/:name', query: [] },
  step: { method: 'GET', path: '/api/runs/:runId/steps/:step', query: ['include', 'fields'] },
  condition: { method: 'PUT', path: '/api/namespaces/:namespace/runs/:name/steps/:step/conditions/:condition', query: [] },
  duty: { method: 'PUT', path: '/api/namespaces/:namespace/runs/:name/conditions/:condition', query: [] },
  exec: { method: 'POST', path: '/api/namespaces/:namespace/runs/:name/exec', query: [] },
  events: { method: 'GET', path: '/api/namespaces/:namespace/events', query: ['labelSelector', 'limit', 'watch', 'resourceVersion'] },
  factory: { method: 'GET', path: '/api/factories/:name', query: ['include'] },
} as const satisfies Record<string, { method: string; path: string; query: readonly string[] }>;

/** A request's name. */
type RequestName = keyof typeof REQUESTS;

/** The query of a request: some of the keys it may send. */
type QueryOf<N extends RequestName> = Partial<Record<(typeof REQUESTS)[N]['query'][number], string>>;

/** The most a call takes until its answer is read, or a stream until it opens. */
const BOUND_MS = 30_000;

/** One change of a watch: an object as it stands or went, or how far the watch has sent. */
export type Change<T> =
  | { readonly type: 'ADDED' | 'MODIFIED' | 'DELETED'; readonly object: T }
  | { readonly type: 'BOOKMARK'; readonly object: { readonly metadata: { readonly resourceVersion: string } } };

/** What an answer that is no refusal of the api's own is called, by its status. */
const codeOf = (reason: unknown) => (typeof reason === 'string' && /^[A-Z]/.test(reason) ? (reason as Code) : 'Refused');

/** The refusal `said` answers with the HTTP status `code`, as an error. */
const refusal = (what: string, code: number, said: unknown) => {
  const status = typeof said === 'object' && said !== null ? (said as { reason?: unknown; message?: unknown }) : {};
  const message = typeof status.message === 'string' ? status.message : `the api answered ${code}`;
  return new NemiaError(code, codeOf(status.reason), `${what}: ${message}`);
};

/** `text` read as JSON, or undefined where it is none. */
const jsonOf = (text: string) => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};

/** One block of a stream of server-sent events: its event and its data. */
const blockOf = (block: string) => {
  const lines = block.split('\n');
  const of = (key: string) =>
    lines.filter((line) => line.startsWith(`${key}:`)).map((line) => line.slice(key.length + 1).replace(/^ /, ''));
  return { event: of('event').join(''), data: of('data').join('\n') };
};

/** The blocks of a stream of server-sent events, each as it comes; it ends as the stream does. */
async function* blocksOf(body: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder();
  let text = '';
  for await (const chunk of body) {
    const blocks = (text + decoder.decode(chunk, { stream: true })).replaceAll('\r\n', '\n').split('\n\n');
    text = blocks.pop() ?? '';
    for (const block of blocks) {
      const read = blockOf(block);
      if (read.data !== '') yield read;
    }
  }
}

/** Where the api is, and who calls it. */
export type Caller = {
  /** The api's address. */
  readonly server: string;
  /** The program's token. */
  readonly token: string;
  /** The factory the program serves. */
  readonly factory: string;
  /** Aborted when the program is stopped, which ends every call. */
  readonly signal: AbortSignal;
};

/** The calls themselves: one that answers whole, and one that answers as a stream. */
const callsOf = ({ server, token, factory, signal }: Caller) => {
  const base = server.replace(/\/+$/, '');

  const send = async (what: string, method: string, target: string, body: unknown, ends: AbortSignal) => {
    const headers = { accept: 'application/json, text/event-stream', authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    const sent = method === 'GET' ? { method, headers } : { method, headers, body: JSON.stringify(body ?? {}) };
    const answered = await fetch(`${base}${target}`, { ...sent, signal: ends }).catch((err: unknown) => {
      throw unreached(what, err);
    });
    if (answered.ok) return answered;
    throw refusal(what, answered.status, jsonOf(await answered.text()));
  };

  const unreached = (what: string, err: unknown) =>
    new NemiaError(0, 'Unreachable', `${what}: the api at ${base} did not answer (${err instanceof Error ? err.message : String(err)})`, {
      cause: err,
    });

  const targetOf = <N extends RequestName>(name: N, params: Readonly<Record<string, string>>, query: QueryOf<N>) => {
    const path = REQUESTS[name].path.replace(/:([A-Za-z]+)/g, (_all, key: string) => encodeURIComponent(params[key] ?? ''));
    const asked = new URLSearchParams(Object.entries(query).filter((one): one is [string, string] => typeof one[1] === 'string'));
    return asked.size === 0 ? path : `${path}?${asked.toString()}`;
  };

  const request = async (method: string, target: string, body?: unknown) => {
    const what = `${method} ${target}`;
    const answered = await send(what, method, target, body, AbortSignal.any([signal, AbortSignal.timeout(BOUND_MS)]));
    const text = await answered.text().catch((err: unknown) => {
      throw unreached(what, err);
    });
    return text === '' ? undefined : jsonOf(text);
  };

  const call = <N extends RequestName>(name: N, params: Readonly<Record<string, string>>, query: QueryOf<N> = {}, body?: unknown) =>
    request(REQUESTS[name].method, targetOf(name, { namespace: factory, ...params }, query), body);

  async function* stream<N extends RequestName>(name: N, params: Readonly<Record<string, string>>, query: QueryOf<N>, body?: unknown) {
    const { method } = REQUESTS[name];
    const target = targetOf(name, { namespace: factory, ...params }, query);
    const unopened = new AbortController();
    const bound = setTimeout(() => unopened.abort(new Error('it did not open in time')), BOUND_MS);
    const ends = AbortSignal.any([signal, unopened.signal]);
    try {
      const { body: opened } = await send(`${method} ${target}`, method, target, body, ends);
      clearTimeout(bound);
      if (opened !== null) yield* blocksOf(opened);
    } catch (err) {
      throw err instanceof NemiaError ? err : unreached(`${method} ${target}`, err);
    } finally {
      clearTimeout(bound);
      unopened.abort();
    }
  }

  return { request, call, stream };
};

/**
 * The api as a program of one factory calls it.
 * @param caller Where the api is, and who calls it.
 */
export const apiOf = (caller: Caller) => {
  const { factory } = caller;
  const { request, call, stream } = callsOf(caller);

  async function* watch<T>(name: 'runs' | 'events', query: QueryOf<'runs'> & QueryOf<'events'>) {
    for await (const { data } of stream(name, {}, { ...query, watch: 'true' })) {
      const frame = jsonOf(data) as Change<T> | { readonly type: 'ERROR'; readonly object: { readonly code?: number } } | undefined;
      if (frame?.type === 'ERROR') throw refusal(`the watch of the ${name} ended`, frame.object.code ?? 0, frame.object);
      if (frame !== undefined) yield frame;
    }
  }

  const step = async (run: string, of: string) => {
    const read = (await call('step', { runId: run, step: of }, { include: 'tries', fields: '*' })) as StepRead;
    const last = read.tries?.at(-1);
    return { try: last?.try ?? 0, closeout: (last?.closeout ?? null) satisfies Closeout | null };
  };

  const exec: Nemia['exec'] = async (run, command, options = {}) => {
    const printed = { stdout: '', stderr: '' };
    for await (const { event, data } of stream('exec', { name: run }, {}, { command, ...options } satisfies RunExec)) {
      if (event === 'ended') return { ...(jsonOf(data) as ExecEnded), ...printed } satisfies Ended;
      const { stream: on, text } = jsonOf(data) as ExecOutput;
      printed[on] += text;
    }
    return { reason: 'Lost', exitCode: null, ...printed } satisfies Ended;
  };

  return {
    /** Every run of the factory a field selector keeps, and the version they were read at. */
    runs: async (fieldSelector: string) => {
      const items: ServedRun[] = [];
      let version: string | undefined;
      let next: string | undefined;
      do {
        const page = (await call('runs', {}, { fieldSelector, ...(next === undefined ? {} : { continue: next }) })) as RunList;
        version ??= page.metadata.resourceVersion;
        items.push(...page.items);
        next = page.metadata.continue;
      } while (next);
      return { items, version };
    },
    /** The runs a field selector keeps, each as it changes after `version`, or all of them first where there is none. */
    watchRuns: (fieldSelector: string, version: string | undefined) =>
      watch<ServedRun>('runs', { fieldSelector, ...(version === undefined ? {} : { resourceVersion: version }) }),
    /** The cursor the factory's events end at now. */
    eventsEnd: async () =>
      ((await call('events', {}, { limit: '1', labelSelector: 'lifecycle=v1' })) as EventList).metadata.resourceVersion,
    /** The factory's events a label selector keeps, each after the cursor `after`. */
    watchEvents: (labelSelector: string, after: string) => watch<Event>('events', { labelSelector, resourceVersion: after }),
    /** Writes a condition of a step, for one try. */
    writeCondition: (run: string, of: string, condition: string, write: RunConditionWrite) =>
      call('condition', { name: run, step: of, condition }, {}, write),
    /** Answers a duty of a run, for one asking. */
    writeDuty: (run: string, condition: string, write: RunDutyWrite) => call('duty', { name: run, condition }, {}, write),
    /** The settings the factory declares, each with its value. */
    settings: async () => ((await call('factory', { name: factory }, { include: 'settings' })) as Factory).status?.settings?.settings ?? [],
    /** What a hook asks Nemia. */
    nemia: {
      run: async (name) => (await call('run', { name })) as ServedRun,
      step,
      exec,
      request: (method, path, body) => request(method, path, body),
    } satisfies Nemia,
  };
};

/** The api as a program of one factory calls it. */
export type Api = ReturnType<typeof apiOf>;
