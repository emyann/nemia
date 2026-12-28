/**
 * `nemia factory search`' runner: the lines of a factory's definitions that match, asked of the api (`factories.search`). Standard output
 * is a line each, `<plural>/<name> <step or file>:<line>:<text>`, a line of a definition's page naming neither; standard error says the
 * version of each definition found, which a proposal of edits to it carries, what was cut and the command that reads the next page.
 */
import { type Args, EDITABLE_KINDS, type EditableKind, RESOURCE_PLURALS } from 'objects';
import { asked } from '../../objects.ts';
import { Refused } from '../../refused.ts';
import { again, pageAfter, printed, queryOf } from '../paged.ts';
import { switchArg, textArg } from '../requests.ts';

/** The kind `--kind` names, none where it is left out; refused where it is none that is searched. */
const kindOf = (args: Args) => {
  const said = textArg(args, 'kind');
  if (said === undefined) return {};
  const kind = EDITABLE_KINDS.find((one) => one === said);
  if (kind === undefined) throw new Refused(`nemia factory search: --kind takes ${EDITABLE_KINDS.join(', ')}, not ${said}`);
  return { kind } satisfies { kind?: EditableKind };
};

/**
 * `nemia factory search <factory> <pattern>`' runner.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const factorySearch = async (args: Args) => {
  const query = {
    ...queryOf(args, ['limit', 'continue']),
    ...kindOf(args),
    pattern: textArg(args, 'pattern') ?? '',
    ...(switchArg(args, 'fixed') ? { fixed: 'true' } : {}),
    ...(switchArg(args, 'ignoreCase') ? { ignoreCase: 'true' } : {}),
  };
  const found = await asked('factory search', (client) =>
    client.factories.search({ params: { name: textArg(args, 'factory') ?? '' }, query }),
  );
  const lines = found.items.map((item) => {
    const part = item.step ?? item.file;
    const object = `${RESOURCE_PLURALS[item.kind]}/${item.name}`;
    return { object, at: `${part === undefined ? object : `${object} ${part}`}:${item.line}`, item };
  });
  const flags = { fixed: '--fixed', ignoreCase: '--ignore-case', kind: '--kind', limit: '--limit' };
  return printed(
    lines.map(({ at, item }) => `${at}:${item.text}`),
    [
      ...new Set(lines.map(({ object, item }) => `${object} is at ${item.resourceVersion}`)),
      ...lines
        .filter(({ item }) => item.cut)
        .map(({ at }) => `${at} is cut: it is too long to print whole, and the match may be past the cut`),
      `${found.items.length} of ${found.total} lines that match`,
      ...pageAfter(found.metadata.continue, (next) => again('factory search', args, ['factory', 'pattern'], flags, next)),
    ],
  );
};
