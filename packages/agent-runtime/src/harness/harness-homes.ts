/**
 * Where each harness keeps its user's own folder on this machine: its settings, its sign-in and its conversations. A harness fact the
 * layers above read without naming it, read at call time.
 */
import { claudeHome } from './claude/trust.ts';
import { codexUsersHome } from './codex/folder.ts';

/** One harness's own folder of its user: the harness, by its name, and the folder, which may not be there. */
export type HarnessHome = { readonly harness: string; readonly folder: string };

/**
 * Each harness's own folder of its user, in the order the harnesses are named, whether or not it is there: where its variable moves it
 * (`CLAUDE_CONFIG_DIR`, `CODEX_HOME`), else under the home.
 * @param env The environment the harness would run under, whose variables may move a folder; an empty one moves none.
 */
export const harnessHomes = (env: NodeJS.ProcessEnv) =>
  [
    { harness: 'claude', folder: env.CLAUDE_CONFIG_DIR || claudeHome() },
    { harness: 'codex', folder: env.CODEX_HOME || codexUsersHome() },
  ] satisfies HarnessHome[];
