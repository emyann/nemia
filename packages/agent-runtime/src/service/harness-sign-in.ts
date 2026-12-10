/**
 * The engine's `harnessSignIn`, `harnessSignInState`, `harnessSignInCode` and `harnessSignInCancel`: a harness's own account signed in to
 * from a page a person holds open (Claude Code's, with a Claude subscription). None of them touches a task, and nothing of them is
 * journalled, logged or put in a refusal: the code the person pastes is read (`claudeLoginCodeOf`), handed to the session and let go.
 *
 * A sign-in is an interactive hold in this engine's memory, one per harness, until it settles, the person cancels it or its time passes
 * (`SIGN_IN_MS`); its word moves only by `signInMove`, the machine of `mcp-sign-in.ts`'s sign-ins. An engine that restarts while the
 * person is at claude.ai has forgotten it, and they press Sign in again. Only a harness whose declaration marks a sign-in fix as an
 * account sign-in (`HarnessSignInFix.account`) takes these verbs.
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { claudeExecutableOf, SIGN_IN_MS } from '../harness/mcp-sign-in.ts';
import {
  claudeLogin,
  claudeLoginCodeOf,
  type ClaudeAccount,
  type ClaudeLoginAsk,
  type ClaudeLoginCodeRefusal,
  type ClaudeLoginSession,
} from '../harness/claude/login.ts';
import { declarationOf, type HarnessConfig } from './options.ts';
import { signInForgets, signInMove, signInWaits, type SignInEvent, type SignInWord } from './sign-in-machine.ts';

/** Why an account sign-in is refused: another waits (`held`), none waits to take a code (`none-waiting`), the harness has no
 * account sign-in, or the ask or the paste is refused. */
const REFUSALS = [
  'held',
  'none-waiting',
  'no-account-sign-in',
  'not-started',
  'empty',
  'credential',
  'spaced',
] as const satisfies readonly ('held' | 'none-waiting' | 'no-account-sign-in' | 'not-started' | ClaudeLoginCodeRefusal)[];

/**
 * An account sign-in this engine will not make, and why: `reason` is a closed word (`not-started` where none is given), `message`
 * the words, which quote no code.
 */
export class HarnessSignInRefused extends Schema.TaggedError<HarnessSignInRefused>()('HarnessSignInRefused', {
  message: Schema.String,
  reason: Schema.Literals(REFUSALS).pipe(Schema.withConstructorDefault(Effect.succeed('not-started' as const))),
}) {}

/**
 * A harness's account sign-in as this engine holds it: its word, the address to open and when a waiting one stops waiting, why a
 * failed or expired one ended, and the account a connected one signed in.
 */
export type HarnessSignInState = {
  readonly state: SignInWord;
  readonly url?: string;
  readonly until?: string;
  readonly why?: string;
  readonly account?: ClaudeAccount;
};

/**
 * The words of the account sign-ins this engine holds, by harness, in memory: the one place a word is written. `move` asks `signInMove`
 * what `event` does to the harness's word, writes the word it answers (`none` forgets) and `read` is the state, `none` where none is held.
 */
const wordsHeld = () => {
  const states = new Map<string, HarnessSignInState>();
  const read = (name: string) => states.get(name) ?? ({ state: 'none' } satisfies HarnessSignInState);
  const move = (name: string, event: SignInEvent, said: Omit<HarnessSignInState, 'state'> = {}) => {
    const moved = signInMove(read(name).state, event);
    if (moved.kind !== 'edge') return moved;
    if (signInForgets(moved.to)) states.delete(name);
    else states.set(name, { ...said, state: moved.to });
    return moved;
  };
  return { read, move };
};

/** The folder, under the engine's root, an account sign-in's session runs in. */
export const ACCOUNT_SIGN_IN_FOLDER = 'account-sign-in';

/** The seams a test gives: in place of Claude Code, the held session; and the sign-in's bound. */
type AccountSeams = { readonly ask?: ClaudeLoginAsk; readonly withinMs?: number };

