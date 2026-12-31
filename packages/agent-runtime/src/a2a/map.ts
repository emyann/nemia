/**
 * The runtime's words in A2A's, and back: pure, so every mapping the seam makes is one function a test can round-trip.
 *
 * A session is an A2A Task whose id is the session's name, `ae/<task>/<n>`, and whose `contextId` is the harness's own id
 * for the conversation, its `nativeId` — what `--resume` takes — or the empty string until something has seen it. So
 * attempts that continued one conversation share a context where the harness keeps its id on a resume (a Claude Code job,
 * a Codex thread), and a `claude --bg` resume, which starts under a new id, is a context of its own. A spawn is a user
 * Message: the brief its one text part, the session it continues its `contextId` — A2A's meaning for a message sent in a
 * context, that it continues it — and the rest of the request in its metadata, `config` whole and never opened. What a
 * harness sees of a session — the `Sighting` — rides whole in the Task's metadata, and its state is also the Task's,
 * mapped below. What the workload said when it finished is the Task's one Artifact, `closeout`.
 *
 * A spawn is marked with the runtime's extension, `RUNTIME_EXTENSION`: it names a Task that does not exist yet, which a
 * plain A2A message may not (a message with a `taskId` continues that task). A message without the mark is plain A2A —
 * words said to a session that runs, a follow-up on its Task.
 *
 * Nothing here is stored. A Task is built from a sighting or from the journal each time it is asked for
 * (`a2a/handler.ts`), which is why a restarted runtime answers at once.
 */
import { Role, TaskState, type Artifact, type Message, type Part, type Task } from '@a2a-js/sdk';
import { endOf, nameParts, quote, type Attempt, type Sighting, type SessionState } from '../core/index.ts';
import type { SpawnRequest } from '../harness/index.ts';

/**
 * The runtime's A2A extension. On a message, it marks a spawn: a session started under the name the message gives. On a
 * card, it says which of the runtime's own methods the agent answers (`SESSION_METHODS`) and whether a running session
 * takes words (`say`).
 */
export const RUNTIME_EXTENSION = 'urn:agent-runtime:session:v1';

/**
 * The extension's methods, beside A2A's: a session found by name, a session's logs, one of its streams kept whole, a page of
 * one, a session let go of, a session's conversation read from a cursor, and the sessions listed as `listTasks` lists them, told which the
 * journal expects. Each keeps its own key — a name, a session id, the sighting — since none of them is a Task's to answer: a
 * transcript is a history read with a cursor, of a session that may have ended, where A2A's `SubscribeToTask` is a live stream
 * refused on a Task in a terminal state. One is no session's at all: `harnessQuota`, what the harness's subscription has left,
 * asked of the harness itself, as `harnessModels`, the models it lists.
 * `interruptSession` ends the turn the session is in and leaves it open, which only a harness that runs its sessions on streaming
 * input can do, and which A2A has no call for: cancelling a Task ends it.
 * `forgetSession` removes what the harness keeps of a settled session, or, dry, lists it.
 * `sessionKept` names where the harness keeps what it has of many sessions at once, and removes nothing. `sessionRecordsIn`
 * lists the harness's records under the folders it is handed, and `removeSessionRecords` removes those of the sessions named from the
 * folders handed alone. `compactSessions` reduces the output of every ended session, each capture to what its readers read and the
 * whole kept once, or, dry, counts it.
 */
const SESSION_METHODS = [
  'findSession',
  'interruptSession',
  'sessionLogs',
  'sessionOutput',
  'sessionOutputPage',
  'sessionInUse',
  'releaseSession',
  'sessionTranscript',
  'observeSessions',
  'harnessQuota',
  'harnessModels',
  'forgetSession',
  'sessionKept',
  'sessionRecordsIn',
  'removeSessionRecords',
  'compactSessions',
] as const;
export type SessionMethod = (typeof SESSION_METHODS)[number];

/**
 * A session's state is A2A's, by name: each of the runtime's names is the protocol's `TaskState` of the same word. The
 * table is the whole mapping, both ways; `UNSPECIFIED` has no name, and nothing else is left out.
 */
