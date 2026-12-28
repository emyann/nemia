/**
 * The runners of `nemia repo`: the reads of a factory's repository at one commit, asked of the api through the objects' client. Standard
 * output holds what was asked alone, so it can be piped: a path a line (a folder's closed by `/`), a file's lines, `path:line:text`, or a
 * commit a line. Standard error says the commit read, how fresh the copy is, what was cut and the command that reads the next page.
 */
import type { Args, RepoCommand, RepositoryAt } from 'objects';
import { asked } from '../../objects.ts';
import { again, pageAfter, printed, queryOf } from '../paged.ts';
import { switchArg, textArg } from '../requests.ts';
import type { Runner } from '../runner.ts';

/** The volume a command names, as the api's path does. */
const paramsOf = (args: Args) => ({ namespace: textArg(args, 'factory') ?? '', name: textArg(args, 'volume') ?? '' });

/** What a read says beside its lines: the commit, how fresh the copy is, and the lines of `more`. */
const beside = (at: RepositoryAt, more: readonly string[]) => [
  `read at ${at.commit}${at.ref === undefined ? '' : ` (${at.ref})`}${at.fetchedAt === undefined ? '' : `, the base branch last fetched ${at.fetchedAt}`}`,
  ...(at.unfetched === undefined ? [] : [`the base branch could not be fetched just now: ${at.unfetched}`]),
  ...more,
];

/** `nemia repo files`. */
const files: Runner = async (args) => {
  const query = queryOf(args, ['path', 'match', 'ref', 'run', 'limit', 'continue']);
  const read = await asked('repo files', (client) => client.volumes.files({ params: paramsOf(args), query }));
  const next = (word: readonly string[]) =>
    again('repo files', args, ['factory', 'volume', 'path'], { match: '--match', limit: '--limit' }, word);
  return printed(
    read.items.map((item) => (item.kind === 'directory' ? `${item.path}/` : item.path)),
    beside(read.at, [`${read.items.length} of ${read.total}`, ...pageAfter(read.metadata.continue, next)]),
  );
};

/** `nemia repo lines`. */
const lines: Runner = async (args) => {
  const query = queryOf(args, ['ref', 'run', 'from', 'limit']);
  const params = { ...paramsOf(args), file: textArg(args, 'file') ?? '' };
  const answer = await asked('repo lines', (client) => client.volumes.lines({ params, query }));
  const cut = answer.lines.filter((line) => line.cut).map((line) => `line ${line.line} is cut: it is too long to print whole`);
  const on =
    answer.next === undefined
      ? []
      : [
          `more: ${again('repo lines', args, ['factory', 'volume', 'file'], { limit: '--limit' }, ['--ref', answer.at.commit, '--from', String(answer.next)])}`,
        ];
  return printed(
    answer.lines.map((line) => line.text),
    beside(answer.at, [...cut, ...on]),
  );
};

/** `nemia repo search`. */
const search: Runner = async (args) => {
  const query = {
    ...queryOf(args, ['match', 'ref', 'run', 'limit', 'continue']),
    pattern: textArg(args, 'pattern') ?? '',
    ...(switchArg(args, 'fixed') ? { fixed: 'true' } : {}),
    ...(switchArg(args, 'ignoreCase') ? { ignoreCase: 'true' } : {}),
  };
  const found = await asked('repo search', (client) => client.volumes.search({ params: paramsOf(args), query }));
  const cut = found.items
    .filter((item) => item.cut)
    .map((item) => `${item.path}:${item.line} is cut: it is too long to print whole, and the match may be past the cut`);
  const flags = { fixed: '--fixed', ignoreCase: '--ignore-case', match: '--match', limit: '--limit' };
  const next = (word: readonly string[]) => again('repo search', args, ['factory', 'volume', 'pattern'], flags, word);
  return printed(
    found.items.map((item) => `${item.path}:${item.line}:${item.text}`),
    beside(found.at, [...cut, `${found.items.length} of ${found.total} lines that match`, ...pageAfter(found.metadata.continue, next)]),
  );
};

/** `nemia repo log`. */
const log: Runner = async (args) => {
  const query = queryOf(args, ['path', 'ref', 'run', 'limit', 'continue']);
  const history = await asked('repo log', (client) => client.volumes.commits({ params: paramsOf(args), query }));
  const next = (word: readonly string[]) => again('repo log', args, ['factory', 'volume', 'path'], { limit: '--limit' }, word);
  return printed(
    history.items.map((item) => `${item.commit} ${item.date} ${item.author}: ${item.message.split('\n', 1).join('')}`),
    beside(history.at, pageAfter(history.metadata.continue, next)),
  );
};

/** Each command of the group by its name. */
export const REPO_RUNNERS: Readonly<Record<RepoCommand, Runner>> = {
  'repo files': files,
  'repo lines': lines,
  'repo search': search,
  'repo log': log,
};
