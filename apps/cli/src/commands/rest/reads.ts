/**
 * The rest of the store's plain reads, each one endpoint asked and its answer printed: `nemia logs <runId> <step> [--tail <n>]`
 * (`steps.log`), the step's session output, as
 * many of its last lines as the api answers; and `nemia memory [<fact>]` (`nemia.memory`), the facts Nemia keeps or one
 * fact's words.
 */
import { type Args, LOG_TAIL, LOGS_WORDS, MEMORY_WORDS, NemiaMemory } from 'objects';
import { asked } from '../../objects.ts';
import { said, textArg } from '../requests.ts';

/** The text under `key`, which the spec requires: refused by the parse before a runner where it is left out. */
const required = (args: Args, key: string) => textArg(args, key) ?? '';

/**
 * `nemia logs <runId> <step> [--tail <n>]`'s runner: the step's session output, its last `--tail` lines, `LOG_TAIL.most` where none is
 * given, or that it has not run yet where it
 * has none; where the api left lines out, stderr says so.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function logs(args: Args) {
  const runId = required(args, 'runId');
  const step = required(args, 'step');
  const tail = textArg(args, 'tail');
  const log = await asked(LOGS_WORDS.name, (c) => c.steps.log({ params: { runId, step }, query: { tail: tail ?? String(LOG_TAIL.most) } }));
  said(log.lines.length ? log.lines : [`${step} has not run yet`]);
  if (log.truncated)
    process.stderr.write(
      `nemia logs: its first lines are left out, past the last ${log.lines.length} (at most ${LOG_TAIL.most} are answered)\n`,
    );
  return 0;
}

/**
 * What `nemia memory` prints: one fact's words, or the facts she keeps and where.
 * @param data What the api answers of her memory: one fact's words, or the facts she keeps and their folder.
 */
const memoryLines = (data: typeof NemiaMemory.Type) => {
  if (data.fact !== null) return data.fact.text.replace(/\n$/, '').split('\n');
  if (!data.facts.length) return [`Nemia keeps no fact yet (${data.dir}).`];
  return [`Nemia keeps ${data.facts.length} fact${data.facts.length === 1 ? '' : 's'} in ${data.dir}:`, ...data.facts.map((f) => `  ${f}`)];
};

/**
 * `nemia memory [<fact>]`'s runner: bare, the facts she keeps (`nemia.memory`); given one, its words (`nemia.memory?fact=`).
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function memory(args: Args) {
  const fact = textArg(args, 'fact');
  const data = await asked(MEMORY_WORDS.name, (c) => c.nemia.memory({ query: fact === undefined ? {} : { fact } }));
  said(memoryLines(data));
  return 0;
}