const STATES: Record<SessionState, TaskState> = {
  submitted: TaskState.TASK_STATE_SUBMITTED,
  working: TaskState.TASK_STATE_WORKING,
  'input-required': TaskState.TASK_STATE_INPUT_REQUIRED,
  'auth-required': TaskState.TASK_STATE_AUTH_REQUIRED,
  completed: TaskState.TASK_STATE_COMPLETED,
  failed: TaskState.TASK_STATE_FAILED,
  canceled: TaskState.TASK_STATE_CANCELED,
  rejected: TaskState.TASK_STATE_REJECTED,
};

/**
 * A session's state as A2A's `TaskState`: the same word.
 * @param state The session's state.
 */
export const stateOf = (state: SessionState) => STATES[state];

/**
 * The runtime's name for an A2A state, or `undefined` for one it has no name for (`UNSPECIFIED`, or one a later A2A adds).
 * @param state A2A's state, as a Task or an update carries it.
 */
export const nameOf = (state: TaskState) => (Object.keys(STATES) as SessionState[]).find((o) => STATES[o] === state);

/** An object with its `undefined` keys left out, as JSON would carry it: metadata must survive a transport that serialises. */
const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

const textPart = (text: string) =>
  ({ content: { $case: 'text', value: text }, metadata: undefined, filename: '', mediaType: '' }) satisfies Part;

/** A message the agent says about a task: the words a harness gave, carried in `status.message`. */
const agentSays = (messageId: string, name: string, contextId: string, text: string) =>
  ({
    messageId,
    contextId,
    taskId: name,
    role: Role.ROLE_AGENT,
    parts: [textPart(text)],
    metadata: undefined,
    extensions: [],
    referenceTaskIds: [],
  }) satisfies Message;

/**
 * A spawn, as the user Message that asks for it. The name is the Task's id; the session it continues, `resumeFrom`, its
 * `contextId`, empty for a spawn that starts cold; `config` travels whole, unopened. Every other key of the request is on the
 * metadata, `restartPolicy` among them: a harness reads off it whether the session stays open between turns, and one that reached
 * this seam without it would run a long-lived session as a job (`attachedLongLived`); `network` too, which a backend that reads none
 * would start the session open.
 * @param r The spawn request.
 * @param messageId The id the message is sent under.
 */
export const messageOf = (r: SpawnRequest, messageId: string) =>
  ({
    messageId,
    contextId: r.resumeFrom ?? '',
    taskId: r.name,
    role: Role.ROLE_USER,
    parts: [textPart(r.brief)],
    metadata: clean({
      cwd: r.cwd,
      harness: r.harness,
      config: r.config,
      restartPolicy: r.restartPolicy,
      closeoutSchema: r.closeoutSchema,
      resource: r.resource,
      traceparent: r.traceparent,
      resources: r.resources,
      network: r.network,
    }),
    extensions: [RUNTIME_EXTENSION],
    referenceTaskIds: [],
  }) satisfies Message;

/**
 * Words said to a running session, as A2A's follow-up: a user Message on the session's Task, one text part, no mark, and
 * no context, which the Task already has.
 * @param name The session's name, the Task's id.
 * @param text The words said to the session.
 * @param messageId The id the message is sent under.
 */
export const followUpOf = (name: string, text: string, messageId: string) =>
  ({
    messageId,
    contextId: '',
    taskId: name,
    role: Role.ROLE_USER,
    parts: [textPart(text)],
    metadata: undefined,
    extensions: [],
    referenceTaskIds: [],
  }) satisfies Message;

/**
 * Why a message's taskId is not a session's, in words — or `undefined`. Asked of a spawn and of a follow-up alike. A
 * spawn's `contextId` is the session it continues, any the harness took; a follow-up's is judged against the session
 * the harness lists (`contextRefusal`), which only the handler has.
 */
const sessionRefusal = (taskId: string) =>
  nameParts(taskId) ? undefined : `\`${taskId}\` is not a session name: a session is named \`ae/<task>/<n>\`, n from 1.`;

/**
 * Why words sent in `contextId` are not for the session `name` the harness lists as `s`, in words — or `undefined`. A
 * follow-up sends no context, or the session's own: A2A reads a context as the conversation a message belongs to, and
 * words for another conversation are not this session's to hear.
 * @param name The session's name, said in the refusal.
 * @param contextId The context the message was sent in, empty for none.
 * @param s The session as the harness lists it, whose `nativeId` is its context.
 */
export const contextRefusal = (name: string, contextId: string, s: Sighting) => {
  if (!contextId || contextId === s.nativeId) return undefined;
  return s.nativeId
    ? `the message's contextId \`${contextId}\` is not the context of session \`${name}\`, \`${s.nativeId}\`: send that, or none.`
    : `the message's contextId \`${contextId}\` is not the context of session \`${name}\`, which has none known yet: send none.`;
};

