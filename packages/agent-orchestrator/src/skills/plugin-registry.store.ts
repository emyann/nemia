/**
 * What npm answers of a package's current version, asked with `npm view` and no registry client of ours, so it reads the machine's own
 * registry settings as the install of a local server does. npm runs in a folder of its own with a manifest, so no project's settings are
 * read, and none of the plugin fetched beside it.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Option, Schema } from 'effect';
import { currentVersionOf } from './plugin/npm-command.ts';

/** How long npm is given to answer one question. */
const ANSWER_MS = 30_000;

/** One retry, a second later: a person waits on the answer, and npm's own retries outlast it. */
const ONE_RETRY = ['--fetch-retries=1', '--fetch-retry-mintimeout=1000'] as const;

/** The most text kept of what npm prints: the versions of the largest packages are well under it. */
const PRINTED_MOST = 4_000_000;

/** The most of npm's own words a refusal repeats. */
const SAID_MOST = 300;

/** What npm printed for one question: a version, a list of them, or its error. */
const Printed = Schema.fromJsonString(
  Schema.Union([
    Schema.String,
    Schema.Array(Schema.String),
    Schema.Struct({ error: Schema.Struct({ code: Schema.optionalKey(Schema.String), summary: Schema.optionalKey(Schema.String) }) }),
  ]),
);

/** What npm answered of a package's version: the current one, that nothing matches, or that it did not answer, with why. */
export type VersionAnswer =
  | { readonly kind: 'version'; readonly version: string }
  | { readonly kind: 'none' }
  | { readonly kind: 'unanswered'; readonly why: string };

const unanswered = (why: string) => ({ kind: 'unanswered', why: why.trim().slice(0, SAID_MOST) }) satisfies VersionAnswer;

/** What `npm view <what> <field> --json` printed and how it ended, run in `folder`; stopped once out of time or past what is kept. */
const viewed = (folder: string, what: string, field: string) =>
  Effect.callback<{ readonly text: string } | { readonly why: string }>((resume) => {
    const child = spawn('npm', ['view', what, field, '--json', ...ONE_RETRY], { cwd: folder, stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    let said = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      text += chunk;
      if (text.length <= PRINTED_MOST) return;
      child.kill();
      resume(Effect.succeed({ why: 'npm printed more than Nemia reads' }));
    });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (said = (said + chunk).slice(0, SAID_MOST)));
    child.once('error', (err) => resume(Effect.succeed({ why: err.message })));
    child.once('close', (code, signal) =>
      resume(Effect.succeed(text.trim() === '' && code !== 0 ? { why: said || `npm ended with ${signal ?? `exit ${code}`}` } : { text })),
    );
    return Effect.sync(() => child.kill());
  }).pipe(
    Effect.timeoutOrElse({
      duration: ANSWER_MS,
      orElse: () => Effect.succeed({ why: `npm answered nothing in ${ANSWER_MS / 1000}s` }),
    }),
  );

/** One question's answer: the versions npm printed, or why there are none. */
const versionsAt = (folder: string, what: string, field: string) =>
  Effect.map(viewed(folder, what, field), (printed) => {
    if ('why' in printed) return unanswered(printed.why);
    if (printed.text.trim() === '') return { kind: 'none' } as const;
    const read = Option.getOrUndefined(Schema.decodeUnknownOption(Printed)(printed.text));
    if (read === undefined) return unanswered('npm printed something else than a version');
    if (typeof read === 'string') return { kind: 'versions', versions: [read], one: true } as const;
    if (!('error' in read)) return { kind: 'versions', versions: read, one: false } as const;
    return read.error.code === 'E404'
      ? ({ kind: 'none' } as const)
      : unanswered([read.error.code, read.error.summary].filter(Boolean).join(': ') || 'npm failed');
  });

/**
 * The version of the package `identifier` that is current now for what is asked of it, chosen as npx chooses it (`currentVersionOf`).
 * @param work A folder npm is run in, beneath which this makes its own.
 * @param identifier The package's name.
 * @param wanted What is asked of its version, a range or a tag; empty for its latest.
 */
export const currentVersion = Effect.fn('currentVersion')(function* (work: string, identifier: string, wanted: string) {
  const folder = path.join(work, 'npm');
  yield* Effect.sync(() => {
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'package.json'), '{"private":true}\n');
  });
  const matching = yield* versionsAt(folder, `${identifier}@${wanted === '' ? 'latest' : wanted}`, 'version');
  if (matching.kind !== 'versions') return matching satisfies VersionAnswer;
  const latest = matching.one ? undefined : yield* versionsAt(folder, identifier, 'dist-tags.latest');
  if (latest?.kind === 'unanswered') return latest satisfies VersionAnswer;
  const version = currentVersionOf({
    matching: matching.versions,
    latest: latest?.kind === 'versions' ? (latest.versions.at(0) ?? null) : null,
  });
  return (version === null ? { kind: 'none' } : { kind: 'version', version }) satisfies VersionAnswer;
});
