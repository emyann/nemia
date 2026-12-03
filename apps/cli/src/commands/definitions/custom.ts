/**
 * `nemia agents custom <name> [--file <path>|-] [--clear] [--repo .]`: a person's custom instructions for one agent — read bare, written
 * from the words `--file` holds (read here, sent as words), removed with `--clear` (null words) — asked of the Agent group's
 * `/api/agents/:name/instructions` on the repository `--repo` names, `nemia`'s the same; and the lines each prints. A file there that
 * does not read is the api's answer in `error`, refused here, exit 2, in its words.
 */
import { AGENTS_CUSTOM_WORDS, type AgentInstructions, type Args } from 'objects';
import { Refused } from '../../refused.ts';
import { asked } from '../../objects.ts';
import { said, switchArg, textArg } from '../requests.ts';
import { onRepo, wordsRead } from './sent.ts';

const COMMAND = AGENTS_CUSTOM_WORDS.name;

/** The store's own agent, whose open session is told of a write or a clear, where a run keeps the words it started with. */
const STORE_AGENT = 'nemia';

/** What a write or a clear says of a run already started. */
const KEPT = 'a run already started keeps the words it was started with';

/** What a write or a clear says of the store's own agent's open session, which no run freezes. */
const TOLD = "her open session is told at the keeper's next beat";

/** What a clear prints. */
const clearedLines = ({ name, file, removed }: AgentInstructions) => [
  removed === true
    ? `${name}: custom instructions removed, ${file} — ${name === STORE_AGENT ? TOLD : KEPT}`
    : `${name} has no custom instructions to remove`,
];

/** What a write prints. */
const writtenLines = ({ name, file }: AgentInstructions) => [
  name === STORE_AGENT
    ? `${name}: custom instructions written to ${file}, told after her instructions in every session she is filed with — ${TOLD}`
    : `${name}: custom instructions written to ${file}, told after its instructions in every run started from now — ${KEPT}`,
];

/** What a read prints: the file and the words; that there are none, and how to set them; or, for a file that does not read, refused. */
function readLines({ name, file, words, error }: AgentInstructions) {
  if (error !== null) throw new Refused(error);
  if (words === null)
    return [`${name} has no custom instructions. Set them with nemia agents custom ${name} --file <path>, or --file - for stdin.`];
  return [file, '', words];
}

/**
 * `nemia agents custom`'s runner: a clear, a write of the words `--file` holds, or a read.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function agentsCustom(args: Args) {
  const name = textArg(args, 'name') ?? '';
  const file = textArg(args, 'file');
  const params = { name };
  if (switchArg(args, 'clear')) {
    said(
      clearedLines(
        await asked(COMMAND, (c) => onRepo(args, (query) => c.agents.putInstructions({ params, query, payload: { words: null } }))),
      ),
    );
    return 0;
  }
  if (file !== undefined) {
    const payload = { words: wordsRead(file, COMMAND) };
    said(writtenLines(await asked(COMMAND, (c) => onRepo(args, (query) => c.agents.putInstructions({ params, query, payload })))));
    return 0;
  }
  said(readLines(await asked(COMMAND, (c) => onRepo(args, (query) => c.agents.instructions({ params, query })))));
  return 0;
}
