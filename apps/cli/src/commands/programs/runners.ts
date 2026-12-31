/**
 * The runners of `nemia programs`: what a factory's program printed, and one started again, asked of the api through the objects' client.
 * Of a log, standard output holds
 * the lines alone, so they can be piped; standard error says which start printed them, whether it still runs, the commands that read
 * the lines before and after them, and where those before are no longer kept.
 */
import type { Args, ProgramCommand, ProgramLog } from 'objects';
import { asked } from '../../objects.ts';
import { said, textArg } from '../requests.ts';
import type { Runner } from '../runner.ts';

/** The command that reads the same program's lines at the `place` a flag names, or its last ones, as many as were asked. */
const again = (args: Args, ...place: [] | [flag: '--before' | '--from', position: string]) => {
  const limit = textArg(args, 'limit');
  const words = [textArg(args, 'factory') ?? '', textArg(args, 'program') ?? '', ...place];
  return ['nemia programs log', ...words, ...(limit === undefined ? [] : ['--limit', limit])].join(' ');
};

/**
 * What a page says beside its lines: the start they are of, the commands of the pages beside it, and what is no longer kept.
 * @param args The command's arguments, which its commands repeat.
 * @param log The page read.
 */
export const besideLines = (args: Args, log: ProgramLog) => {
  if (log.attempt === null) return ['the program has not started yet'];
  if (log.gone && log.next === undefined)
    return [`what start ${log.attempt} printed is no longer kept`, `the latest start: ${again(args)}`];
  return [
    `start ${log.attempt}, ${log.running ? 'still running' : 'ended'}`,
    ...(log.gone ? ['earlier lines are no longer kept'] : []),
    ...(log.before === undefined ? [] : [`earlier: ${again(args, '--before', log.before)}`]),
    ...(log.next === undefined ? [] : [`later: ${again(args, '--from', log.next)}`]),
  ];
};

/** `nemia programs log`. */
const log: Runner = async (args) => {
  const [attempt, before, from, limit] = (['attempt', 'before', 'from', 'limit'] as const).map((key) => textArg(args, key));
  const read = await asked('programs log', (client) =>
    client.programs.log({
      params: { namespace: textArg(args, 'factory') ?? '', name: textArg(args, 'program') ?? '' },
      query: {
        ...(attempt === undefined ? {} : { attempt }),
        ...(before === undefined ? {} : { before }),
        ...(from === undefined ? {} : { from }),
        ...(limit === undefined ? {} : { limit }),
      },
    }),
  );
  for (const line of read.lines) process.stdout.write(`${line}\n`);
  for (const line of besideLines(args, read)) process.stderr.write(`${line}\n`);
  return 0;
};

/** `nemia programs restart`: the program started again, and where it stands now. */
const restart: Runner = async (args) => {
  const params = { namespace: textArg(args, 'factory') ?? '', name: textArg(args, 'program') ?? '' };
  const { status } = await asked('programs restart', (client) => client.programs.restart({ params }));
  const words = status?.message === undefined ? '' : `: ${status.message}`;
  said([`${params.name} of ${params.namespace} is ${status?.phase ?? 'Pending'}${words}`]);
  return 0;
};

/** Each command of the group by its name. */
export const PROGRAM_RUNNERS: Readonly<Record<ProgramCommand, Runner>> = { 'programs log': log, 'programs restart': restart };
