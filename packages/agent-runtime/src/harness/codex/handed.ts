/**
 * What a walled Codex session is handed of Codex's sign-in, `<root>/codex-login/auth.json`, which its own home's `auth.json` links to
 * (`home.ts`). Codex renews a ChatGPT sign-in by a refresh token that is spent once, and writes it back itself, so a second holder would
 * sign the first out. So the copy carries the access token alone, in the mode Codex never renews (`chatgptAuthTokens`), and the host's
 * Codex, run outside the wall on the host's own home, stays the one that renews. On a 401 Codex reads the file again, so a token the host
 * replaces is taken up by a running session.
 *
 * What a copy needs, its one renewal at a time and the watch of the host's file are `harness/handed.ts`'s. What these rest on is measured
 * at Codex's pin (`docs/harness.md`, *Codex's home, per walled session*), which `test/codex-pin.test.ts` holds.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';
import { Option, Schema } from 'effect';
import type { CodexAuthMode, CodexCopyOf } from '../../../contracts/codex-copied.contract.ts';
import type { HandedCopy } from '../detached/own-home.ts';
import { folderMade, leftMsOf, settled, synced, type Copy, type Handing } from '../handed.ts';
import { withoutTelemetry } from '../telemetry.ts';
import { AUTH_FILE, codexHome, FILE_SIGN_IN } from './folder.ts';

/**
 * What the copy of a sign-in carries (`contracts/codex-copied.contract.ts`), given Codex's sign-in as its file holds it: its mode, and
 * whether it holds a key and ChatGPT's access token.
 * @public
 */
export const codexCopyOf: CodexCopyOf = ({ mode, key, tokens }) => {
  if (mode === 'chatgpt' || mode === 'chatgptAuthTokens' || (mode === null && !key)) return tokens ? 'tokens' : 'none';
  return mode === 'other' ? 'none' : 'key';
};

/** The folders under the engine's root: the copy's, granted to read, and the one a renewal runs in, which no session is granted. */
const LOGIN_FOLDER = 'codex-login';
const REFRESH_FOLDER = 'codex-refresh';

/** How long after its last renewal Codex takes an access token that names no expiry for lapsed, in milliseconds. */
const UNDATED_LIFE_MS = 8 * 24 * 3600 * 1000;

/** The latest instant a sign-in is taken to lapse at, in milliseconds: past it the clock's arithmetic would round. */
const LATEST_MS = 2 ** 52;

const Word = Schema.optionalKey(Schema.NullOr(Schema.String));
const Held = Schema.optionalKey(Schema.Unknown);

/** Codex's `auth.json`, every field the runtime copies or reads; one it does not name is never copied. */
const Auth = Schema.Struct({
  auth_mode: Word,
  OPENAI_API_KEY: Word,
  personal_access_token: Word,
  agent_identity: Held,
  bedrock_api_key: Held,
  bedrock_access_keys: Held,
  tokens: Schema.optionalKey(
    Schema.NullOr(Schema.Struct({ id_token: Word, access_token: Schema.String, refresh_token: Word, account_id: Word })),
  ),
  last_refresh: Word,
});
const readAuth = Schema.decodeUnknownOption(Schema.fromJsonString(Auth));
type Stored = typeof Auth.Type | undefined;

const readClaims = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ exp: Schema.Finite })));

const MODES: readonly CodexAuthMode[] = [
  'apikey',
  'chatgpt',
  'chatgptAuthTokens',
  'agentIdentity',
  'personalAccessToken',
  'bedrockApiKey',
  'bedrockAccessKeys',
];

/** The host's own sign-in file. */
const authFile = () => path.join(codexHome(), AUTH_FILE);

/** What the host's own sign-in file holds now, undefined where there is none or it does not decode. */
const codexStored = () => {
  try {
    return Option.getOrUndefined(readAuth(fs.readFileSync(authFile(), 'utf8')));
  } catch {
    return undefined;
  }
};

/** How often a sign-in file that is there and does not decode is read again before it stands as no sign-in, and how far apart, in ms. */
const [REREADS, REREAD_MS] = [10, 50];

/**
 * What the host's own sign-in file holds: Codex writes it in place, so one caught half written is read again, `rereadMs` apart, until it
 * is whole.
 */
const codexStoredWhole = async (rereadMs: number) => {
  for (let left = REREADS; ; left--) {
    const stored = codexStored();
    if (stored !== undefined || left === 0 || !fs.existsSync(authFile())) return stored;
    await pause(rereadMs);
  }
};