/**
 * Why a message cannot be read as a spawn, in words — or `undefined`. What `spawnOf` reads, it has checked here.
 * @param m The message sent to spawn a session.
 */
export const messageRefusal = (m: Message) => {
  if (!m.taskId) return 'the message names no task: send the session name, `ae/<task>/<n>`, as its taskId.';
  const named = sessionRefusal(m.taskId);
  if (named) return named;
  if (m.role !== Role.ROLE_USER) return 'a spawn is a message from the user: its role is ROLE_USER.';
  if (onlyText(m) === undefined) {
    return `the brief is one text part, and this message has ${m.parts.length === 1 ? 'one part that is not text' : `${m.parts.length} parts`}.`;
  }
  if (typeof m.metadata?.cwd !== 'string' || !m.metadata.cwd) return "the message's metadata has no `cwd`: say where the session works.";
  const network: unknown = m.metadata?.network;
  if (network !== undefined && network !== 'open' && network !== 'none') {
    return "the message's `network` is neither 'open' nor 'none': give one of the two, or leave it out for open.";
  }
  return undefined;
};

/**
 * Why a message cannot be read as words said to a session, in words — or `undefined`. A message with no taskId asks
 * A2A for a new Task, and this agent starts a session only on a spawn, which carries the mark.
 * @param m The message sent to a session.
 */
export const followUpRefusal = (m: Message) => {
  if (!m.taskId) {
    return `a message with no taskId asks for a new task, and a session is started only by a spawn, marked \`${RUNTIME_EXTENSION}\`: to speak to a running session, send its name, \`ae/<task>/<n>\`, as the taskId.`;
  }
  const named = sessionRefusal(m.taskId);
  if (named) return named;
  if (m.role !== Role.ROLE_USER) return 'words said to a session are a message from the user: its role is ROLE_USER.';
  const text = onlyText(m);
  if (text === undefined) {
    return `words said to a session are one text part, and this message has ${m.parts.length === 1 ? 'one part that is not text' : `${m.parts.length} parts`}.`;
  }
  if (!text.trim()) return 'the words are empty: give the words the session should hear.';
  return undefined;
};

/**
 * The words a message `followUpRefusal` passed says.
 * @param m The message, one `followUpRefusal` passed.
 */
export const followUpText = (m: Message) => passedText(m, 'followUpText');

/** The text of a message whose one part is text, or `undefined` for any other. */
const onlyText = (m: Message) => {
  const [part, ...more] = m.parts;
  return more.length === 0 && part?.content?.$case === 'text' ? part.content.value : undefined;
};

/** The text of a message a refusal above passed: one it refuses never reaches `read`, which throws naming the refusal to ask first. */
const passedText = (m: Message, read: string) => {
  const text = onlyText(m);
  if (text === undefined)
    throw new Error(`${read} was handed a message whose one part is not text: ask \`messageRefusal\` or \`followUpRefusal\` of it first`);
  return text;
};

/**
 * The spawn a message asks for, every key of the request present, as the engine builds it: a harness is handed the same
 * object whether it is reached directly or through this seam. Read only a message `messageRefusal` passed.
 * @param m The message, one `messageRefusal` passed.
 */
export const spawnOf = (m: Message) => {
  const md = m.metadata ?? {};
  const brief = passedText(m, 'spawnOf');
  const spawn: SpawnRequest = {
    name: m.taskId,
    brief,
    cwd: md.cwd,
    harness: md.harness,
    config: md.config,
    restartPolicy: md.restartPolicy,
    closeoutSchema: md.closeoutSchema,
    resumeFrom: m.contextId || undefined,
    resource: md.resource,
    traceparent: md.traceparent,
    ...(md.resources ? { resources: md.resources } : {}),
    ...(md.network ? { network: md.network } : {}),
  };
  return spawn;
};

/**
 * What the workload said when it finished, as the Task's Artifact: named `closeout`, one part — the payload as `data`, or
 * as `text/plain` when it is a string, as Codex's prose arrives — and, when the harness said when it was given, `at`
 * (milliseconds) in its metadata. A resumed session can carry its parent's statement; `at` is how a reader tells.
 * Exported only for the tests that import it.
 * @param payload What the workload said it finished with: a string, or any data.
 * @param at When the harness said it was given, in milliseconds; undefined where it did not say.
 */
