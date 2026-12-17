/**
 * A person's custom instructions, written: one file per agent name in their store (`customInstructionsFile`), what they add to an agent
 * they use without rewriting it. Read beside it (`agents/read.store.ts`) by the load (`readCustomInstructions`), which a run does once,
 * at `nemia start`: a write or a clear reaches only the runs started after it, but for the store's own agent, whose keeper tells her open
 * session at its next beat (`nemia/keep.verb.ts`). The one writer of the folder, and its reader for a person's command and the board alike:
 * a name no place has is refused here, read, written or cleared, so both refuse it in the same words.
 */
import fs from 'node:fs';
import path from 'node:path';
import { customInstructionsRefusal } from '../agents/agents.ts';
import { agentsFor, customInstructionsFile, notAFileRefusal, readCustomInstructions } from '../agents/read.store.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';

/** The store's own agent, Nemia, whom no place names: she is built into this package, and her custom instruction is the person's. */
const STORE_AGENT = 'nemia';

/**
 * Whether `name` is the store's own agent (`STORE_AGENT`), whose open session is told her custom instructions, never frozen at a start.
 * @param name The agent's name.
 */
export const isStoreAgent = (name: string) => name === STORE_AGENT;

/**
 * Refuse, as `NotFound`, an agent `name` a run on `repo` could not name: none of the repository's places for agents has it, nor
 * yours in the
 * store `home` (`agentsFor`), and it is not the store's own agent (`STORE_AGENT`); with no repository, none of yours and the builtins. The
 * refusal lists the names there are. A name whose file does not read is one all the same.
 */
function refuseNoAgent(home: string, name: string, repo: string | undefined) {
  if (isStoreAgent(name)) return;
  const at = repo === undefined ? undefined : path.resolve(repo);
  const dir = path.join(at ?? home, 'workflows', '_');
  const names = [...agentsFor(dir, at === undefined ? { home } : { repo: at, home }).keys()].sort();
  if (names.includes(name)) return;
  const where = at === undefined ? 'in yours' : `where a run on ${at} looks for one, nor in yours`;
  throw new NotFound({
    message: `no agent named ${name} ${where} (${path.join(home, 'workflows', 'agents')}). ${names.length ? `The agents there: ${names.join(', ')}.` : 'There are none.'} Name one of them, or the repository it is in.`,
    details: { kind: 'Agent', name },
  });
}

/**
 * The custom instructions for the agent `name` in the store `home`, as `readCustomInstructions` reads them, for a person's command and the
 * board alike. Refused, reading nothing: a name a run on `repo` could not name (`NotFound`).
 * @param home The store's directory.
 * @param name The agent's name.
 * @param repo The repository whose places for agents name it too, or undefined for yours and the builtins alone.
 */
export function customInstructionsFor(home: string, name: string, repo: string | undefined) {
  refuseNoAgent(home, name, repo);
  return readCustomInstructions(home, name);
}

/**
 * Write `text` as the custom instructions for the agent `name` in the store `home`, and the file written. Refused, writing nothing: a name
 * a run on `repo` could not name (`NotFound`), blank text, a frontmatter block (`customInstructionsRefusal`), and anything at the file
 * that is neither a file nor a link (`notAFileRefusal`), which the read refuses too. A link at the file is replaced, never written through.
 * @param home The store's directory.
 * @param name The agent's name.
 * @param text The custom instructions, written trimmed and ended by a newline.
 * @param repo The repository whose places for agents name it too, or undefined for yours and the builtins alone.
 */
export function writeCustomInstructions(home: string, name: string, text: string, repo: string | undefined) {
  refuseNoAgent(home, name, repo);
  const file = customInstructionsFile(home, name);
  if (!text.trim())
    throw new Invalid({
      message: `the custom instructions for ${name} are blank. Write the words the agent is to be told, or remove them: nemia agents custom ${name} --clear.`,
      details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueRequired', field: 'text' }] },
    });
  const refused = customInstructionsRefusal(file, text);
  if (refused !== undefined)
    throw new Invalid({ message: refused, details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueInvalid', field: 'text' }] } });
  const there = fs.lstatSync(file, { throwIfNoEntry: false });
  if (there && !there.isFile() && !there.isSymbolicLink())
    throw new Invalid({
      message: notAFileRefusal(file, name),
      details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueInvalid', field: 'file' }] },
    });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.rmSync(file, { force: true });
  fs.writeFileSync(file, text.trim() + '\n');
  return file;
}

/**
 * Remove the custom instructions for the agent `name` from the store `home`: whether there were any. Refused, removing nothing, for a name
 * a run on `repo` could not name (`NotFound`).
 * @param home The store's directory.
 * @param name The agent's name.
 * @param repo The repository whose places for agents name it too, or undefined for yours and the builtins alone.
 */
export function clearCustomInstructions(home: string, name: string, repo: string | undefined) {
  refuseNoAgent(home, name, repo);
  const file = customInstructionsFile(home, name);
  if (!fs.lstatSync(file, { throwIfNoEntry: false })) return false;
  fs.rmSync(file, { recursive: true, force: true });
  return true;
}
