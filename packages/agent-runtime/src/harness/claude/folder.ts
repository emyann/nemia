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
 *
 * Its own temp files are a folder of another kind (`claudeTempEnv`): on macOS Claude Code makes `/tmp/claude-<uid>` whatever `TMPDIR` says,
 * and does not start where it cannot, as behind the wall, so it is told of the temp folder the wall gave the session.
 */
import { Option, Schema } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { ownBytesOf } from '../../core/own-bytes.ts';
import { replaceFile } from '../../core/replace.ts';
import type { HarnessArgs } from '../args.ts';
import { claudeConfigFile, claudeHome, claudeSeeded } from './trust.ts';
import { CLAUDE_INHERITS, settingsObject } from './vocabulary.ts';
import { inheritedEnv } from '../inherited-env.ts';

/** The needs-auth cache's file name, inside a config folder. */
const NEEDS_AUTH_CACHE = 'mcp-needs-auth-cache.json';

/**
 * The value that has a Claude Code moved to another config folder keep its credentials where the engine's own does, as the Agent SDK reads
 * the two variables: empty for the default, `~/.claude` for the file, and on macOS the Keychain item with no suffix, where any path at all,
 * `~/.claude` included, names another item.
 */
const credentialsPlace = () => process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR || process.env.CLAUDE_CONFIG_DIR || '';

/**
 * What a Claude Code session started from this process inherits of its environment (`inheritedEnv`): the one environment a held session, a
 * state read and a sign-in are laid over, read at call time.
 * @param allowed The names the engine's caller let through (`EngineOptions.inherits`); none where absent.
 */
export const claudeInherited = (allowed?: readonly string[]) => inheritedEnv(process.env, { harness: CLAUDE_INHERITS, allowed });

/** Where the engine's own Claude Code keeps its credentials file: the store every folder shares, read at call time. */
export const claudeCredentialsHome = () => credentialsPlace() || claudeHome();

/**
 * The config folder a session of a task runs under: its harness folder, else the engine's own, read at call time.
 * @param folder The task's harness folder, or undefined for none.
 */
export const claudeFolderOf = (folder: string | undefined) => folder ?? (process.env.CLAUDE_CONFIG_DIR || claudeHome());

/**
 * The environment that puts a session under the config folder `folder` and has it read its credentials from `credentials`; empty
 * for a task with no folder.
 * @param folder A walled session's own folder (`SpawnRequest.sessionFolder`), else the task's harness folder, or undefined for none.
 * @param credentials The folder a walled session's login is copied to (`SpawnRequest.credentialsFolder`); the engine's own store unless
 *   given, which every session outside a wall reads.
 */
export const claudeFolderEnv = (folder: string | undefined, credentials: string = credentialsPlace()) =>
  folder === undefined
    ? ({} satisfies Record<string, string>)
    : ({ CLAUDE_CONFIG_DIR: folder, CLAUDE_SECURESTORAGE_CONFIG_DIR: credentials } satisfies Record<string, string>);

/**
 * The environment that has Claude Code keep its own temp files in the session's temp folder; empty for a session given none, and for a
 * task whose `env` or `secretEnv` names the variable itself.
 * @param folder The temp folder the session's wall gave it (`Wrap`), or undefined for none.
 * @param task The task's configuration and its secrets' values.
 */
export const claudeTempEnv = (folder: string | undefined, task: { config?: HarnessArgs; secretEnv?: Record<string, string> }) => {
  const named = [task.config?.env, task.secretEnv].some((env) => env !== undefined && Object.hasOwn(env, 'CLAUDE_CODE_TMPDIR'));
  const env: Record<string, string> = folder === undefined || named ? {} : { CLAUDE_CODE_TMPDIR: folder };
  return env;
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
 * What a session of no wall is given before it starts, in the config folder it runs under: the folder's `.claude.json` given the trust of
 * each folder the engine's own file trusts and it says nothing of (`claudeSeeded`), and the needs-auth entries of the servers whose token
 * the engine holds taken out (`forgetHeldNeedsAuth`). Never throws.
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
