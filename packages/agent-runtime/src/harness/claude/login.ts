/**
 * Claude Code's own account sign-in, driven through the Agent SDK: the harness half of a "Sign in with Claude" a person makes from a page.
 *
 * The SDK's `query()` object has three methods `sdk.d.ts` does not declare, read off `sdk.mjs` 0.3.337 (`docs/harness.md`, *An account
 * sign-in through the SDK*): `claudeAuthenticate(loginWithClaudeAi)`, which answers the two addresses of the sign-in,
 * `claudeOAuthCallback(code,
 * state)`, which hands Claude Code the one-time code claude.ai shows after the person approves, and `claudeOAuthWaitForCompletion()`, which
 * answers once Claude Code has stored the sign-in. They are typed here, in one place, and each fails by name where an SDK has dropped it
 * (`test/claude-login-sdk.test.ts` holds them against the installed SDK).
 *
 * The session holds a prompt open and starts no turn, as `mcp-sign-in.ts`'s does. It runs without `CLAUDE_CODE_OAUTH_TOKEN`, which Claude
 * Code reads before a stored sign-in, so the sign-in lands in the credentials every session reads. Neither the code nor an account's
 * credentials are in any text this file makes.
 */
import { query, type Options } from '@anthropic-ai/claude-agent-sdk';
import type { ClaudeLoginCode, ClaudeLoginCodeOf } from '../../../contracts/claude-login-code.contract.ts';
import { withoutTelemetry } from '../telemetry.ts';
import { CLAUDE_SIGN_IN } from './vocabulary.ts';

export type { ClaudeLoginCode, ClaudeLoginCodeRefusal } from '../../../contracts/claude-login-code.contract.ts';

/** The space and line characters a one-time code never holds. */
const SPACES = [' ', '\n', '\r', '\t'] as const;

/**
 * A paste read as the one-time code a sign-in takes (contracts/claude-login-code.contract.ts).
 * @param pasted What the person pasted back from claude.ai, with the space around it already taken off.
 */
export const claudeLoginCodeOf: ClaudeLoginCodeOf = (pasted) => {
  const cut = pasted.indexOf('#');
  const code = cut < 0 ? pasted : pasted.slice(0, cut);
  if (code === '') return { kind: 'refused', reason: 'empty' } satisfies ClaudeLoginCode;
  if (pasted.startsWith('sk-ant-')) return { kind: 'refused', reason: 'credential' } satisfies ClaudeLoginCode;
  if (SPACES.some((s) => pasted.includes(s))) return { kind: 'refused', reason: 'spaced' } satisfies ClaudeLoginCode;
  return { kind: 'code', code, state: cut < 0 ? '' : pasted.slice(cut).slice(1) } satisfies ClaudeLoginCode;
};

/** The account a finished sign-in is for: its email and plan, each where Claude Code said it. */
export type ClaudeAccount = { readonly email?: string; readonly plan?: string };

/**
 * A sign-in's session, held: the address the person opens, `submit`, which hands Claude Code the code and state and answers the account
 * once the sign-in is stored, and its end, safe to call twice.
 */
export type ClaudeLoginSession = {
  readonly url: string;
  readonly submit: (code: string, state: string) => Promise<ClaudeAccount>;
  readonly end: () => void;
};

/**
 * The session ask of an account sign-in, as a seam: a session opened for it and held until it is ended. A test gives its own;
 * `claudeLogin` is the real one.
 */
export type ClaudeLoginAsk = (how: { readonly cwd: string; readonly executable: string | undefined }) => Promise<ClaudeLoginSession>;

/**
 * The SDK's account sign-in methods, which `sdk.mjs` 0.3.337 defines on `query()`'s object and `sdk.d.ts` does not declare. The one
 * place they are typed: each is read through `LOGIN_METHODS`, so an SDK that renames one fails by its name.
 */
export type ClaudeLoginSdk = {
  claudeAuthenticate?: (loginWithClaudeAi: boolean) => Promise<{ manualUrl?: string; automaticUrl?: string }>;
  claudeOAuthCallback?: (authorizationCode: string, state: string) => Promise<unknown>;
  claudeOAuthWaitForCompletion?: () => Promise<unknown>;
};

