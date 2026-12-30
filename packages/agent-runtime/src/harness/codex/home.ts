/**
 * The home a walled Codex session runs under, in its run's own folder (`SpawnRequest.sessionFolder`), so what it writes there, a setting, a
 * server, a sandbox rule or a skill, is obeyed by no other session and no `codex` the engine runs. The host makes it ready before the
 * session starts (`codexHomeReady`), with the person's settings, a link to the copy of their sign-in (`handed.ts`) and the conversation it
 * resumes, and once nothing of the session runs any more takes back that one conversation and removes the home (`codexRecordsTaken`, by
 * `harness/taken.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { isFolder, isOwnFile, namesIn } from '../../core/own-bytes.ts';
import type { SpawnRequest } from '../seam.ts';
import { fileCopied, folderAt, recordsTakenBy } from '../taken.ts';
import { AUTH_FILE, codexHome } from './folder.ts';
import { codexKeptRollout, codexOwnRollout, COMPRESSED } from './transcript.ts';

/** The files at the top of the host's home a session's is given: its settings and instructions, its hooks, and which install it is. */
const isSetting = (name: string) => /\.(toml|md)$/.test(name) || name === 'hooks.json' || name === 'installation_id';

/** The folders of the host's home a session's is given. */
const SETTING_FOLDERS = ['rules', 'skills', 'prompts', 'plugins'];

/** The settings of the host's home `host` copied into `home`: each regular file, and each folder with its links as links. */
const settingsCopied = (host: string, home: string) => {
  for (const name of namesIn(host).filter(isSetting))
    if (isOwnFile(path.join(host, name))) fs.copyFileSync(path.join(host, name), path.join(home, name));
  for (const name of SETTING_FOLDERS) {
    if (fs.lstatSync(path.join(host, name), { throwIfNoEntry: false }) === undefined) continue;
    fs.cpSync(path.join(host, name), path.join(home, name), {
      recursive: true,
      verbatimSymlinks: true,
      filter: (from) => isFolder(from) || isOwnFile(from) || fs.lstatSync(from).isSymbolicLink(),
    });
  }
};

/** Where the rollout `file` goes under the home `home`: the same dated folder. */
const under = (home: string, file: string) => path.join(home, 'sessions', ...file.split(path.sep).slice(-4));

/** The rollout `from` copied to `to`; a compressed one the host kept beside `to` is then its past, and goes. */
const rolloutCopied = (from: string, to: string) => {
  folderAt(path.dirname(to));
  fileCopied(from, to);
  if (!to.endsWith(COMPRESSED)) fs.rmSync(`${to}${COMPRESSED}`, { force: true });
};

/**
 * The home of the walled session of `r` made ready on the host, in the run's own folder, which is made anew at each spawn; nothing for a
 * session that has none. Never copied: the host's sign-in, its servers' credentials, its databases and logs, and another conversation.
 * Throws where it cannot be written, and for a task that asks Codex for a worktree, which Codex makes inside its home.
 * @param r The spawn request the session is started on.
 */
export const codexHomeReady = ({ sessionFolder, credentialsFolder, config, resumeFrom }: SpawnRequest) => {
  if (sessionFolder === undefined) return;
  if (config?.worktree)
    throw new Error(
      '`worktree` has Codex make a worktree inside its home, and the home of a walled session is removed when the session ends: its work would go with it. Make the worktree yourself, file the task with it as its `cwd`, and leave `worktree` off.',
    );
  const host = config?.harnessFolder ?? codexHome();
  fs.mkdirSync(sessionFolder, { recursive: true, mode: 0o700 });
  settingsCopied(host, sessionFolder);
  if (credentialsFolder !== undefined) fs.symlinkSync(path.join(credentialsFolder, AUTH_FILE), path.join(sessionFolder, AUTH_FILE));
  const resumed = resumeFrom === undefined ? undefined : codexKeptRollout(resumeFrom, host);
  if (resumed !== undefined) rolloutCopied(resumed, under(sessionFolder, resumed));
};

/** The conversation of a Codex session that has ended taken back into the host's home, and the session's removed (`recordsTakenBy`). */
export const codexRecordsTaken = recordsTakenBy({
  own: codexOwnRollout,
  kept: codexKeptRollout,
  goes: (harnessFolder, found, kept) =>
    kept === undefined ? under(harnessFolder, found) : kept.endsWith(COMPRESSED) ? kept.slice(0, -COMPRESSED.length) : kept,
  copied: rolloutCopied,
});
