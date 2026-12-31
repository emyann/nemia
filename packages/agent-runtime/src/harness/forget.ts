/**
 * What every harness's `forget` (`RunnerOps.forget`) and `kept` (`RunnerOps.kept`) share: the files it keeps of a session,
 * removed or, dry, only listed, what it leaves that is not its own, and the same files named for a measure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { RunnerError } from './error.ts';
import type { SessionKept } from './seam.ts';

/**
 * The folder at `at` and each one in it given its owner's read, write and search back; nothing for a link, a file or none.
 * @param at The folder, whatever modes a session left it.
 */
export const givenBack = (at: string) => {
  const stat = fs.lstatSync(at, { throwIfNoEntry: false });
  if (!stat?.isDirectory()) return;
  if ((stat.mode & 0o700) !== 0o700) fs.chmodSync(at, 0o700);
  for (const entry of fs.readdirSync(at, { withFileTypes: true })) if (entry.isDirectory()) givenBack(path.join(at, entry.name));
};

/**
 * Removes what is at `at`, whole: a folder with all in it, whatever modes the session that wrote it left there, and a link itself, never
 * what it leads to. Nothing there is no error.
 * @param at The path to remove, which no session still writes in.
 */
export const removeWhole = (at: string) => {
  givenBack(at);
  fs.rmSync(at, { recursive: true, force: true });
};

/**
 * The answer of the harness `harness`'s `forget`: each of `files` that is there, removed unless `dry`, a folder with all in it and a
 * link itself, never what it leads to, and what `left` names, asked as the files are. A file already gone is no error, and not in the
 * answer; one that cannot be removed fails the verb.
 * @param harness The harness's name, which a failure is worded by.
 * @param files The session's files and folders to remove.
 * @param left Names what is left of the session that is not removed, asked once the files are.
 * @param dry Whether only to say what would be removed, removing nothing.
 */
export const forgetFiles = (harness: string, files: readonly string[], left: () => readonly string[], dry: boolean) =>
  Effect.try({
    try: () => {
      const there = files.filter((file) => fs.lstatSync(file, { throwIfNoEntry: false }) !== undefined);
      if (!dry) for (const file of there) removeWhole(file);
      return { files: there, left: [...left()] };
    },
    catch: (cause) => new RunnerError({ verb: 'forget', message: `${harness}: ${cause instanceof Error ? cause.message : String(cause)}` }),
  });

/**
 * The answer of the harness `harness`'s `kept`: for each of `sessions`, the paths `of` names for it that are there, its `output`
 * apart where `of` names one, and no key for a session with none. `of` is asked once a session; a throw fails the verb.
 * @param harness The harness's name, which a failure is worded by.
 * @param sessions The sessions asked about.
 * @param of Names a session's files, its records and its output, asked once a session.
 */
export const keptOf = <S extends { name: string }>(harness: string, sessions: readonly S[], of: (session: S) => SessionKept) =>
  Effect.try({
    try: () => {
      const kept: Record<string, SessionKept> = {};
      for (const session of sessions) {
        const { files, records, output } = of(session);
        const isThere = (file: string) => fs.existsSync(file);
        const there: SessionKept = {
          files: files.filter(isThere),
          records: records.filter((record) => isThere(record.path)),
          ...(output === undefined ? {} : { output: output.filter(isThere) }),
        };
        if (there.files.length || there.records.length || there.output?.length) kept[session.name] = there;
      }
      return kept;
    },
    catch: (cause) => new RunnerError({ verb: 'kept', message: `${harness}: ${cause instanceof Error ? cause.message : String(cause)}` }),
  });
