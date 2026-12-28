/**
 * `nemia record <run> [--include <parts>] [--json]`, its words parsed against `objects`' `RECORD_WORDS`, read from the api through the
 * objects' client (`GET /api/runs/:name/record`): the run's record, the lines kept beside it, what a run started with `--from <run>`
 * would be handed of it, where its time went (the timeline) and what it changed, the parts `--include` names (the record where none),
 * printed as YAML, or JSON with `--json`. The run as one
 * object is `nemia get runs/<run> -o json`.
 */
import type { Args } from 'objects';
import { answered } from '../commands/answer.ts';
import { textArg } from '../commands/requests.ts';

/**
 * `nemia record`'s runner: the run's record and what is kept beside it, in the parts asked.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const record = (args: Args) => {
  const include = textArg(args, 'include');
  return answered('record', args, (c) =>
    c.runs.record({ params: { name: textArg(args, 'runId') ?? '' }, query: include === undefined ? {} : { include } }),
  );
};
