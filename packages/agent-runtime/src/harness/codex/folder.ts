/**
 * Codex's home, the folder it keeps its settings, its sign-in and its conversations in: the host's own, which no walled session reads or
 * writes, and what a walled session's own (`home.ts`) is made from.
 */
import os from 'node:os';
import path from 'node:path';

/** The machine user's own Codex home, `~/.codex`, whatever `CODEX_HOME` says. */
export const codexUsersHome = () => path.join(os.homedir(), '.codex');

/** The host's own Codex home: `CODEX_HOME`, else `~/.codex`, read at every call. */
export const codexHome = () => process.env.CODEX_HOME ?? codexUsersHome();

/** The file Codex keeps its sign-in in, in a home and in the copy a walled session reads. */
export const AUTH_FILE = 'auth.json';

/**
 * The override that has a `codex` read and keep its sign-in in that file whatever the person's settings say: the keychain files it by its
 * home's path, so one kept there is found under no other home.
 */
export const FILE_SIGN_IN: readonly string[] = ['-c', 'cli_auth_credentials_store="file"'];
