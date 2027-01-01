/**
 * A step's conversation, read and followed (`/api/runs/:runId/steps/:step/transcript`), and its task's path through the runtime's
 * lifecycle (`/api/runs/:runId/steps/:step?include=path`), read through the objects' client as `objects` says them (`StepTranscript`,
 * `TranscriptEvent`, `StepPath`, `LifecycleGraph`); the conversation is followed as server-sent events of the same path. And the files the
 * step left (`?include=files`, `StepFiles`), a page at a time.
 */
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { Schema } from 'effect';
import {
  ServedFile,
  STEP_FILES_PAGE,
  StepPath as StepPathAnswer,
  StepStreamEvent,
  StepTranscript as StepTranscriptAnswer,
  TRANSCRIPT_PAGE,
  type LifecycleEdge,
  type LifecycleTransition as LifecycleTransitionAnswer,
  type LifecycleVerb,
} from 'objects';
import { call, partOf, read, stepRead } from './objects.ts';
import { BUILT_APART, UnreadAnswer } from './read.ts';

export type { StepTranscript, TranscriptEvent } from 'objects';

/**
 * One edge of the runtime's lifecycle (`objects`' `LifecycleEdge`), its states widened to words: the board draws a machine's states and
 * never branches on them, so its drawing (`lib/machine.ts`) takes any machine's.
 */
export type MachineEdge = Omit<LifecycleEdge, 'from' | 'to'> & { from: string; to: string };

/** A verb a person asks of a task (`objects`' `LifecycleVerb`), its states and its asker widened to words. */
export type MachineVerb = Omit<LifecycleVerb, 'from' | 'to' | 'by'> & { from: readonly string[]; to: string; by: string };

/** A move of a task along the lifecycle (`objects`' `LifecycleTransition`), its state widened to a word. */
export type LifecycleTransition = Omit<LifecycleTransitionAnswer, 'state'> & { state: string };

/** A step's task's path through the lifecycle, and the lifecycle (`objects`' `StepPath`), its states widened to words. */
export type StepPath = Omit<typeof StepPathAnswer.Type, 'path' | 'lifecycle'> & {
  path: readonly LifecycleTransition[];
  lifecycle: MachineGraph;
};

/** The runtime's lifecycle, as its machine draws itself (`objects`' `LifecycleGraph`), its states widened to words. */
export type MachineGraph = {
  initial: string;
  states: readonly string[];
  final: readonly string[];
  edges: readonly MachineEdge[];
  verbs: readonly MachineVerb[];
};

/** The members of a step's stream as `objects` declares it, each `{ event, data }`, its data the JSON of its schema. */
const [FOLLOWING, TRANSCRIPT, PARTIAL, MOVED, , UNREADABLE] = StepStreamEvent.members;

/** A piece of the message being written: its text block's `key`, the text added (`delta`), and whether the block is now whole (`last`). */
export type StreamPartial = typeof PARTIAL.fields.data.to.Type;

/** The data of each event a step's stream sends that the board reads, by the event's name. */
export type StreamData = {
  transcript: typeof TRANSCRIPT.fields.data.to.Type;
  partial: StreamPartial;
  moved: typeof MOVED.fields.data.to.Type;
  following: typeof FOLLOWING.fields.data.to.Type;
  unreadable: typeof UNREADABLE.fields.data.to.Type;
};

/** Decodes the data of each event of `StreamData`, by its name, for `streamDataOf` (`stream.ts`): `objects`' own schema of each. */
export const STEP_STREAM_SCHEMAS: { readonly [K in keyof StreamData]: Schema.Decoder<StreamData[K]> } = {
  transcript: TRANSCRIPT.fields.data.to,
  partial: PARTIAL.fields.data.to,
  moved: MOVED.fields.data.to,
  following: FOLLOWING.fields.data.to,
  unreadable: UNREADABLE.fields.data.to,
};