/** The three methods of `ClaudeLoginSdk`, by name. */
export const LOGIN_METHODS = [
  'claudeAuthenticate',
  'claudeOAuthCallback',
  'claudeOAuthWaitForCompletion',
] as const satisfies readonly (keyof ClaudeLoginSdk)[];

/**
 * The method `name` of `sdk`, or an error naming it where `sdk` has none.
 * @param sdk The `query()` object, as the SDK gives it.
 * @param name The method wanted.
 */
export const loginMethodOf = <K extends (typeof LOGIN_METHODS)[number]>(sdk: ClaudeLoginSdk, name: K) => {
  const method = sdk[name];
  if (typeof method !== 'function') {
    throw new Error(
      `this Agent SDK has no \`${name}\` on its query object, which 0.3.337 had. Read its sdk.mjs and change harness/claude/login.ts.`,
    );
  }
  return method as NonNullable<ClaudeLoginSdk[K]>;
};

/** A string field of an answer of unknown shape, or undefined. */
const textOf = (answer: unknown, ...keys: string[]) => {
  if (typeof answer !== 'object' || answer === null) return undefined;
  const fields = answer as Record<string, unknown>;
  for (const key of keys) {
    const v = fields[key];
    if (typeof v === 'string' && v) return v;
  }
  return undefined;
};

/** The account Claude Code answered, as far as it names one. */
const accountOf = (answer: unknown) => {
  const email = textOf(answer, 'email', 'emailAddress');
  const plan = textOf(answer, 'plan', 'subscriptionType', 'subscription');
  return { ...(email === undefined ? {} : { email }), ...(plan === undefined ? {} : { plan }) } satisfies ClaudeAccount;
};

/**
 * The environment the sign-in's session runs in: the process's, less telemetry and the token variable, which Claude Code reads before a
 * stored sign-in and would so keep the new one from landing where the sessions read it.
 * @param source The environment to start from, the process's own.
 */
export const loginEnvOf = (source: Record<string, string | undefined>) => {
  const env = { ...withoutTelemetry(source) };
  delete env[CLAUDE_SIGN_IN.variable];
  return env;
};

/**
 * The real ask: one `query()` with no turn ever begun and no setting source, `claudeAuthenticate(true)` asked for the address (a
 * Claude subscription, never a Console or API-key login), whose manual address ends on claude.ai showing a code. `submit` hands the
 * code on and waits for the sign-in to be stored.
 */
export const claudeLogin: ClaudeLoginAsk = async ({ cwd, executable }) => {
  const abort = new AbortController();
  let close = () => {};
  const held: AsyncIterable<never> = {
    [Symbol.asyncIterator]: () => ({
      next: async () => {
        await new Promise<void>((resolve) => {
          close = resolve;
        });
        return { done: true as const, value: undefined as never };
      },
    }),
  };
  const options: Options = {
    cwd,
    abortController: abort,
    settingSources: [],
    env: loginEnvOf(process.env),
    ...(executable === undefined ? {} : { pathToClaudeCodeExecutable: executable }),
  };
  const end = () => {
    close();
    abort.abort();
  };
  const q = query({ prompt: held, options });
  const sdk = q as unknown as ClaudeLoginSdk;
  try {
    const answered = await loginMethodOf(sdk, 'claudeAuthenticate').call(q, true);
    if (typeof answered?.manualUrl !== 'string' || !answered.manualUrl) {
      throw new Error(
        'Claude Code answered no address to sign in at. It may refuse a sign-in here: try `claude setup-token` on the server.',
      );
    }
    const url = answered.manualUrl;
    const submit = async (code: string, state: string) => {
      await loginMethodOf(sdk, 'claudeOAuthCallback').call(q, code, state);
      return accountOf(await loginMethodOf(sdk, 'claudeOAuthWaitForCompletion').call(q));
    };
    return { url, submit, end };
  } catch (e) {
    end();
    throw e;
  }
};
