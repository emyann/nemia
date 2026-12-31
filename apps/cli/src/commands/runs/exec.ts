/**
 * The runner of `nemia exec`: one line run in a folder of a run by the api, each stream it prints on its own as it comes, and its own exit
 * code. A line not started in the time it was given to wait exits 75, a line ended past its time 124, as `timeout` does, and any other
 * that did not run to an end exits 125, whatever kept it from one, with why on stderr, so a program never takes that for the line's word;
 * its process ending closes the connection, which stops it.
 */
import { DEFAULT_NAMESPACE, ExecEnded, ExecOutput, EXEC_WORDS, execSecretOf, type Args, type SecretValueFrom } from 'objects';
import { Schema } from 'effect';
import { sessionHeaders, urlOf } from '../../client.ts';
import { served } from '../../daemon.ts';
import { Refused } from '../../refused.ts';
import { blocksOf } from '../../watch/watch.ts';
import { listArg, namespaceOfRun, textArg } from '../requests.ts';
import { runOf } from './act.ts';

/** The exit code of a line that did not run to an end: apart from every code of its own a line is likely to give. */
const NOT_RUN = 125;

/** The exit code of a line ended past its time, which asking again would only end again. */
const PAST_ITS_TIME = 124;

const outputIn = Schema.decodeUnknownSync(Schema.fromJsonString(ExecOutput));
const endedIn = Schema.decodeUnknownSync(Schema.fromJsonString(ExecEnded));

/** The words of an answer that is no stream: the message of the Status it holds, else its status alone. */
async function refusedIn(response: Response) {
  const said: unknown = await response.json().catch(() => undefined);
  const message = typeof said === 'object' && said !== null && 'message' in said ? said.message : undefined;
  return typeof message === 'string' ? message : `the daemon answered ${response.status} with no word: nemia service status`;
}

/** The stream `body` printed to its end: how the line ended, or undefined where the stream was cut before it said. */
async function printed(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return undefined;
      const { sent, rest } = blocksOf(text + decoder.decode(value, { stream: true }));
      text = rest;
      for (const { event, data } of sent) {
        if (event === 'ended') return endedIn(data);
        if (event !== 'output') continue;
        const piece = outputIn(data);
        process[piece.stream].write(piece.text);
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/**
 * The exit code of a line taken back before it started, since the machine had no room for it in the time it was given to wait:
 * the code BSD's list of exits keeps for a failure that may pass if tried again, and not 123, which xargs fails with.
 */
const NOT_ADMITTED = 75;

/** The variables `--secret` gives the line, each a key of a Secret, by name; undefined where none is given. */
const secretsGiven = (args: Args) => {
  const given = listArg(args, 'secrets').flatMap((one) => execSecretOf(one) ?? []);
  if (given.length === 0) return undefined;
  return Object.fromEntries(
    given.map(({ as, name, key }) => [as, { valueFrom: { secretKeyRef: { name, key } } } satisfies SecretValueFrom]),
  );
};

/** The line asked of the api and followed: how it ended, or throws why it was not run. */
async function followed(args: Args) {
  const name = runOf(args);
  const namespace = (await namespaceOfRun(EXEC_WORDS.name, name)) ?? DEFAULT_NAMESPACE;
  const base = await served(EXEC_WORDS.name);
  const workdir = textArg(args, 'workdir');
  const timeout = textArg(args, 'timeout');
  const startTimeout = textArg(args, 'startTimeout');
  const memoryRequest = textArg(args, 'memoryRequest');
  const env = secretsGiven(args);
  const response = await fetch(urlOf(base, `/api/namespaces/${encodeURIComponent(namespace)}/runs/${encodeURIComponent(name)}/exec`), {
    method: 'POST',
    headers: { accept: 'text/event-stream', 'content-type': 'application/json', ...sessionHeaders(process.env) },
    body: JSON.stringify({
      command: textArg(args, 'command') ?? '',
      ...(workdir === undefined ? {} : { workdir }),
      ...(timeout === undefined ? {} : { timeoutSeconds: Number(timeout) }),
      ...(startTimeout === undefined ? {} : { startTimeoutSeconds: Number(startTimeout) }),
      ...(memoryRequest === undefined ? {} : { memoryRequest }),
      ...(env === undefined ? {} : { env }),
    }),
  });
  if (!response.ok || response.body === null) throw new Refused(await refusedIn(response));
  return printed(response.body);
}

/**
 * `nemia exec` (`EXEC_WORDS`): the line's own exit code, 75 where it was not started in the time given, 124 past its time, or 125.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function exec(args: Args) {
  try {
    const ended = await followed(args);
    if (ended?.exitCode !== null && ended !== undefined) return ended.exitCode;
    if (ended?.reason === 'NotAdmitted') {
      process.stderr.write(`nemia exec: ${ended.message ?? 'the line was not started in the time it was given'}\n`);
      return NOT_ADMITTED;
    }
    process.stderr.write(
      ended === undefined
        ? 'nemia exec: the stream was cut before the line ended, and the line is stopped: ask again\n'
        : `nemia exec: the line did not run to its end (${ended.reason})\n`,
    );
    if (ended?.reason === 'DeadlineExceeded') return PAST_ITS_TIME;
  } catch (err) {
    process.stderr.write(`nemia exec: ${err instanceof Error ? err.message : String(err)}\n`);
  }
  return NOT_RUN;
}
