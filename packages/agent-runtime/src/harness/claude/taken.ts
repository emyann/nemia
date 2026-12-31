/**
 * What a walled Claude Code session is given of the host's config folder and what the host takes back of it. The session runs under a
 * config folder of its own (`SpawnRequest.sessionFolder`), so what it writes there, a setting, a server or a folder's trust, is obeyed by
 * no other session and no `claude` the engine runs. The host makes it ready before the session starts (`claudeFolderReady`), with the trust
 * the host's folder holds and the conversation it resumes, and once nothing of the session runs any more takes back that one conversation
 * and removes the folder (`recordsTaken`, by `harness/taken.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { removeWhole } from '../forget.ts';
import type { SpawnRequest } from '../seam.ts';
import { besideFolder, fileCopied, folderAt, folderCopied, recordsTakenBy, replacementSettled, takenBackBy } from '../taken.ts';
import { claudeFolderPrepared } from './folder.ts';
import { claudeOwnTranscript, claudeTranscriptCarried, claudeTranscriptFile } from './transcript.ts';
import { claudeConfigFile, claudeTrustGiven } from './trust.ts';

/** The folder Claude Code keeps beside the transcript `file`, named by the same id. */
const besideOf = (file: string) => file.slice(0, -'.jsonl'.length);

/** The conversation whose transcript is `from` copied to `to`: the folder beside it first, so a transcript there says all of it is. */
const conversationCopied = (from: string, to: string) => {
  folderAt(path.dirname(to));
  folderCopied(besideOf(from), besideOf(to));
  fileCopied(from, to);
};

/** Where the transcript `file` goes under the config folder `folder`: the same project's folder. */
const under = (folder: string, file: string) => path.join(folder, 'projects', path.basename(path.dirname(file)), path.basename(file));

/**
 * The config folder the session of `r` runs under made ready on the host, before it starts. A walled one's own is made anew, holding the
 * trust the host's folder holds, no server and no other key, and the conversation it resumes: the one in the folder it had already, for a
 * session taken up again, else the host's. It is made beside, and put in place by two renames, so one cut short at any point loses no
 * conversation. A session of no wall runs under its harness folder, prepared as it is (`claudeFolderPrepared`). Throws where
 * the folder cannot be written.
 * @param r The spawn request the session is started on.
 * @param resumed The Claude Code session it resumes; the request's own unless given.
 */
export const claudeFolderReady = (r: SpawnRequest, resumed: string | undefined = r.resumeFrom) => {
  const { sessionFolder, config } = r;
  const harnessFolder = config?.harnessFolder;
  if (sessionFolder === undefined) {
    claudeFolderPrepared(harnessFolder, Object.keys(r.mcpTokenFiles ?? {}));
    if (resumed) claudeTranscriptCarried(harnessFolder, resumed);
    return;
  }
  replacementSettled(sessionFolder);
  const { next, old } = besideFolder(sessionFolder);
  fs.mkdirSync(next, { recursive: true, mode: 0o700 });
  claudeTrustGiven(claudeConfigFile(harnessFolder), claudeConfigFile(next));
  const from = resumed ? claudeTranscriptFile(resumed, { sessionFolder, harnessFolder }) : undefined;
  if (from?.startsWith(sessionFolder + path.sep)) fs.chmodSync(from, 0o600);
  if (from !== undefined) conversationCopied(from, under(next, from));
  if (fs.lstatSync(sessionFolder, { throwIfNoEntry: false }) !== undefined) fs.renameSync(sessionFolder, old);
  fs.renameSync(next, sessionFolder);
  removeWhole(old);
};

/**
 * The conversation of a Claude Code session that has ended taken back into the host's folder, and the session's folder removed
 * (`recordsTakenBy`): the transcript, and the folder beside it.
 */
export const recordsTaken = recordsTakenBy({
  own: claudeOwnTranscript,
  kept: (id, harnessFolder) => claudeTranscriptFile(id, { harnessFolder }),
  goes: (harnessFolder, found, kept) => (kept?.startsWith(harnessFolder + path.sep) ? kept : under(harnessFolder, found)),
  copied: conversationCopied,
});

/** `recordsTaken` as the effect of a verb of a run (`takenBackBy`). */
export const claudeTakenBack = takenBackBy('claude', recordsTaken);