/**
 * Whether the harness `name` of `harnesses` declares an account sign-in: a sign-in fix marked `account`.
 * @param harnesses The engine's harnesses, each by its name.
 * @param name The harness asked.
 */
export const takesAccountSignIn = (harnesses: Record<string, HarnessConfig>, name: string) => {
  const config = harnesses[name];
  const declared = config === undefined ? undefined : declarationOf(config);
  return declared !== undefined && 'needs' in declared && declared.needs?.signIn.fixes.some((f) => f.account === true) === true;
};

/**
 * The refusal of a harness with no account sign-in: the harnesses that have one, so the next ask names one.
 * @param name The harness asked.
 * @param takers The harnesses that have an account sign-in.
 */
export const noAccountSignIn = (name: string, takers: readonly string[]) =>
  new HarnessSignInRefused({
    message: `\`${name}\` has no account sign-in on this engine. ${takers.length ? `Ask one that does: ${takers.join(', ')}.` : 'None of its harnesses has one.'}`,
    reason: 'no-account-sign-in',
  });

/**
 * The refusal of a code where none waits for one.
 * @param name The harness the code was pasted for.
 */
export const noneWaiting = (name: string) =>
  new HarnessSignInRefused({
    message: `no sign-in of \`${name}\` waits for a code. Press Sign in again, approve in your browser, then paste the code it shows.`,
    reason: 'none-waiting',
  });

/**
 * The refusal of a start where one waits.
 * @param name The harness whose sign-in waits.
 */
export const startHeld = (name: string) =>
  new HarnessSignInRefused({
    message: `a sign-in of \`${name}\` already waits. Finish it in your browser, or cancel it and sign in again.`,
    reason: 'held',
  });

/**
 * The refusal of a pasted code that `claudeLoginCodeOf` refuses, in words that say what it was and what to do, never what it said.
 * @param name The harness the code was pasted for.
 * @param reason Why it is refused.
 */
export const codeRefusal = (name: string, reason: ClaudeLoginCodeRefusal) =>
  new HarnessSignInRefused({
    message:
      reason === 'empty'
        ? `nothing was pasted for \`${name}\`. Paste the code claude.ai shows after you approve.`
        : reason === 'credential'
          ? `what was pasted for \`${name}\` is a long-lived token or key, not the one-time code. Revoke it on your Claude account, then paste the short code claude.ai shows after you approve.`
          : `what was pasted for \`${name}\` holds a space or a line break, which the one-time code does not. Paste only the code claude.ai shows.`,
    reason,
  });

/** `text` with each of `secrets` taken out: the pasted code is a sign-in's, and no state or refusal quotes it. */
const withoutSecrets = (text: string, secrets: readonly string[]) =>
  secrets.filter(Boolean).reduce((t, s) => t.split(s).join('<the pasted code>'), text);

/** How a waiting sign-in of `name` ends, said once: a session already let go is ignored. */
const settledBy =
  (sessions: Map<string, ClaudeLoginSession>, signIns: ReturnType<typeof wordsHeld>) =>
  (
    name: string,
    session: ClaudeLoginSession,
    event: Extract<SignInEvent, 'connected' | 'failed' | 'expired'>,
    said: Omit<HarnessSignInState, 'state'> = {},
  ) => {
    if (sessions.get(name) !== session) return;
    sessions.delete(name);
    session.end();
    signIns.move(name, event, said);
  };

/**
 * The four verbs over the harnesses this engine has, each waiting sign-in held here by the harness's name. Each is refused, with nothing
 * spawned, for a harness with no account sign-in (`takesAccountSignIn`). The Claude Code the session runs is found at each ask
 * (`claudeExecutableOf`).
 * @param harnesses The engine's harnesses, each by its name.
 * @param root The engine's store root, under which a sign-in's folder is.
 * @param executable The program the session runs, or undefined to look for one.
 * @param seams What a test gives in place of the real session; none by default.
 * @param harnessBin The folder the harness's program is looked for in first, or undefined for none.
 */
