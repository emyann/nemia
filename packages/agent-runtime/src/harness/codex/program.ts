/**
 * The `codex` a session is run by, where it lies in the host's own Codex home. OpenAI's installer puts each release under that home
 * (`packages/standalone/releases/<release>`, by the link `current`) and only a link to its program on PATH, and a wall keeps the home from
 * every session: so the release alone is given back to read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { programOnPath } from '../harness-bin.ts';
import { holds } from '../wall-holds.ts';
import { codexHome } from './folder.ts';

/** The paths the link `program` goes through to its file, itself first and the file as the disk has it last. */
const hopsOf = (program: string) => {
  const hops = [program];
  for (let at = program; fs.lstatSync(at).isSymbolicLink(); hops.push(at))
    at = path.resolve(fs.realpathSync(path.dirname(at)), fs.readlinkSync(at));
  return [...hops, fs.realpathSync(program)];
};

/** What the program at `hop` needs to be read inside `home`: the folder around its `bin`, or its own, never the home; none outside it. */
const releaseIn = (home: string, hop: string) => {
  const folder = path.dirname(hop);
  const tree = path.basename(folder) === 'bin' ? path.dirname(folder) : folder;
  return [tree, folder, hop].find((p) => p !== home && holds(home, p));
};

/**
 * What a walled session reads of the host's Codex home to run its `codex`: the program's release, by each path its links name it by, and
 * nothing where the program lies elsewhere or is not there.
 * @param program The program a session is run by: its path, or `codex` for the one on PATH.
 */
export const codexProgramReads = (program: string) => {
  const at = path.isAbsolute(program) ? program : programOnPath(program);
  if (at === undefined) return [];
  const home = codexHome();
  const homes = [...new Set([home, fs.existsSync(home) ? fs.realpathSync(home) : home])];
  return [...new Set(hopsOf(at).flatMap((hop) => homes.flatMap((h) => releaseIn(h, hop) ?? [])))];
};
