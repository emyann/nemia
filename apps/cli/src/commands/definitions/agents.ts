/**
 * The agents' reads, each asked of the api's Agent group in `default`: `nemia agents card` (the A2A card on stdout, what it is not on
 * stderr), and `nemia agents sources` (the agent files the store knows of); and the lines each prints of what the api answers.
 */
import { AGENTS_CARD_WORDS, AGENTS_SOURCES_WORDS, DEFAULT_NAMESPACE, type AgentSource, type AgentSources, type Args } from 'objects';
import { asked } from '../../objects.ts';
import { pathSent, said, textArg } from '../requests.ts';
import { onRepo } from './sent.ts';

/**
 * `nemia agents card <name>`'s runner: the card printed as JSON, and on stderr that it is a card, not an address.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function agentsCard(args: Args) {
  const name = textArg(args, 'name') ?? '';
  const origin = textArg(args, 'from');
  const from = origin !== undefined ? { origin } : {};
  const answer = await asked(AGENTS_CARD_WORDS.name, (c) =>
    onRepo(args, (repo) => c.agents.card({ params: { namespace: DEFAULT_NAMESPACE, name }, query: { ...repo, ...from } })),
  );
  said([JSON.stringify(answer.card, null, 2)]);
  process.stderr.write(
    `${name} (${answer.from ?? origin ?? 'repo'}) — a card, not an address: nothing here serves this agent over A2A, so it declares no interfaces and no security schemes.\n`,
  );
  return 0;
}

/** The heading of the agents of one folder: the repository's, the library's, or the one named. */
const headingOf = ({ place, repo, dir }: AgentSource) =>
  place === 'repository' ? `${dir}  (the repository ${repo})` : place === 'library' ? `${dir}  (your library)` : dir;

/** `nemia agents sources`' lines: the agents of each folder under its heading, then how to copy one; or that there is none. */
function sourcesLines({ sources }: AgentSources) {
  if (!sources.length)
    return ['no agent file found in the repositories the store knows, nor in your library: name a folder of them with --path <folder>.'];
  const lines: string[] = [];
  let heading = '';
  for (const source of sources) {
    const now = headingOf(source);
    if (now !== heading) lines.push(...(heading ? [''] : []), now);
    heading = now;
    lines.push(
      source.error === null
        ? `  ${source.name}  ${source.description ?? 'no description'}  ${source.file}`
        : `  ${source.name}  does not read: ${source.error.split('\n')[0]}  ${source.file}`,
    );
  }
  return [...lines, '', 'copy one into your library: nemia copy agents/<name> --file <file>'];
}

/**
 * `nemia agents sources`' runner: the folder `--path` names a path on the daemon's machine.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function agentsSources(args: Args) {
  const at = textArg(args, 'path');
  const query = at === undefined ? {} : { path: pathSent(at) };
  said(sourcesLines(await asked(AGENTS_SOURCES_WORDS.name, (c) => c.agents.sources({ query }))));
  return 0;
}