export const closeoutArtifact = (payload: unknown, at?: number) =>
  ({
    artifactId: 'closeout',
    name: 'closeout',
    description: '',
    parts: [
      typeof payload === 'string'
        ? { content: { $case: 'text', value: payload }, metadata: undefined, filename: '', mediaType: 'text/plain' }
        : { content: { $case: 'data', value: payload }, metadata: undefined, filename: '', mediaType: '' },
    ],
    metadata: at === undefined ? undefined : { at },
    extensions: [],
  }) satisfies Artifact;

/**
 * What a closeout Artifact carries, or `undefined` for a Task with none. The payload as it was given, string or not.
 * Exported only for the tests that import it.
 * @param t The Task.
 */
export const closeoutOf = (t: Task) => {
  const content = t.artifacts.find((a) => a.artifactId === 'closeout')?.parts[0]?.content;
  return content?.$case === 'text' || content?.$case === 'data' ? (content.value as unknown) : undefined;
};

type Fill = { message?: Message; history?: Message[]; metadata?: Record<string, unknown>; artifacts?: Artifact[] };

const task = (name: string, contextId: string, state: TaskState, fill: Fill = {}) => ({
  id: name,
  contextId,
  status: { state, message: fill.message, timestamp: undefined },
  artifacts: fill.artifacts ?? [],
  history: fill.history ?? [],
  metadata: fill.metadata,
});

/**
 * A session the harness sees, as a Task: its state mapped, its context the harness's id for it, what it closed with its
 * Artifact, and the whole sighting in `metadata.sighting`. `state` is for the one Task whose state is not its sighting's —
 * an ended session its task holds open for a person (`INPUT_REQUIRED`) — which then carries no sighting `sightingOf` reads.
 * @param name The session's name, the Task's id.
 * @param s What the harness saw of the session.
 * @param state The Task's state; the sighting's own state, mapped, where not given.
 */
export const taskOfSighting = (name: string, s: Sighting, state = stateOf(s.state)) =>
  task(name, s.nativeId ?? '', state, {
    metadata: { sighting: s },
    ...(s.closeout ? { artifacts: [closeoutArtifact(s.closeout.payload, s.closeout.at)] } : {}),
  });

/**
 * What a harness saw of a session, off a Task `taskOfSighting` built — or `undefined` for a Task that carries none.
 * @param t The Task, whose `metadata.sighting` is read.
 */
export const sightingOf = (t: Task) => {
  const s = t.metadata?.sighting as Sighting | undefined;
  return s && nameOf(t.status?.state ?? TaskState.TASK_STATE_UNSPECIFIED) === s.state ? s : undefined;
};

/**
 * A spawn the harness took: working, with the message that asked for it, in no context known until the harness lists it.
 * @param name The session's name, the Task's id.
 * @param asked The message that asked for the spawn, the Task's history.
 */
export const startedTask = (name: string, asked: Message) => task(name, '', TaskState.TASK_STATE_WORKING, { history: [asked] });

/**
 * A spawn that failed, in the harness's words. `REJECTED` when the harness vouched nothing started — final, as the engine
 * ends the attempt `unstartable` — and `SUBMITTED` when a session may still exist: A2A's terminal states are final, and
 * this one may yet be adopted in the grace window.
 * @param name The session's name, the Task's id.
 * @param asked The message that asked for the spawn, the Task's history.
 * @param words The harness's words for the failure, the status message.
 * @param refused Whether the harness vouched nothing started: `REJECTED` then, else `SUBMITTED`.
 * @param messageId The id of the status message.
 */
export const failedSpawnTask = (name: string, asked: Message, words: string, refused: boolean, messageId: string) =>
  task(name, '', refused ? TaskState.TASK_STATE_REJECTED : TaskState.TASK_STATE_SUBMITTED, {
    message: agentSays(messageId, name, '', words),
    history: [asked],
  });

/**
 * A session stopped, as A2A answers a cancel, in the context the harness listed it under.
 * @param name The session's name, the Task's id.
 * @param s The session as the harness listed it, whose `nativeId` is the context.
 */
export const canceledTask = (name: string, s: Sighting) => task(name, s.nativeId ?? '', TaskState.TASK_STATE_CANCELED);

/**
 * The words of a Task's status message, or `undefined` when it has none.
 * @param t The Task.
 */