export const harnessSignInVerbsOf = (
  harnesses: Record<string, HarnessConfig>,
  root: string,
  executable: string | undefined,
  seams: AccountSeams = {},
  harnessBin?: string,
) => {
  const signIns = wordsHeld();
  const sessions = new Map<string, ClaudeLoginSession>();
  const starting = new Set<string>();
  const submitting = new Set<string>();
  const withinMs = seams.withinMs ?? SIGN_IN_MS;
  const takers = () => Object.keys(harnesses).filter((name) => takesAccountSignIn(harnesses, name));
  const refusedFor = (name: string) => (takesAccountSignIn(harnesses, name) ? undefined : noAccountSignIn(name, takers()));
  const settle = settledBy(sessions, signIns);

  const harnessSignIn = Effect.fnUntraced(function* (name: string) {
    const refused = refusedFor(name);
    if (refused) return yield* Effect.fail(refused);
    if (signInMove(signIns.read(name).state, 'start').kind === 'refused' || starting.has(name)) return yield* Effect.fail(startHeld(name));
    starting.add(name);
    return yield* Effect.gen(function* () {
      const cwd = path.join(root, ACCOUNT_SIGN_IN_FOLDER);
      mkdirSync(cwd, { recursive: true });
      const session = yield* Effect.tryPromise({
        try: () => (seams.ask ?? claudeLogin)({ cwd, executable: claudeExecutableOf(executable, harnessBin) }),
        catch: (e) =>
          new HarnessSignInRefused({
            message: `the harness gave no address to sign in at: ${(e as Error).message}`,
            reason: 'not-started',
          }),
      });
      const until = new Date(Date.now() + withinMs).toISOString();
      sessions.set(name, session);
      signIns.move(name, 'start', { url: session.url, until });
      setTimeout(() => settle(name, session, 'expired', { why: `no sign-in was approved by ${until}` }), withinMs).unref();
      return signIns.read(name) satisfies HarnessSignInState;
    }).pipe(Effect.ensuring(Effect.sync(() => starting.delete(name))));
  });

  const harnessSignInState = Effect.fnUntraced(function* (name: string) {
    const refused = refusedFor(name);
    if (refused) return yield* Effect.fail(refused);
    return signIns.read(name) satisfies HarnessSignInState;
  });

  const harnessSignInCode = Effect.fnUntraced(function* (name: string, pasted: string) {
    const refused = refusedFor(name);
    if (refused) return yield* Effect.fail(refused);
    const session = sessions.get(name);
    if (session === undefined || !signInWaits(signIns.read(name).state) || submitting.has(name))
      return yield* Effect.fail(noneWaiting(name));
    const code = claudeLoginCodeOf(pasted.trim());
    if (code.kind === 'refused') return yield* Effect.fail(codeRefusal(name, code.reason));
    submitting.add(name);
    const account = yield* Effect.tryPromise({ try: () => session.submit(code.code, code.state), catch: (e) => e as Error }).pipe(
      Effect.map((a) => ({ account: a }) as const),
      Effect.catch((e) =>
        Effect.succeed({
          why: `Claude did not accept the code: ${withoutSecrets(e.message, [code.code, code.state, pasted.trim()])}. Sign in again for a new code.`,
        } as const),
      ),
      Effect.ensuring(Effect.sync(() => submitting.delete(name))),
    );
    if ('account' in account) settle(name, session, 'connected', { account: account.account });
    else settle(name, session, 'failed', { why: account.why });
    return signIns.read(name) satisfies HarnessSignInState;
  });

  const harnessSignInCancel = Effect.fnUntraced(function* (name: string) {
    const refused = refusedFor(name);
    if (refused) return yield* Effect.fail(refused);
    sessions.get(name)?.end();
    sessions.delete(name);
    signIns.move(name, 'sign-out');
    return signIns.read(name) satisfies HarnessSignInState;
  });

  return { harnessSignIn, harnessSignInState, harnessSignInCode, harnessSignInCancel };
};
