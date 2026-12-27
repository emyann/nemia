/**
 * The runners of `nemia daemon log`: what the daemon printed, asked of the api through the objects' client. Standard output holds the
 * lines alone, so they can be piped; standard error says where the log is kept, and the commands that read the lines before and after them.
 */
import type { Args, DaemonCommand } from 'objects';
import { asked } from '../../objects.ts';
import { textArg } from '../requests.ts';
import type { Runner } from '../runner.ts';

/** The command that reads the log at the place `flag` names, as many lines as were asked. */
const again = (args: Args, flag: '--before' | '--from', position: string) => {
  const limit = textArg(args, 'limit');
  return ['nemia daemon log', flag, position, ...(limit === undefined ? [] : ['--limit', limit])].join(' ');
};

/** `nemia daemon log`. */
const log: Runner = async (args) => {
  const [before, from, limit] = (['before', 'from', 'limit'] as const).map((key) => textArg(args, key));
  const read = await asked('daemon log', (client) =>
    client.server.daemonLog({
      query: {
        ...(before === undefined ? {} : { before }),
        ...(from === undefined ? {} : { from }),
        ...(limit === undefined ? {} : { limit }),
      },
    }),
  );
  for (const line of read.lines) process.stdout.write(`${line}\n`);
  process.stderr.write(`kept in ${read.source === 'journal' ? `the journal, under ${read.name}` : read.name}\n`);
  if (read.before !== undefined) process.stderr.write(`earlier: ${again(args, '--before', read.before)}\n`);
  if (read.next !== undefined) process.stderr.write(`later: ${again(args, '--from', read.next)}\n`);
  return 0;
};

/** Each command of the group by its name. */
export const DAEMON_RUNNERS: Readonly<Record<DaemonCommand, Runner>> = { 'daemon log': log };
