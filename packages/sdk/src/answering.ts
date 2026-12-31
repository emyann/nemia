/**
 * The half of a running program that answers conditions and duties. It keeps each run its hooks may answer as it stands, by a watch of
 * the runs and, as the backstop, a list of them read again; whatever woke it, what is asked is decided from the run as it stands
 * (`asks.ts`). Hooks of different runs run side by side, and those of one run one at a time.
 */
import { isDeepStrictEqual } from 'node:util';
import type { Run as ServedRun, RunConditionWrite, RunDutyWrite } from 'objects';
import { type AnswerEnded, askAgainAfter, askDue, type Said as Words, writeDue } from './asks.ts';
import { NemiaError } from './error.ts';
import type { ConditionHook, DutyHook } from './program.ts';
import { type Asked, conditionAsked, dutyAsked } from './questions.ts';
import type { Answer, Call, DutyAnswer, SettingTypes, Was } from './types.ts';
import { UNREAD_MS, REOPEN_MS, type Working, callFor, messageOf, outage, start } from './working.ts';

/** How often the runs are read again whole, whatever the watch said. */
const BACKSTOP_MS = 30_000;

/** The runs of a selection, and the questions each asks. */
type Source = { readonly selector: string; readonly asked: (run: ServedRun) => readonly Asking[]; readonly runs: Map<string, ServedRun> };

/** One question of a run and how its hook is called. */
type Asking = Asked & { readonly call: (handed: Call<SettingTypes>, run: ServedRun, was: Was) => unknown };

/** What the program remembers of a question, for as long as its run is followed. */
type Kept = {
  /** Before this the question is left alone. */
  notBefore: number;
  /** How many times in a row its hook threw. */
  throws: number;
  /** What was last written of it, which the api may not serve yet, and which no duty's read serves whole. */
  wrote: Words | undefined;
};

/** The runs a program answers: the unfinished ones where it writes conditions, and those that owe each of its duties. */
const sourcesOf = (conditions: readonly ConditionHook[], duties: readonly DutyHook[]) => {
  const unfinished = {
    selector: 'status.state!=finished',
    runs: new Map(),
    asked: (run) =>
      conditions.flatMap((hook) =>
        conditionAsked(run, hook).map(({ step, ...asked }) => ({
          ...asked,
          step,
          call: (handed, now, was) => hook.hook({ ...handed, run: now, step, try: asked.try, was }),
        })),
      ),
  } satisfies Source;
  const owed = duties.map(
    (hook) =>
      ({
        selector: `status.owes=${hook.name}`,
        runs: new Map(),
        asked: (run) =>
          dutyAsked(run, hook).map((asked) => ({
            ...asked,
            call: (handed, now, was) => hook.hook({ ...handed, run: now, try: asked.try, was }),
          })),
      }) satisfies Source,
  );
  return [...(conditions.length === 0 ? [] : [unfinished]), ...owed] satisfies Source[] as Source[];
};

/** Whether `err` is the api refusing an answer to an earlier try. */
const isEarlierTry = (err: unknown) => err instanceof NemiaError && err.code === 409;

/** The seconds an answer asks to wait, in milliseconds; null where it names none. */
const againOf = (answer: Answer | DutyAnswer | null | undefined) =>
  answer && 'again' in answer && answer.again !== undefined ? Math.round(answer.again * 1000) : null;

/** The body that writes `answer` of a condition or a duty, for the try `tried`. */
const bodyOf = (answer: Answer | DutyAnswer, tried: number) => {
  const { again: _again, ...said } = answer as Answer & { readonly again?: number };
  return { ...said, try: tried, message: said.message ?? '' } as RunConditionWrite & RunDutyWrite;
};

/** Writes an answer, where it says anything not served already. */
const write = async ({ api, log }: Working, name: string, asking: Asking, memory: Kept, answer: Answer | DutyAnswer, about: string) => {
  const body = bodyOf(answer, asking.try);
  const { wrote } = memory;
  const served =
    wrote !== undefined && asking.kind === 'duty' && wrote.status === asking.was.status
      ? { ...wrote, message: asking.was.message }
      : asking.was;
  if (!writeDue(served, body, isDeepStrictEqual(asking.remedies, body.remedies ?? []))) return;
  if (asking.step === undefined) await api.writeDuty(name, asking.name, body);
  else await api.writeCondition(name, asking.step.name, asking.name, body);
  memory.wrote = body;
  log(`${about}: ${body.status}${body.reason === undefined ? '' : ` (${body.reason})`}`);
};

/** Asks one question of a run and writes what its hook answers, and says when it is due again. */
const ask = async (working: Working, name: string, run: ServedRun, asking: Asking, memory: Kept) => {
  const { clock, log, signal } = working;
  const about = `${name}${asking.step === undefined ? '' : ` ${asking.step.name}`} ${asking.name}, try ${asking.try}`;
  const rest = (ended: AnswerEnded) => {
    memory.throws = ended.kind === 'threw' ? ended.throws : 0;
    memory.notBefore = clock.now() + askAgainAfter(ended);
  };
  const handed = await callFor(working, about);
  if (handed === null) {
    memory.notBefore = clock.now() + UNREAD_MS;
    return;
  }
  try {
    const answer = (await asking.call(handed, run, asking.was)) as Answer | DutyAnswer | null | undefined;
    if (answer !== undefined && answer !== null) await write(working, name, asking, memory, answer, about);
    rest({ kind: 'answered', again: againOf(answer) });
  } catch (err) {
    if (signal.aborted) return;
    if (isEarlierTry(err)) log(`${about}: skipped: ${messageOf(err)}`);
    else log(`${about}: ${messageOf(err)}`);
    rest(isEarlierTry(err) ? { kind: 'answered', again: null } : { kind: 'threw', throws: memory.throws + 1 });
  }
};