/**
 * Where a step's conversation is read, and — with `/stream` after it — followed as server-sent events.
 * @param runId The run's id.
 * @param step The step's name.
 */
export const transcriptPath = (runId: string, step: string) =>
  `/api/runs/${encodeURIComponent(runId)}/steps/${encodeURIComponent(step)}/transcript`;

/** A page of a step's conversation, of the most a page holds, from `after` (the cursor a page before answered), the start for none. */
const transcriptPage = (runId: string, step: string, after: string | undefined) =>
  call(
    (c) =>
      c.steps.transcript({
        params: { runId, step },
        query: { limit: String(TRANSCRIPT_PAGE.most), ...(after === undefined ? {} : { after }) },
      }),
    read(StepTranscriptAnswer),
  );

/**
 * One read of a step's conversation, from the start, whole: the api answers a page of it and says `more` where events already said are
 * left after it, so the read goes on at once from each page's `cursor` while it says so, before the page follows the stream from the last
 * cursor. Every page's events in order, and the last page's cursor, `live` and `open`. A page that says `more` and answers back the cursor
 * it was asked from is an api that would be asked forever, refused naming the restart.
 * @param runId The run's id.
 * @param step The step's name.
 */
export async function readTranscript(runId: string, step: string) {
  let page = await transcriptPage(runId, step, undefined);
  const events = [...page.events];
  while (page.more === true && page.cursor !== null) {
    const from = page.cursor;
    page = await transcriptPage(runId, step, from);
    events.push(...page.events);
    if (page.more === true && page.cursor === from)
      throw new UnreadAnswer(
        `GET /api/runs/${runId}/steps/${step}/transcript`,
        `The conversation's page came from the wrong cursor. ${BUILT_APART}`,
      );
  }
  return { ...page, events };
}

/**
 * One read of the conversation of the task `taskId` of a step (`readTranscript`), keyed by run, step and task, so a step tried again is
 * read afresh. It is given no signal: a reader that leaves while it is out — a bar closed, or switched to another step — leaves it to
 * answer into the cache, never aborts it, and a reader that comes while it is out shares it rather than starting another. Stale at once:
 * a reader that comes after it answered reads again, the conversation having moved since. A read that fails is said, never made again.
 * @param runId The run's id.
 * @param step The step's name.
 * @param taskId The task whose conversation is read (`sessionToRead`).
 */
export const transcriptQuery = (runId: string, step: string, taskId: string) =>
  queryOptions({
    queryKey: ['transcript', runId, step, taskId] as const,
    queryFn: () => readTranscript(runId, step),
    staleTime: 0,
    retry: false,
  });

/**
 * The path of a step's try: the current one for a `tryNumber` of null, keyed by `stamp` (`stepStamp`), so the feed's `step` event, which
 * reads the run's record again, reads it again once the step moved; an earlier one by its number, which never moves. The current try's
 * is read again as `poll` answers for the path last read (`pathPoll`), and while another is read the path last read stays on the page.
 * @param runId The run's id.
 * @param step The step's name.
 * @param stamp The stamp of the step's state: a new one reads the current try's path again.
 * @param tryNumber The number of the try whose path is read; null for the current one.
 * @param poll How long to wait before reading the path again, in ms, given the path last read; false reads it no more.
 */
export const stepPathQuery = (
  runId: string,
  step: string,
  stamp: string,
  tryNumber: number | null,
  poll: (read: StepPath | undefined) => number | false,
) =>
  queryOptions({
    queryKey: ['runs', runId, 'path', step, tryNumber ?? 'current', ...(tryNumber === null ? [stamp] : [])],
    queryFn: () =>
      stepRead(runId, step, { include: 'path', ...(tryNumber === null ? {} : { try: String(tryNumber) }) }).then((r) =>
        partOf(r.path, 'path'),
      ),
    placeholderData: keepPreviousData,
    staleTime: tryNumber === null ? 0 : Infinity,
    refetchInterval: (query) => poll(query.state.data),
  });

