/**
 * What every hook of the landing's programs does around its own judgement: it works in the run's folder, says on the condition that a
 * command of the factory's waits for the machine's room, and where the world could not be read says why in the program's log and writes
 * nothing, so it is asked again.
 */
import fs from 'node:fs';
import { type Nemia, NemiaError, type Run, type Step, type Was } from '@nemia/sdk';
import { LinkLeft, NotRun, Refusal, saidWhole, Unread } from './command.ts';
import { here, within } from './here.ts';
import { SENT_BACK, type ServedRun, servedOf } from './served.ts';

/** What a hook is handed by the SDK, as far as the landing reads it. */
export type Handed = {
  readonly factory: string;
  readonly stateDirectory: string;
  readonly nemia: Nemia;
  readonly signal: AbortSignal;
  readonly log: (line: string) => void;
  readonly run: Run;
  readonly step: Step;
  readonly try: number;
  readonly was: Was;
};

/** What a hook's judgement is handed. */
export type Judging = {
  readonly served: ServedRun;
  /** The name of the step that waits. */
  readonly step: string;
  readonly tried: number;
  readonly was: Was;
  /** Writes, of the condition being answered, that a command of the factory's waits for the machine's room. */
  readonly held: (said: string) => Promise<void>;
};

/** What a hook says of its condition, as far as this file reads it. */
type Word = {
  readonly status: string;
  readonly reason: string;
  readonly message: string;
  readonly subject?: string;
  readonly link?: string;
};

/** Whether an answer says what was served when the hook was asked, which the SDK then writes nothing of. */
const saysAs = (was: Was, said: Word) =>
  was.status === said.status &&
  (['reason', 'message', 'subject', 'link'] as const).every((field) => (was[field] ?? '') === (said[field] ?? ''));

/**
 * Says a line in the log of the factory the hook at work here serves.
 * @param of The run, and what of it.
 * @param what What is said.
 */
export const logged = (of: string, what: string) => here().log(`${of}: ${what}`);

/**
 * What `work` answers, or where a command of the factory's was not run to its end, or git was not started over a link a session may have
 * left, that it was not and why: it is asked again.
 * @param work What may run one, or git.
 */
export const orNotRun = async <T>(work: () => Promise<T>) => {
  try {
    return await work();
  } catch (err) {
    if (err instanceof NotRun || err instanceof LinkLeft)
      return { status: 'Unknown' as const, reason: 'NotRun' as const, message: saidWhole(err) };
    throw err;
  }
};

/**
 * Answers a condition by `judge`, done in a folder of the run. A condition whose work was sent back is left alone until its try is moved
 * behind.
 * @param name The condition.
 * @param call What the SDK handed the hook.
 * @param folder The folder the judgement is made in; undefined where the run has none to read.
 * @param judge The judgement: what is written, or nothing.
 */
export const answered = async <W extends Word>(
  name: string,
  call: Handed,
  folder: (served: ServedRun) => string | undefined,
  judge: (judging: Judging) => Promise<W | undefined>,
) => {
  const { factory, stateDirectory, nemia, signal, log, step, try: tried, was } = call;
  if (was.status === 'Unknown' && was.reason === SENT_BACK) return undefined;
  const served = servedOf(call.run);
  const id = served.metadata.name;
  const path = ['namespaces', factory, 'runs', id, 'steps', step.name, 'conditions', name].map(encodeURIComponent).join('/');
  const put = (said: Word) => nemia.request('PUT', `/api/${path}`, { ...said, try: tried });
  let told = false;
  const held = async (message: string) => {
    try {
      await put({ status: 'Unknown', reason: 'AwaitingRoom', message });
    } catch (err) {
      throw new Unread(
        `that a command waits for the machine's room could not be written: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    told = true;
  };
  try {
    const cwd = folder(served);
    if (!cwd || !fs.existsSync(cwd)) throw new Unread(`the folder ${cwd ?? '(none)'} to read the repository in does not exist`);
    const said = await within({ cwd, signal, nemia, factory, stateDirectory, log }, () =>
      judge({ served, step: step.name, tried, was, held }),
    );
    if (told && said !== undefined && saysAs(was, said)) await put(said);
    return said;
  } catch (err) {
    if (!(err instanceof Refusal) && !(err instanceof NemiaError)) throw err;
    log(`${id} ${step.name} ${name}: ${err.message}`);
    return undefined;
  }
};
