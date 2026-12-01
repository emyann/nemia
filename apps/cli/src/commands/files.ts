/**
 * The person's files, read on the client's machine as text: a file that cannot be read is refused, exit 2, naming the file and what to do.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Refused } from '../refused.ts';

/**
 * The text of `file`, for the command `command` names; refused, naming the file, where it cannot be read.
 * @param file The path of the file to read.
 * @param command The command's name, said in the refusal.
 */
export function textOf(file: string, command: string) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    throw new Refused(
      `nemia ${command} cannot read ${path.resolve(file)}: ${err instanceof Error ? err.message : String(err)}. Name a file that is there.`,
    );
  }
}