/** The part `files` of a step from the path `from`, at most `limit` of them. */
const filesRead = (run: string, step: string, from: string | null, limit: number) =>
  stepRead(run, step, { include: 'files', filesLimit: String(limit), ...(from === null ? {} : { filesFrom: from }) }).then((answer) =>
    partOf(answer.files, 'files'),
  );

/**
 * The files a step left, a page after another in the order of their paths, each with the totals of them all. Read once one opens them, and
 * every page open read again where the step moved (`useStepFiles`), so the key carries no stamp.
 * @param run The run's id.
 * @param step The step's name.
 */
export const stepFilesQuery = (run: string, step: string) =>
  infiniteQueryOptions({
    queryKey: ['runs', run, 'steps', step, 'files'] as const,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => filesRead(run, step, pageParam, STEP_FILES_PAGE.byDefault),
    getNextPageParam: (last) => last.next,
    staleTime: 0,
  });

/**
 * One file a step left, by its path, for an address that names one in no page read yet; null where the step left none there.
 * @param run The run's id.
 * @param step The step's name.
 * @param stamp The stamp the step's files are read under (`filesStamp`).
 * @param path The file's path from the step's folder.
 */
export const stepFileAtQuery = (run: string, step: string, stamp: string, path: string) =>
  queryOptions({
    queryKey: ['runs', run, 'steps', step, 'files', stamp, 'at', path] as const,
    queryFn: async () => (await filesRead(run, step, path, 1)).items.find((file) => file.relativePath === path) ?? null,
  });

/**
 * The path a served file's `url` ends in, encoded whole as one segment (`…/files/<path>`, its `/` as `%2F`); none for another
 * address.
 */
const SERVED = /^\/api\/runs\/([^/]+)\/steps\/([^/]+)\/files\/([^/?]+)$/;

/** The address of a file a step's gate asks about, at the commit it is read at (`…/gate/files/<path>?at=<commit>`); none for another. */
const AT_GATE = /^\/api\/runs\/([^/]+)\/steps\/([^/]+)\/gate\/files\/([^/?]+)\?at=([^&]+)$/;

/** The address of a file of the list of every run's (`productFileUrl`, products.ts); none for another. */
const LISTED = /^\/api\/namespaces\/([^/]+)\/products\/([^/?]+)\/content$/;

/** The bytes of a file served by its address: one a step left, one its gate asks about, or one of the list of every run's. */
const fileServed = (url: string) => {
  const [, namespace, name] = LISTED.exec(url) ?? [];
  if (namespace !== undefined && name !== undefined) {
    const product = { namespace: decodeURIComponent(namespace), name: decodeURIComponent(name) };
    return call((c) => c.products.content({ params: product, query: {} }), read(ServedFile));
  }
  const atGate = AT_GATE.exec(url);
  const [, runId, step, file, last] = atGate ?? SERVED.exec(url) ?? [];
  if (runId === undefined || step === undefined || file === undefined)
    throw new UnreadAnswer(url, `${url} is not a step file's address. ${BUILT_APART}`);
  const params = { runId: decodeURIComponent(runId), step: decodeURIComponent(step), file: decodeURIComponent(file) };
  return atGate === null
    ? call((c) => c.steps.file({ params, query: {} }), read(ServedFile))
    : call((c) => c.steps.gateFile({ params, query: { at: decodeURIComponent(last ?? '') } }), read(ServedFile));
};

/**
 * The text of a file a step left, its gate asks about or the list of every run's files names, read by the address the api
 * served it under (`url`), for the frame and the viewer's sheet: its bytes as UTF-8. Read once one shows it, and again each time one does,
 * since a step that runs again writes it again.
 * @param url The address the api served the file under.
 */
export const stepFileQuery = (url: string) =>
  queryOptions({
    queryKey: ['step-file', url],
    queryFn: async () => {
      const served = await fileServed(url);
      return new TextDecoder().decode(served.body);
    },
    staleTime: 0,
    retry: false,
  });
