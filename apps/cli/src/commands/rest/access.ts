/**
 * A factory's access mode: `nemia access <factory> <record|refuse> [--dry-run]` (`factories.setAccess`), the mode switched and what it
 * refuses, or, with `--dry-run`, only what would be refused, listed from the Ungranted records by who made each call. The switch warns
 * and never blocks. The api takes it from a token the person holds alone.
 */
import { ACCESS_WORDS, type Args, type FactoryAccess } from 'objects';
import { asked } from '../../objects.ts';
import { said, textArg } from '../requests.ts';

/** One kind of call that would be refused, in a line: who made it, where, what it asked, and how often. */
const lineOf = (row: FactoryAccess['refused'][number]) => {
  const { subject, request } = row;
  const place = row.step === null ? '' : ` (step ${row.step}${row.workflow === null ? '' : ` of ${row.workflow}`})`;
  const resource = request.subresource === null ? request.resource : `${request.resource}/${request.subresource}`;
  const word = request.command === null ? '' : `, nemia ${request.command}`;
  return `  ${subject.kind.toLowerCase()} ${subject.name}${place}: ${request.verb} ${resource}${word} — ${row.count} time${row.count === 1 ? '' : 's'}`;
};

/**
 * `nemia access`'s runner: the mode, and the calls a factory at refuse refuses, each to be granted by a rule proposed with
 * `nemia propose` or offered on the factory's Roles page.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function access(args: Args) {
  const factory = textArg(args, 'factory') ?? '';
  const mode = textArg(args, 'mode') === 'refuse' ? 'refuse' : 'record';
  const dryRun = args.dryRun !== undefined;
  const answer = await asked(ACCESS_WORDS.name, (c) =>
    c.factories.setAccess({ params: { name: factory }, payload: { mode }, query: dryRun ? { dryRun: 'All' } : {} }),
  );
  const lines = [
    dryRun
      ? `dry run: ${answer.factory} would be at ${answer.mode}; nothing was written`
      : `${answer.factory} is at ${answer.mode}: ${answer.mode === 'refuse' ? 'a call no role grants is answered 403 and recorded' : 'a call no role grants is answered and recorded'}`,
  ];
  if (answer.refused.length)
    lines.push(
      `warning: ${dryRun ? 'at refuse' : 'now'} ${answer.factory} refuses these calls, which no role grants:`,
      ...answer.refused.map(lineOf),
      `grant each with a Role and RoleBinding sent by nemia propose -f <file> -n ${answer.factory} --title "<one line>", or from the factory's Roles page`,
    );
  said(lines);
  return 0;
}
