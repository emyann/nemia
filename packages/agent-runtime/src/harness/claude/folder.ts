/**
 * A harness folder as Claude Code reads it: the config folder a caller's sessions, server-state reads and sign-ins run under
 * (`CLAUDE_CONFIG_DIR`), and the one place the engine's own login and every MCP credential stay (`CLAUDE_SECURESTORAGE_CONFIG_DIR`), which
 * no walled session is given: it reads a copy of the login from a folder of its own (`handed.ts`).
 *
 * Claude Code keeps the needs-auth cache of its servers in its config folder, keyed by a server's name alone
 * (`mcp-needs-auth-cache.json`), so two callers' same-named servers share one entry unless each runs under a folder of its own. Its
 * credentials stay in the engine's own folder: `.credentials.json` is placed by `CLAUDE_SECURESTORAGE_CONFIG_DIR`, which Claude
 * Code 2.1.333 reads and does not document (`docs/harness.md`, held by `test/claude-folder.boundary.test.ts`). A task with no
 * folder runs on the engine's own, as before.
 */
import { Option, Schema } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { ownBytesOf } from '../../core/own-bytes.ts';
import { replaceFile } from '../../core/replace.ts';
import { setsFolderVariable, type HarnessArgs } from '../args.ts';
import { claudeConfigFile, claudeHome, claudeSeeded } from './trust.ts';
import { settingsObject } from './vocabulary.ts';

/** The needs-auth cache's file name, inside a config folder. */
const NEEDS_AUTH_CACHE = 'mcp-needs-auth-cache.json';

/** Where the engine's own Claude Code keeps its credentials: the store every folder shares, read at call time. */
export const claudeCredentialsHome = () => process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR || process.env.CLAUDE_CONFIG_DIR || claudeHome();

/**
 * The config folder a session of a task runs under: its harness folder, else the engine's own, read at call time.
 * @param folder The task's harness folder, or undefined for none.
 */
export const claudeFolderOf = (folder: string | undefined) => folder ?? (process.env.CLAUDE_CONFIG_DIR || claudeHome());

/**
 * The environment that puts a session under the harness folder `folder` and has it read its credentials from `credentials`; empty
 * for a task with no folder.
 * @param folder The task's harness folder, or undefined for none.
 * @param credentials The folder a walled session's login is copied to (`SpawnRequest.credentialsFolder`); the engine's own store unless
 *   given, which every session outside a wall reads.
 */
export const claudeFolderEnv = (folder: string | undefined, credentials: string = claudeCredentialsHome()) =>
  folder === undefined
    ? ({} satisfies Record<string, string>)
    : ({ CLAUDE_CONFIG_DIR: folder, CLAUDE_SECURESTORAGE_CONFIG_DIR: credentials } satisfies Record<string, string>);

/**
 * What a session of a task writes of its own, which a wall gives back to it: its config folder, and the `.claude.json` that sits beside
 * `~/.claude` where no `CLAUDE_CONFIG_DIR` moves it. Never where the engine's credentials are kept: a walled session
 * reads copies (`handed.ts`). Nothing where the task's own `env` names its config folder, which a mount of the task gives it.
 * @param config The task's configuration, or undefined for none.
 */
export const claudeOwn = (config: HarnessArgs | undefined) => {
  if (setsFolderVariable(config, 'CLAUDE_CONFIG_DIR')) return [];
  const folder = config?.harnessFolder;
  return [claudeFolderOf(folder), ...(folder === undefined && !process.env.CLAUDE_CONFIG_DIR ? [claudeConfigFile()] : [])];
};

/**
 * What a session of a task was told to read outside its folder, which a wall gives back to it to read alone: the file of its prompt, the
 * folder of each plugin, and its settings where they are a file, each absolute, a relative one read against the session's folder.
 * @param task The task's folder and its configuration.
 */
export const claudeReads = (task: { cwd: string; config?: HarnessArgs }) => {
  const flags = task.config?.claude;
  const settings = flags?.settings !== undefined && settingsObject(flags.settings) === undefined ? flags.settings : undefined;
  const named = [flags?.appendSystemPromptFile, flags?.systemPromptFile, ...(flags?.pluginDir ?? []), settings];
  return named.flatMap((file) => (file === undefined ? [] : [path.resolve(task.cwd, file)]));
};

const Cache = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown));
const readCache = Schema.decodeUnknownOption(Cache);

/**
 * What a session of a task is given before it starts, in its config folder: the folder's `.claude.json` given the trust of each folder
 * the engine's own file trusts and it says nothing of (`claudeSeeded`), and the needs-auth entries of the servers whose token the engine
 * holds taken out (`forgetHeldNeedsAuth`). Never throws.
 * @param folder The task's harness folder, or undefined for the engine's own.
 * @param held The names of the task's servers whose token is held, from `SpawnRequest.mcpTokenFiles`.
 */
export const claudeFolderPrepared = (folder: string | undefined, held: readonly string[]) => {
  if (folder !== undefined) claudeSeeded(claudeConfigFile(folder));
  forgetHeldNeedsAuth(claudeFolderOf(folder), held);
};

/**
 * Removes the entries `names` from the needs-auth cache of the config folder `folder`: the servers whose token the engine holds, whose
 * entry there is wrong by construction and would keep them `needs-auth` for its fifteen minutes. Writes only where a name went, by
 * rename; a file that is not there, is no regular file or does not decode is left as it is. Never throws.
 * @param folder The config folder whose cache is edited (`claudeFolderOf`).
 * @param names The names of the servers to forget.
 */
export const forgetHeldNeedsAuth = (folder: string, names: readonly string[]) => {
  if (names.length === 0) return;
  const file = path.join(folder, NEEDS_AUTH_CACHE);
  try {
    const read = readCache(ownBytesOf(file)?.toString('utf8'));
    if (Option.isNone(read)) return;
    const kept = Object.fromEntries(Object.entries(read.value).filter(([name]) => !names.includes(name)));
    if (Object.keys(kept).length === Object.keys(read.value).length) return;
    replaceFile(file, JSON.stringify(kept), { mode: fs.statSync(file).mode });
  } catch {
    return;
  }
};