export const wordsOf = (t: Task) => {
  const part = t.status?.message?.parts.find((p) => p.content?.$case === 'text');
  return part?.content?.$case === 'text' ? part.content.value : undefined;
};

/**
 * An attempt the harness no longer lists, as the journal records it: open → `SUBMITTED`; ended `unstartable` →
 * `REJECTED`; ended succeeded → `COMPLETED`, or `INPUT_REQUIRED` when its task is held open waiting on a person (`waiting`),
 * stopped → `CANCELED`, anything else → `FAILED`. Its context is the id the attempt was recorded with, what it closed with
 * its Artifact; the reason and the rest of the attempt ride in `metadata.attempt`, and a refusal's words in `status.message`.
 * @param name The session's name, the Task's id.
 * @param a The attempt as the journal records it.
 * @param messageId The id of the status message that carries the attempt's error, where it has one.
 * @param waiting Whether the attempt's task is held open waiting on a person; false where not given.
 */
export const taskOfAttempt = (name: string, a: Attempt, messageId: string, waiting = false) => {
  const state =
    a.ended === null
      ? TaskState.TASK_STATE_SUBMITTED
      : a.reason === 'unstartable'
        ? TaskState.TASK_STATE_REJECTED
        : a.ended === 'succeeded'
          ? waiting
            ? TaskState.TASK_STATE_INPUT_REQUIRED
            : TaskState.TASK_STATE_COMPLETED
          : a.ended === 'stopped'
            ? TaskState.TASK_STATE_CANCELED
            : TaskState.TASK_STATE_FAILED;
  const contextId = a.nativeId ?? '';
  return task(name, contextId, state, {
    ...(a.error ? { message: agentSays(messageId, name, contextId, a.error) } : {}),
    ...(a.closeout !== undefined ? { artifacts: [closeoutArtifact(a.closeout)] } : {}),
    metadata: { attempt: clean(a) },
  });
};

/** What a remote agent's Task, one the runtime did not make, waits for in an interrupted state, in A2A's word for it. */
const WAITS: ReadonlyMap<TaskState, string> = new Map([
  [TaskState.TASK_STATE_INPUT_REQUIRED, 'input'],
  [TaskState.TASK_STATE_AUTH_REQUIRED, 'authentication'],
]);

/**
 * What a remote agent's Task says of its session, as a sighting. Its id is the session's, and its context the
 * conversation's (`nativeId`), which a later turn continues. Its state is the Task's, passed through by name (`nameOf`):
 * the lifecycle reads A2A's words, so there is nothing to translate. `INPUT_REQUIRED` and `AUTH_REQUIRED` wait on the
 * caller, and `waitingFor` says for what, in A2A's word for it. A state no version of A2A this runtime knows gives,
 * `UNSPECIFIED` among them, says nothing has ended, and reads as `working`: the deadline bounds it.
 *
 * The closing statement is the data part of the last Artifact that has one, and only on a Task that `COMPLETED`: an
 * agent may publish an Artifact while it works, and a statement read then would end the attempt early (`endedOnStatement`).
 * It has no time: the Task was made by this attempt's message, so nothing on it was said before the attempt began,
 * and the engine keeps it whatever the clock says. None, and the end is recorded `closedOut: false`.
 * @param t The remote agent's Task.
 */
export const sightingOfTask = (t: Task) => {
  const state = t.status?.state ?? TaskState.TASK_STATE_UNSPECIFIED;
  const named = nameOf(state) ?? 'working';
  const waiting = WAITS.get(state);
  const payload = named === 'completed' ? statementOf(t.artifacts) : undefined;
  return {
    sessionId: t.id,
    state: named,
    ...(t.contextId ? { nativeId: t.contextId } : {}),
    ...(waiting ? { waitingFor: waiting } : {}),
    ...(payload !== undefined ? { closeout: { payload } } : {}),
  };
};

/** The data part of the last Artifact that carries one, or `undefined`. */
const statementOf = (artifacts: readonly Artifact[]) => {
  for (const a of [...artifacts].reverse()) {
    const data = [...a.parts].reverse().find((p) => p.content?.$case === 'data');
    if (data?.content?.$case === 'data') return data.content.value as unknown;
  }
  return undefined;
};