/** What the copy of `stored` carries (`codexCopyOf`). */
const copyOf = (stored: Stored) => {
  if (stored === undefined) return 'none';
  const { auth_mode: named, OPENAI_API_KEY, personal_access_token, agent_identity, bedrock_api_key, bedrock_access_keys, tokens } = stored;
  const keys = [OPENAI_API_KEY, personal_access_token, agent_identity, bedrock_api_key, bedrock_access_keys];
  const mode = named === undefined || named === null ? null : (MODES.find((m) => m === named) ?? 'other');
  return codexCopyOf({ mode, key: keys.some((k) => k !== undefined && k !== null), tokens: Boolean(tokens?.access_token) });
};

/**
 * When ChatGPT's access token `token`, last renewed at `renewed`, lapses: as it says itself, else as Codex reckons it; null for neither.
 */
const lapseOf = (token: string, renewed: string | null | undefined) => {
  const claims = readClaims(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
  const at = Option.isSome(claims) ? claims.value.exp * 1000 : Date.parse(renewed ?? '') + UNDATED_LIFE_MS;
  return Number.isNaN(at) ? null : Math.min(LATEST_MS, Math.max(0, Math.round(at)));
};

/** The sign-in's copy, in the engine's store `root`. */
const signInCopy = (root: string) =>
  ({
    file: path.join(root, LOGIN_FOLDER, AUTH_FILE),
    kept: (stored) => {
      const copied = copyOf(stored);
      if (copied === 'none') return undefined;
      const { tokens, auth_mode: mode, last_refresh: renewed } = stored ?? {};
      if (copied === 'key' || !tokens) return { expiresAt: null, refreshable: false };
      return {
        expiresAt: lapseOf(tokens.access_token, renewed),
        refreshable: mode !== 'chatgptAuthTokens' && Boolean(tokens.refresh_token),
      };
    },
    text: (stored) => {
      const { tokens, ...others } = stored ?? {};
      if (copyOf(stored) !== 'tokens') return JSON.stringify(others);
      const { id_token, access_token, account_id } = tokens ?? {};
      return JSON.stringify({
        auth_mode: 'chatgptAuthTokens',
        tokens: { id_token, access_token, refresh_token: '', account_id },
        last_refresh: others.last_refresh,
      });
    },
  }) satisfies Copy<Stored> as Copy<Stored>;

/** An answer of the app-server, by the id of what it answers: a request of the server's own names a method too. */
const readAnswer = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ id: Schema.Finite, method: Schema.optionalKey(Schema.Undefined) })),
);

/**
 * Codex asked to renew the host's own sign-in, by `codex app-server`'s `account/read`, with no session, from a folder that holds no
 * settings. Resolves once it has exited; its process group is killed at `stop`.
 */
const renewalAsked = (program: string, root: string, stop: AbortSignal) =>
  new Promise<void>((resolve) => {
    const child = spawn(program, ['app-server', ...FILE_SIGN_IN], {
      cwd: folderMade(root, REFRESH_FOLDER),
      env: { ...withoutTelemetry(process.env), CODEX_HOME: codexHome() },
      stdio: ['pipe', 'pipe', 'ignore'],
      detached: true,
    });
    const say = (message: object) => child.stdin.write(`${JSON.stringify(message)}\n`);
    child.on('error', () => resolve());
    child.on('close', () => resolve());
    child.stdin.on('error', () => {});
    stop.addEventListener('abort', () => {
      if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {}
    });
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      const answered = Option.getOrUndefined(readAnswer(line))?.id;
      if (answered === 1) {
        say({ method: 'initialized' });
        say({ id: 2, method: 'account/read', params: { refreshToken: true } });
      }
      if (answered === 2) child.stdin.end();
    });
    say({ id: 1, method: 'initialize', params: { clientInfo: { name: 'agent-runtime', title: 'Agent runtime', version: '1' } } });
  });

/**
 * The copy of Codex's sign-in every walled session reads (`HandedCopy`), kept by the engine whose store is the root it is asked for.
 * @param program Which Codex renews the host's sign-in, asked at each renewal.
 * @param withinMs How long one renewal may take, in milliseconds, `RENEW_MS` where absent.
 * @param rereadMs How far apart a sign-in file caught half written is read again, in milliseconds.
 */
export const codexSignInCopy =
  (program: () => string, withinMs?: number, rereadMs = REREAD_MS) =>
  (root: string) => {
    const copy = signInCopy(root);
    const handing: Handing<Stored> = {
      copy,
      stored: () => codexStoredWhole(rereadMs),
      withinMs,
      ask: (stop) => renewalAsked(program(), root, stop),
    };
    return {
      file: copy.file,
      settled: () => settled(handing),
      leftMs: (now) => leftMsOf(copy, codexStored(), now),
      watched: {
        folder: codexHome,
        file: AUTH_FILE,
        handedIn: path.dirname(copy.file),
        sync: () => {
          const stored = codexStored();
          if (stored !== undefined || !fs.existsSync(authFile())) synced(copy, stored);
        },
      },
    } satisfies HandedCopy;
  };