/**
 * What asks the questions of the runs in `sources`: `look` asks what a run is due, and wakes for what is due later; `gone` forgets a run
 * that left a selection.
 */
const askerOf = (working: Working, sources: readonly Source[]) => {
  const { clock, failed, signal } = working;
  const kept = new Map<string, Map<string, Kept>>();
  const calling = new Set<string>();
  const wakes = new Map<string, { readonly at: number; readonly off: AbortController }>();

  const keptOf = (run: string, key: string) => {
    const ofRun = kept.get(run) ?? new Map<string, Kept>();
    kept.set(run, ofRun);
    const one = ofRun.get(key) ?? { notBefore: 0, throws: 0, wrote: undefined };
    ofRun.set(key, one);
    return one;
  };

  const askingsOf = (name: string) =>
    sources.flatMap(({ runs, asked }) => {
      const run = runs.get(name);
      return run === undefined
        ? []
        : asked(run).map((asking) => {
            const memory = keptOf(name, asking.key);
            const wrote = memory.wrote?.status;
            const ended = wrote === 'True' || (wrote === 'False' && asking.kind === 'condition');
            return { run, asking, memory, status: ended ? wrote : asking.status };
          });
    });

  const wakeAt = (name: string, at: number) => {
    const set = wakes.get(name);
    if (set !== undefined && set.at <= at) return;
    set?.off.abort();
    const off = new AbortController();
    wakes.set(name, { at, off });
    void clock
      .sleep(Math.max(0, at - clock.now()), AbortSignal.any([signal, off.signal]))
      .then(() => {
        if (off.signal.aborted || signal.aborted) return;
        wakes.delete(name);
        look(name);
      })
      .catch(failed);
  };

  const look = (name: string) => {
    if (signal.aborted || calling.has(name)) return;
    const now = clock.now();
    const open = askingsOf(name)
      .map((one) => ({
        ...one,
        due: (at: number) => askDue({ ...one.asking, status: one.status, calling: false, now: at, notBefore: one.memory.notBefore }),
      }))
      .filter(({ due }) => due(Infinity))
      .sort((a, b) => a.memory.notBefore - b.memory.notBefore);
    const next = open[0];
    if (next === undefined) return;
    if (!next.due(now)) return wakeAt(name, next.memory.notBefore);
    calling.add(name);
    start(working, async () => {
      await ask(working, name, next.run, next.asking, next.memory);
      calling.delete(name);
      if (!sources.some(({ runs }) => runs.has(name))) kept.delete(name);
      look(name);
    });
  };

  const gone = ({ runs }: Source, name: string) => {
    runs.delete(name);
    if (calling.has(name) || sources.some((one) => one.runs.has(name))) return;
    kept.delete(name);
    wakes.get(name)?.off.abort();
    wakes.delete(name);
  };

  return { look, gone };
};

/** What asks the questions of the runs. */
type Asker = ReturnType<typeof askerOf>;

/** Keeps the runs of one selection as they stand until the program is stopped or leaves the factory, looking at each as it moves. */
const follow = async (working: Working, source: Source, { look, gone }: Asker) => {
  const { api, clock, signal } = working;
  const { runs, selector } = source;
  const { well, ended } = outage(working, `the runs (${selector})`);
  let moved = new Set<string>();

  const list = async () => {
    moved = new Set();
    const { items, version } = await api.runs(selector);
    const held = new Set(items.map((run) => run.metadata.name));
    for (const run of items) if (!moved.has(run.metadata.name)) runs.set(run.metadata.name, run);
    for (const name of runs.keys()) if (!held.has(name) && !moved.has(name)) gone(source, name);
    for (const name of runs.keys()) look(name);
    return version;
  };

  const watch = async (version: string | undefined) => {
    for await (const { type, object } of api.watchRuns(selector, version)) {
      well();
      if (type === 'BOOKMARK') continue;
      const { name } = object.metadata;
      moved.add(name);
      if (type === 'DELETED') gone(source, name);
      else {
        runs.set(name, object);
        look(name);
      }
    }
    return 'the watch closed';
  };

  while (!signal.aborted) {
    try {
      const version = await list();
      const over = new AbortController();
      const watched = watch(version)
        .catch(messageOf)
        .finally(() => over.abort());
      while (!over.signal.aborted && !signal.aborted) {
        await clock.sleep(BACKSTOP_MS, AbortSignal.any([signal, over.signal]));
        if (!over.signal.aborted && !signal.aborted) await list().catch((err: unknown) => ended(messageOf(err)));
      }
      ended(await watched);
    } catch (err) {
      ended(messageOf(err));
    }
    await clock.sleep(REOPEN_MS, signal);
  }
};

/**
 * Follows the runs and answers them until the program is stopped or leaves the factory.
 * @param working The program.
 */
export const answering = async (working: Working) => {
  const sources = sourcesOf(working.said.conditions, working.said.duties);
  const asker = askerOf(working, sources);
  await Promise.all(sources.map((source) => follow(working, source, asker)));
};