/**
 * A spawn, as the message a remote agent is sent: the brief its one text part, and in the context of the session it
 * continues, `resumeFrom`, when it continues one. No `taskId`: under A2A a message that names a task continues it, and the
 * agent names a new one itself. The closing statement's schema rides in the metadata under the runtime's extension, for an
 * agent that reads it; the message is not marked with the extension (`messageOf`'s spawn by name), and carries nothing of
 * the local harnesses' (`cwd`, `config`), which a remote agent has no use for.
 * @param r The spawn request.
 * @param messageId The id the message is sent under.
 */
export const remoteMessageOf = (r: SpawnRequest, messageId: string) =>
  ({
    messageId,
    contextId: r.resumeFrom ?? '',
    taskId: '',
    role: Role.ROLE_USER,
    parts: [textPart(r.brief)],
    metadata: r.closeoutSchema === undefined ? undefined : { [RUNTIME_EXTENSION]: { closeoutSchema: r.closeoutSchema } },
    extensions: [],
    referenceTaskIds: [],
  }) satisfies Message;

/**
 * Words for a remote Task that waits on its caller, as A2A's follow-up: a user message on that Task, in its context.
 * @param taskId The id of the remote Task.
 * @param contextId The Task's context.
 * @param text The words said.
 * @param messageId The id the message is sent under.
 */
export const remoteFollowUpOf = (taskId: string, contextId: string, text: string, messageId: string) =>
  ({
    messageId,
    contextId,
    taskId,
    role: Role.ROLE_USER,
    parts: [textPart(text)],
    metadata: undefined,
    extensions: [],
    referenceTaskIds: [],
  }) satisfies Message;

/** A part as a line of text: its words, its data as JSON, or what a file part is called. */
const partText = (p: Part) => {
  const c = p.content;
  if (c?.$case === 'text') return c.value;
  if (c?.$case === 'data') return JSON.stringify(c.value);
  return `(${c?.$case ?? 'empty'} part${p.filename ? ` ${p.filename}` : ''})`;
};

/** How many characters a remote agent's `logs` returns at most: the end of what it said, where its state and its last words are. */
export const LOGS_CHARS = 8_000;

/** How many characters of one part — a message, the status's words, an artifact — a remote agent's `logs` quotes. */
export const LOG_PART_CHARS = 2_000;

/** How many of a remote Task's latest messages its `logs` asks the agent for (GetTask's `historyLength`). */
export const LOG_MESSAGES = 20;

/** The first line of a remote agent's `logs` when anything of it was cut, and where the whole is. */
export const LOGS_CUT =
  "(cut: this is the end of what the agent said, each part and the whole bounded; the session's transcript holds the whole)";

/**
 * What a remote Task holds, as text a person reads, bounded: its messages in order, its Artifacts, then its state and status
 * words, last, so that the end kept always says how it stands. Each part is quoted to `LOG_PART_CHARS`, and the whole kept to
 * its last `LOGS_CHARS` under `LOGS_CUT` when anything was cut — a part, or a history as long as the `asked` messages, which
 * the agent may have read from a longer one.
 * @param t The remote Task, read with the history the agent gave.
 * @param asked How many of the latest messages were asked for (`historyLength`); undefined where the whole history was asked.
 */
export const logsOfTask = (t: Task, asked?: number) => {
  let cut = asked !== undefined && t.history.length >= asked;
  const part = (text: string) => {
    if (text.length > LOG_PART_CHARS) cut = true;
    return quote(text, LOG_PART_CHARS);
  };
  const words = (parts: Part[]) => parts.map((p) => part(partText(p))).join(' ');
  const said = (m: Message) => `${m.role === Role.ROLE_AGENT ? 'agent' : 'user'}: ${words(m.parts)}`;
  const state = TaskState[t.status?.state ?? TaskState.TASK_STATE_UNSPECIFIED].replace(/^TASK_STATE_/, '');
  const text = [
    ...t.history.map(said),
    ...t.artifacts.map((a) => `artifact ${part(a.name || a.artifactId)}: ${words(a.parts)}`),
    `${state}${t.status?.message ? ` — ${words(t.status.message.parts)}` : ''}`,
  ].join('\n');
  return endOf(text, LOGS_CHARS, LOGS_CUT, cut);
};

/**
 * A remote agent's reply, a Message that ended its session with no Task, as its `logs` reads it: bounded as a Task's are.
 * @param reply The agent's words.
 */
export const logsOfReply = (reply: string) => endOf(`agent: ${reply}`, LOGS_CHARS, LOGS_CUT, false);
