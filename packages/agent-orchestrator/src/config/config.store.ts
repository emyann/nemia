/**
 * The `WF_` environment the package reads: where the store lives (`WF_ROOT`), the daemon's two ceilings (`WF_MAX_CONCURRENT`,
 * `WF_MAX_RUNS`), whether a pass judges its runs at rest in full (`WF_VERIFY_REST`), whether a finished run keeps its worktrees
 * (`WF_KEEP_WORKTREES`), how long an ended run keeps its worktree or work folder (`WF_TEARDOWN_SUCCEEDED_DAYS`,
 * `WF_TEARDOWN_FAILED_DAYS`) and its transcripts (`WF_TEARDOWN_TRANSCRIPTS_DAYS`), how long that worktree waits for a program's duty and
 * after how long a duty is late (`WF_TEARDOWN_DUTY_HOURS`, `WF_DUTY_LATE_MINUTES`), how long the series are kept
 * (`WF_METRICS_MINUTE_DAYS`, `WF_METRICS_HOUR_DAYS`), and the memory limit each session runs under by default and the slice its scope is
 * made in (`WF_MEMORY_LIMIT`, `WF_CGROUP_PARENT`), the memory each asks of the machine by default and the floor the daemon keeps
 * (`WF_MEMORY_REQUEST`, `WF_MEMORY_RESERVED`), and whether the daemon of an archive install checks for a newer release
 * (`NEMIA_RELEASE_CHECK`), the folders the person's folder listing may read (`WF_FOLDER_ROOTS`), and the names of the daemon's variables
 * every run is let have (`NEMIA_PASS_ENV`). Each is an Effect `Config` with its
 * default, and each has a plain reader that takes the environment it is given — never `process.env` by default — and answers the value or
 * throws `Invalid`, exit 2, in the variable's own words. A value that is set and not one the variable takes is refused, never read as its
 * default. Reads no disk.
 *
 * A program reads them as services with no default, given where it is composed: `StoreConfig`, every setting, and `StoreRoot`, the store's
 * directory, both given by `storeConfigLayer(env)` (`root.store.ts`, which imports this file) — `src/cli/main.ts` and the daemon from
 * `process.env`, the api from its own, a test from a record it means. A program given none does not compile, so none silently reads the
 * process's environment, as Effect's default `ConfigProvider` would.
 */
import os from 'node:os';
import path from 'node:path';
import { Config, ConfigProvider, Context, Effect, Layer, Result, Schema } from 'effect';
import { memoryBytesOf, memoryQuantityRefusal } from 'agent-runtime/vocabulary';
import { daysOfWord } from 'objects';
import { Invalid } from '../refusal/refusal.ts';

/** An environment as a reader takes it: `process.env`, or a record a test means. */
export type Env = Readonly<Record<string, string | undefined>>;

/** A whole number from 1, or blank, spaces around it allowed. */
const FROM_ONE = /^\s*(0*[1-9]\d*)?\s*$/;

/** Sessions at work per pool at once when `WF_MAX_CONCURRENT` is unset, empty or blank. */
const SESSIONS = 2;

/** A whole number from 0, or blank for 0, spaces around it allowed. */
const FROM_ZERO = /^\s*\d*\s*$/;

/**
 * `WF_ROOT`: an absolute path; `~/.agent-workflows` when unset. Made when read, so the home it defaults under is the one of the moment it
 * is read, never the one this module loaded under.
 */
const root = () =>
  Config.schema(Schema.String.check(Schema.makeFilter((value: string) => path.isAbsolute(value))), 'WF_ROOT').pipe(
    Config.withDefault(path.join(os.homedir(), '.agent-workflows')),
  );

/** `WF_MAX_CONCURRENT`: sessions at work per pool at once, a whole number from 1; `SESSIONS` when unset, empty or blank. */
const concurrent = Config.schema(Schema.String.check(Schema.isPattern(FROM_ONE)), 'WF_MAX_CONCURRENT').pipe(
  Config.map((value) => (value.trim() ? Number(value.trim()) : SESSIONS)),
  Config.withDefault(SESSIONS),
);

/** `WF_MAX_RUNS`: runs in flight at once, a whole number; 0, for no cap, when unset, empty or blank. */
const runs = Config.schema(Schema.String.check(Schema.isPattern(FROM_ZERO)), 'WF_MAX_RUNS').pipe(
  Config.map((value) => Number(value.trim())),
  Config.withDefault(0),
);

/** `WF_KEPT_TURNS`: the places kept per pool for a person's turn, a whole number from 0; 1 when unset, empty or blank. */
const keptTurnsConfig = Config.schema(Schema.String.check(Schema.isPattern(FROM_ZERO)), 'WF_KEPT_TURNS').pipe(
  Config.map((value) => (value.trim() ? Number(value.trim()) : 1)),
  Config.withDefault(1),
);

/** `WF_VERIFY_REST`: `1` on, `0` off; off when unset or empty. */
const verifyRest = Config.schema(Schema.Literals(['0', '1']), 'WF_VERIFY_REST').pipe(
  Config.map((value) => value === '1'),
  Config.withDefault(false),
);

/** `WF_KEEP_WORKTREES`: `1` on, `0` off; off when unset or empty. */
const keepWorktrees = Config.schema(Schema.Literals(['0', '1']), 'WF_KEEP_WORKTREES').pipe(
  Config.map((value) => value === '1'),
  Config.withDefault(false),
);

/** Days a run that succeeded and is not merged keeps its worktree when `WF_TEARDOWN_SUCCEEDED_DAYS` is unset, empty or blank. */
const SUCCEEDED_DAYS = 3;

/** Days a run that failed or was cancelled keeps its worktree when `WF_TEARDOWN_FAILED_DAYS` is unset, empty or blank. */
const FAILED_DAYS = 7;

/** Hours an ended run's worktree waits for a program's duty when `WF_TEARDOWN_DUTY_HOURS` is unset, empty or blank. */
const DUTY_HOURS = 24;

/** Minutes after its asking a program's duty is late when `WF_DUTY_LATE_MINUTES` is unset, empty or blank. */
const LATE_MINUTES = 60;

/** A whole number from 0, up to five digits, or blank, spaces around it allowed. */
const WHOLE = /^\s*\d{0,5}\s*$/;

/** A whole number read from the variable `name`, `unset` when it is unset, empty or blank. */
const wholeNumberOf = (name: string, unset: number) =>
  Config.schema(Schema.String.check(Schema.isPattern(WHOLE)), name).pipe(
    Config.map((value) => (value.trim() ? Number(value.trim()) : unset)),
    Config.withDefault(unset),
  );

/** Days a finished run keeps its sessions' transcripts when `WF_TEARDOWN_TRANSCRIPTS_DAYS` is unset, empty or blank. */
const TRANSCRIPTS_DAYS = 30;

/** Days a thing is kept, from 0, or `never`: read from the variable `name`, `unset` when it is unset, empty or blank. */
const daysKeptOf = (name: string, unset: number) =>
  Config.schema(Schema.String.check(Schema.makeFilter((value: string) => !value.trim() || daysOfWord(value) !== undefined)), name).pipe(
    Config.map((value) => daysOfWord(value) ?? unset),
    Config.withDefault(unset),
  );

/** `WF_TEARDOWN_TRANSCRIPTS_DAYS`: days from 0, or `never`, a finished run keeps its transcripts after its last activity. */
const teardownTranscripts = daysKeptOf('WF_TEARDOWN_TRANSCRIPTS_DAYS', TRANSCRIPTS_DAYS);

/**
 * `WF_TEARDOWN_SUCCEEDED_DAYS`: days from 0, or `never`, a run that succeeded and is not merged keeps its worktree or its work folder
 * after its last activity.
 */
const teardownSucceeded = daysKeptOf('WF_TEARDOWN_SUCCEEDED_DAYS', SUCCEEDED_DAYS);

/** `WF_TEARDOWN_FAILED_DAYS`: days from 0, or `never`, a run that failed or was cancelled keeps its worktree or its work folder. */
const teardownFailed = daysKeptOf('WF_TEARDOWN_FAILED_DAYS', FAILED_DAYS);

/** `WF_TEARDOWN_DUTY_HOURS`: hours from 0 an ended run's worktree waits for a program's duty once it is asked. */
const teardownDuty = wholeNumberOf('WF_TEARDOWN_DUTY_HOURS', DUTY_HOURS);

/** `WF_DUTY_LATE_MINUTES`: minutes from 0 after its asking a program's duty that is not done is late. */
const dutyLate = wholeNumberOf('WF_DUTY_LATE_MINUTES', LATE_MINUTES);

/** Days of minute lines kept when `WF_METRICS_MINUTE_DAYS` is unset or empty. */
const MINUTE_DAYS = 30;

/** `WF_METRICS_MINUTE_DAYS`: days of minute lines kept, a whole number from 2, so a day's range always has yesterday; 30 when unset. */
const minuteDays = Config.schema(Schema.String.check(Schema.isPattern(/^\s*0*([2-9]|[1-9]\d+)\s*$/)), 'WF_METRICS_MINUTE_DAYS').pipe(
  Config.map((value) => Number(value.trim())),
  Config.withDefault(MINUTE_DAYS),
);

/** `WF_METRICS_HOUR_DAYS`: days of hour lines kept, a whole number from 1; undefined, kept until pruned, when unset. */
const hourDays = Config.schema(Schema.String.check(Schema.isPattern(/^\s*0*[1-9]\d*\s*$/)), 'WF_METRICS_HOUR_DAYS').pipe(
  Config.map((value) => Number(value.trim())),
  Config.withDefault(undefined),
);

/** `variable`: a Kubernetes quantity the runtime reads (`memoryQuantityRefusal`), trimmed; undefined when unset or blank. */
const quantity = (variable: string) =>
  Config.schema(
    Schema.String.check(Schema.makeFilter((value: string) => !value.trim() || memoryQuantityRefusal(value.trim()) === undefined)),
    variable,
  ).pipe(
    Config.map((value) => value.trim() || undefined),
    Config.withDefault(undefined),
  );

/** `WF_MEMORY_LIMIT`: a quantity; undefined, no limit, unset or blank. */
const memory = quantity('WF_MEMORY_LIMIT');

/** `WF_MEMORY_REQUEST`: a quantity; undefined, each session asking its limit, unset or blank. */
const request = quantity('WF_MEMORY_REQUEST');

/** What a check asks of the machine where nothing names an amount: above the highest peak measured of a check that only reads a folder. */
const CHECK_REQUEST = '256Mi';

/**
 * What the install of a run's packages asks of the machine at most: above the highest peak measured of an `npm ci` of a repository of
 * several workspaces and their build tools, 2296Mi where npm's cache holds its packages already, and 1042Mi where it fetches them.
 */
const INSTALL_REQUEST = '2560Mi';

/** `WF_CHECK_MEMORY_REQUEST`: a quantity; undefined, the small default (`CHECK_REQUEST`), unset or blank. */
const checkRequest = quantity('WF_CHECK_MEMORY_REQUEST');

/** `WF_MEMORY_RESERVED`: a quantity; undefined, the default floor, unset or blank. */
const reserved = quantity('WF_MEMORY_RESERVED');

/** A systemd slice's unit name: letters, digits, `_`, `-`, `.`, `:` and `@`, ending `.slice`, as `systemd-run --slice=` takes one. */
const SLICE = /^[\w:@.-]*[\w:@-]\.slice$/;

/** `WF_CGROUP_PARENT`: a slice's unit name (`SLICE`); undefined, the user manager's root slice, when unset or empty. */
const slice = Config.schema(Schema.String.check(Schema.isPattern(SLICE)), 'WF_CGROUP_PARENT').pipe(
  Config.map((value) => value),
  Config.withDefault(undefined),
);

/** `NEMIA_RELEASE_CHECK`: `off` turns the release check off, `on` on; on when unset or empty. */
const releaseCheckOn = Config.schema(Schema.Literals(['on', 'off']), 'NEMIA_RELEASE_CHECK').pipe(
  Config.map((value) => value === 'on'),
  Config.withDefault(true),
);

/**
 * `config` read from `env`, or `Invalid` with the words `refusal` gives the value `name` has there. `keepEmpty` reads an empty value as a
 * value, where Effect's provider otherwise reads it as unset.
 */
function read<T>(config: Config.Config<T>, name: string, env: Env, refusal: (value: string) => string, keepEmpty = false) {
  const provider = ConfigProvider.fromEnvRecord({ ...env }, { preserveEmptyStrings: keepEmpty });
  const parsed = Effect.runSync(Effect.result(config.parse(provider)));
  if (Result.isSuccess(parsed)) return parsed.success;
  throw new Invalid({ message: refusal(env[name] ?? ''), details: { causes: [{ reason: 'FieldValueInvalid', field: `env.${name}` }] } });
}

/**
 * `WF_ROOT`, the store's directory: an absolute path, or `~/.agent-workflows` when unset. Refused when relative, since each process would
 * read a store of its own under its working directory, and when empty, which would read the working directory itself.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const wfRoot = (env: Env) =>
  read(
    root(),
    'WF_ROOT',
    env,
    (value) =>
      `WF_ROOT=${value} is not an absolute path. It is the directory where runs and the engine's board live, the same for every process that reads them: WF_ROOT=/srv/wf — or unset, for ~/.agent-workflows.`,
    true,
  );

/**
 * `WF_MAX_CONCURRENT`, sessions at work per pool at once: a whole number from 1, or 2 when unset, empty or blank.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const maxConcurrent = (env: Env) =>
  read(
    concurrent,
    'WF_MAX_CONCURRENT',
    env,
    (value) =>
      `WF_MAX_CONCURRENT=${value} is not a count from 1. It is the most sessions at work per pool at once, a whole number: WF_MAX_CONCURRENT=4 — or unset, for 2.`,
  );

/**
 * `WF_KEPT_TURNS`, the room the engine keeps for a person's turn: as many places per pool beyond `WF_MAX_CONCURRENT`, and as many
 * sessions' default asks of the machine's memory. No other work is admitted into either, but that a check may start in that memory, never
 * in a kept place. A whole number from 0, 0 keeping none, or 1 when unset, empty or blank.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const keptTurns = (env: Env) =>
  read(
    keptTurnsConfig,
    'WF_KEPT_TURNS',
    env,
    (value) =>
      `WF_KEPT_TURNS=${value} is not a count from 0. It is the turns a person waits on that the daemon keeps room for beyond WF_MAX_CONCURRENT, a whole number: WF_KEPT_TURNS=1 — or 0 to keep none.`,
  );

/**
 * `WF_MAX_RUNS`, the cap on runs in flight: a whole number, or 0 — unset, empty or blank too — for none. Refused when it is anything else:
 * read as no cap, a mistyped value would lift the cap it was set to hold.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const maxRuns = (env: Env) =>
  read(
    runs,
    'WF_MAX_RUNS',
    env,
    (value) =>
      `WF_MAX_RUNS=${value} is not a count. It is the most runs in flight at once, a whole number: WF_MAX_RUNS=2 — or 0, or unset, for no cap.`,
  );

/**
 * `WF_KEEP_WORKTREES`, whether the daemon leaves every finished run its worktrees, for a person to prune by hand: `1` keeps them; `0`,
 * unset or empty and a finished run is freed. Refused when it is anything else: read as off, a mistyped value would free what it was
 * set to keep.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const keepsWorktrees = (env: Env) =>
  read(
    keepWorktrees,
    'WF_KEEP_WORKTREES',
    env,
    (value) =>
      `WF_KEEP_WORKTREES=${value} is neither 1 nor 0. It keeps the worktrees of every finished run, which the daemon otherwise removes: WF_KEEP_WORKTREES=1 — or 0, or unset, to have them freed.`,
  );

/**
 * `WF_TEARDOWN_SUCCEEDED_DAYS`, how many days after its last activity a run that succeeded and is not merged keeps its worktree, or its
 * work folder where it is a folder run: a whole number from 0, or `never` for no date; 3 when unset, empty or blank.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const teardownSucceededDays = (env: Env) =>
  read(
    teardownSucceeded,
    'WF_TEARDOWN_SUCCEEDED_DAYS',
    env,
    (value) =>
      `WF_TEARDOWN_SUCCEEDED_DAYS=${value} is not a count of days. It is how many days a run that succeeded and is not merged keeps its worktree or its work folder after its last activity, a whole number from 0, or never: WF_TEARDOWN_SUCCEEDED_DAYS=3 — or unset, for ${SUCCEEDED_DAYS}.`,
  );

/**
 * `WF_TEARDOWN_FAILED_DAYS`, how many days after its last activity a run that failed or was cancelled keeps its worktree, or its work
 * folder where it is a folder run: a whole number from 0, or `never` for no date; 7 when unset, empty or blank.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const teardownFailedDays = (env: Env) =>
  read(
    teardownFailed,
    'WF_TEARDOWN_FAILED_DAYS',
    env,
    (value) =>
      `WF_TEARDOWN_FAILED_DAYS=${value} is not a count of days. It is how many days a run that failed or was cancelled keeps its worktree or its work folder after its last activity, a whole number from 0, or never: WF_TEARDOWN_FAILED_DAYS=7 — or unset, for ${FAILED_DAYS}.`,
  );

/**
 * `WF_TEARDOWN_TRANSCRIPTS_DAYS`, how many days after its last activity a finished run keeps the transcripts of its sessions, those in the
 * folders Nemia hands a harness: a whole number from 0, or `never` for no date; 30 when unset, empty or blank.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const teardownTranscriptsDays = (env: Env) =>
  read(
    teardownTranscripts,
    'WF_TEARDOWN_TRANSCRIPTS_DAYS',
    env,
    (value) =>
      `WF_TEARDOWN_TRANSCRIPTS_DAYS=${value} is not a count of days. It is how many days a finished run keeps its sessions' transcripts after its last activity, a whole number from 0, or never: WF_TEARDOWN_TRANSCRIPTS_DAYS=30 — or unset, for ${TRANSCRIPTS_DAYS}.`,
  );

/**
 * `WF_TEARDOWN_DUTY_HOURS`, how many hours an ended run's worktree waits for a duty a program was asked, before it goes without it: a
 * whole number from 0, or 24 when unset, empty or blank.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const teardownDutyHours = (env: Env) =>
  read(
    teardownDuty,
    'WF_TEARDOWN_DUTY_HOURS',
    env,
    (value) =>
      `WF_TEARDOWN_DUTY_HOURS=${value} is not a count of hours. It is how many hours an ended run's worktree waits for a duty a program was asked, a whole number from 0: WF_TEARDOWN_DUTY_HOURS=24 — or unset, for ${DUTY_HOURS}.`,
  );

/**
 * `WF_DUTY_LATE_MINUTES`, how many minutes after it was asked a program's duty that is not done is late, and says so on its run: a whole
 * number from 0, or 60 when unset, empty or blank.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const dutyLateMinutes = (env: Env) =>
  read(
    dutyLate,
    'WF_DUTY_LATE_MINUTES',
    env,
    (value) =>
      `WF_DUTY_LATE_MINUTES=${value} is not a count of minutes. It is how many minutes after a program was asked for a duty the run says it is late, a whole number from 0: WF_DUTY_LATE_MINUTES=60 — or unset, for ${LATE_MINUTES}.`,
  );

/**
 * `WF_VERIFY_REST`, whether the informer's answers and the open runs are verified against the statuses: `1` on; `0`, unset or empty off.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const verifiesRest = (env: Env) =>
  read(
    verifyRest,
    'WF_VERIFY_REST',
    env,
    (value) =>
      `WF_VERIFY_REST=${value} is neither 1 nor 0. It verifies the informer's answers and the open runs against the statuses, which costs a read of every run: WF_VERIFY_REST=1 — or 0, or unset, for off.`,
  );

/**
 * `WF_METRICS_MINUTE_DAYS`, the days of minute lines the series keep: a whole number from 2, or 30 when unset or empty.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const metricsMinuteDays = (env: Env) =>
  read(
    minuteDays,
    'WF_METRICS_MINUTE_DAYS',
    env,
    (value) =>
      `WF_METRICS_MINUTE_DAYS=${value} is not a whole number from 2. It is how many days of the series' minute lines are kept, two at least so a day's range has yesterday: WF_METRICS_MINUTE_DAYS=30 — or unset, for 30.`,
  );

/**
 * `WF_METRICS_HOUR_DAYS`, the days of hour lines the series keep: a whole number from 1, or undefined — kept until pruned — when unset.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const metricsHourDays = (env: Env) =>
  read(
    hourDays,
    'WF_METRICS_HOUR_DAYS',
    env,
    (value) =>
      `WF_METRICS_HOUR_DAYS=${value} is not a whole number from 1. It is how many days of the series' hour lines are kept: WF_METRICS_HOUR_DAYS=365 — or unset, to keep them until you delete them.`,
  );

/**
 * `WF_MEMORY_LIMIT`, the memory limit every session and check the daemon files runs under when its step names none (the engine's
 * `defaultLimits`): a Kubernetes quantity, `8Gi`, `512Mi`, `4G`, as written, or undefined — no limit — when unset, empty or blank. Refused
 * in the runtime's words when it is anything else: read as no limit, a mistyped value would lift the bound it was set to hold.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const memoryLimit = (env: Env) =>
  read(
    memory,
    'WF_MEMORY_LIMIT',
    env,
    (value) =>
      `WF_MEMORY_LIMIT=${value} is not a memory limit: ${memoryQuantityRefusal(value.trim()) ?? ''} It is what each session runs under when its step names no \`memory:\`, a Kubernetes quantity: WF_MEMORY_LIMIT=8Gi — or unset, for no limit.`,
  );

/**
 * `WF_MEMORY_REQUEST`, the memory every session and check the daemon files asks of the machine when its step names none (the engine's
 * default request), which the runtime admits it by: a Kubernetes quantity, as written, or undefined — each asks its limit, as
 * Kubernetes defaults a request — when unset, empty or blank. Refused in the runtime's words when it is anything else, and when it is
 * above `WF_MEMORY_LIMIT`, since no session may ask more than it may hold.
 * @param env The environment the variable is read from, as `process.env` holds it; its `WF_MEMORY_LIMIT` is read too.
 */
export const memoryRequest = (env: Env) => {
  const value = read(
    request,
    'WF_MEMORY_REQUEST',
    env,
    (said) =>
      `WF_MEMORY_REQUEST=${said} is not a memory request: ${memoryQuantityRefusal(said.trim()) ?? ''} It is what each session asks of the machine, which the daemon admits it by, when its step names no \`memory:\`, a Kubernetes quantity: WF_MEMORY_REQUEST=2560Mi — or unset, for each to ask its limit.`,
  );
  const limit = memoryLimit(env);
  if (value === undefined || limit === undefined) return value;
  const asked = memoryBytesOf(value);
  const held = memoryBytesOf(limit);
  if (asked !== undefined && held !== undefined && asked > held)
    throw new Invalid({
      message: `WF_MEMORY_REQUEST=${value} is above WF_MEMORY_LIMIT=${limit}: a session cannot ask more than it may hold. Lower WF_MEMORY_REQUEST to WF_MEMORY_LIMIT or under (WF_MEMORY_REQUEST=2560Mi), or raise WF_MEMORY_LIMIT.`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'env.WF_MEMORY_REQUEST' }] },
    });
  return value;
};

/** Whether the quantity `asked` is more than the quantity `held`; not where the runtime reads no bytes off either. */
const isAbove = (asked: string, held: string) => (memoryBytesOf(asked) ?? 0) > (memoryBytesOf(held) ?? Infinity);

/**
 * `WF_CHECK_MEMORY_REQUEST`, the memory every check the daemon files asks of the machine when neither it nor its step names an amount
 * (`memoryRequest:`, `checkMemory:`), which the runtime admits it by: a Kubernetes quantity, as written; or, unset, empty or blank, the
 * small default (`CHECK_REQUEST`), or `WF_MEMORY_LIMIT` where that is lower. A heavy check names its own. Refused in the runtime's words
 * when it is anything else, and when it is above `WF_MEMORY_LIMIT`, since no task may ask more than it may hold.
 * @param env The environment the variable is read from, as `process.env` holds it; its `WF_MEMORY_LIMIT` is read too.
 */
export const checkMemoryRequest = (env: Env) => {
  const value = read(
    checkRequest,
    'WF_CHECK_MEMORY_REQUEST',
    env,
    (said) =>
      `WF_CHECK_MEMORY_REQUEST=${said} is not a check's memory request: ${memoryQuantityRefusal(said.trim()) ?? ''} It is what each check asks of the machine, which the daemon admits it by, when neither it nor its step names an amount, a Kubernetes quantity: WF_CHECK_MEMORY_REQUEST=512Mi — or unset, for ${CHECK_REQUEST}.`,
  );
  const limit = memoryLimit(env);
  if (value === undefined) return limit !== undefined && isAbove(CHECK_REQUEST, limit) ? limit : CHECK_REQUEST;
  if (limit !== undefined && isAbove(value, limit))
    throw new Invalid({
      message: `WF_CHECK_MEMORY_REQUEST=${value} is above WF_MEMORY_LIMIT=${limit}: a check cannot ask more than it may hold. Lower WF_CHECK_MEMORY_REQUEST to WF_MEMORY_LIMIT or under (WF_CHECK_MEMORY_REQUEST=${limit}), or raise WF_MEMORY_LIMIT.`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'env.WF_CHECK_MEMORY_REQUEST' }] },
    });
  return value;
};

/**
 * The memory the install of a run's packages asks of the machine, which the runtime admits it by: `INSTALL_REQUEST`, or what a session
 * asks by default (`WF_MEMORY_REQUEST`, else `WF_MEMORY_LIMIT`) where that is lower, so an install fits wherever a step on that default
 * does; a step that names a lower `memoryRequest:` of its own may fit where its install waits. Where a session asks nothing, what a check
 * asks (`checkMemoryRequest`): a machine nobody sized is not held to an amount it may never have.
 * @param env The environment the variables are read from, as `process.env` holds it.
 */
export const installMemoryRequest = (env: Env) => {
  const session = memoryRequest(env) ?? memoryLimit(env);
  if (session === undefined) return checkMemoryRequest(env);
  return isAbove(INSTALL_REQUEST, session) ? session : INSTALL_REQUEST;
};

/**
 * `WF_MEMORY_RESERVED`, the floor of the machine's memory the daemon keeps for itself and the machine, which it admits no session into:
 * a Kubernetes quantity, as written, or undefined — an eighth of the machine, 1 GiB at least (`reservedFor`) — when unset, empty or
 * blank. Refused in the runtime's words when it is anything else: read as the default, a mistyped value would keep a floor nobody set.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const memoryReserved = (env: Env) =>
  read(
    reserved,
    'WF_MEMORY_RESERVED',
    env,
    (said) =>
      `WF_MEMORY_RESERVED=${said} is not a memory floor: ${memoryQuantityRefusal(said.trim()) ?? ''} It is the memory the daemon keeps for itself and the machine, which no session is admitted into, a Kubernetes quantity: WF_MEMORY_RESERVED=2Gi — or unset, for an eighth of the machine, 1 GiB at least.`,
  );

/**
 * `WF_CGROUP_PARENT`, the systemd slice every limited session's scope is made in, as Docker's `--cgroup-parent`: a unit name ending
 * `.slice`, which an operator caps to bound the sessions together, or undefined — the user manager's root slice — when unset or empty.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const cgroupParent = (env: Env) =>
  read(
    slice,
    'WF_CGROUP_PARENT',
    env,
    (value) =>
      `WF_CGROUP_PARENT=${value} is not a slice's name. It is the systemd slice each limited session's scope is made in, a unit name of letters, digits and dashes ending .slice: WF_CGROUP_PARENT=sessions.slice — or unset, for the user manager's own.`,
  );

/**
 * `NEMIA_RELEASE_CHECK`, whether the daemon of an archive install asks its download base for the newest release every six hours
 * (`releaseCheck`, `src/release/check.verb.ts`): `off` never; `on`, unset or empty, it does. Refused when it is anything else: read as
 * either, a mistyped value would do what it was not set to.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const releaseCheck = (env: Env) =>
  read(
    releaseCheckOn,
    'NEMIA_RELEASE_CHECK',
    env,
    (value) =>
      `NEMIA_RELEASE_CHECK=${value} is neither on nor off. It is whether the daemon of an install from a published archive asks for the newest release every six hours: NEMIA_RELEASE_CHECK=off — or unset, for on.`,
  );

/**
 * `WF_FOLDER_ROOTS`, the folders under which the person's folder listing names folders, and under which it makes a folder a repository
 * (`foldersNamed`, `src/factory/folders/folders.verb.ts`): absolute paths separated by the system's path delimiter (`:` on Linux and
 * macOS), or the home of the user the daemon runs as when unset or blank, read when it is read. Refused when an entry is relative: each
 * process would read its own folders under its working directory.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const folderRoots = (env: Env) => {
  const value = env.WF_FOLDER_ROOTS ?? '';
  const roots = value
    .split(path.delimiter)
    .map((root) => root.trim())
    .filter((root) => root !== '');
  if (roots.length === 0) return [os.homedir()];
  if (roots.every((root) => path.isAbsolute(root))) return roots.map((root) => path.resolve(root));
  throw new Invalid({
    message: `WF_FOLDER_ROOTS=${value} holds a path that is not absolute. It is the folders the board's folder field lists folder names under, separated by ${path.delimiter}: WF_FOLDER_ROOTS=/srv/code${path.delimiter}/home/me — or unset, for the home of the user the daemon runs as.`,
    details: { causes: [{ reason: 'FieldValueInvalid', field: 'env.WF_FOLDER_ROOTS' }] },
  });
};

/**
 * `AE_ROOT`, the runtime's own store when it is run apart (`ae`): its path resolved, or `~/.agent-engine` when unset or blank. Read so
 * that the person's folder listing names nothing inside it; Nemia's daemon keeps its engine under `WF_ROOT`.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
const engineStore = (env: Env) => (env.AE_ROOT?.trim() ? path.resolve(env.AE_ROOT.trim()) : path.join(os.homedir(), '.agent-engine'));

/**
 * `WF_DEFAULT_FACTORY_STARTS`, whether a start may go to the default factory when it names none and no factory holds its folder, or when
 * it starts a card that names none: only with `1`, which the package's and the api's tests set for the starts they make in scratch
 * folders. Unset, by default, every such start is refused.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
const defaultFactoryStarts = (env: Env) => env.WF_DEFAULT_FACTORY_STARTS === '1';

/**
 * `WF_EXPOSED`, whether the store is marked exposed — reached from beyond this machine, through a bind, a proxy or a tunnel — so that the
 * api may listen on an address beyond the loopback (`bindOf`): only with `1`, which whoever exposes the store sets. Every store, exposed
 * or not, refuses a request to the api that presents no token (`callerGate`).
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const exposedStore = (env: Env) => env.WF_EXPOSED === '1';

/** A name a store may be served at: a DNS name, as a URL's host writes one, its trailing dot allowed, or an IPv6 address in brackets. */
const SERVED_NAME = /^(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.?|\[[0-9a-f:.]+\])$/i;

/**
 * `WF_SERVED_NAMES`, the names besides the loopback and the bound address (`NEMIA_BIND`) that a store marked exposed is reached at — a
 * Tailscale MagicDNS name, a proxy's — each a host with no port, separated by commas or white space, read in lower case without a trailing
 * dot: the names a write that presents no token may be addressed to there (the api's write guard), a pairing asked from another device
 * among them. None where it is unset or blank. A value that is no such list is refused rather than read as none, which would refuse
 * every pairing asked at the name the person meant.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const servedNames = (env: Env) => {
  const value = env.WF_SERVED_NAMES ?? '';
  const names = value.split(/[\s,]+/).filter((name) => name !== '');
  if (names.every((name) => SERVED_NAME.test(name))) return names.map((name) => name.toLowerCase().replace(/\.$/, ''));
  throw new Invalid({
    message: `WF_SERVED_NAMES=${value} is not a list of names this store is reached at. Give each host as a browser's address bar names it, with no scheme, port or wildcard, separated by commas: WF_SERVED_NAMES=nemia.example.ts.net — or unset it, for none besides the loopback and NEMIA_BIND.`,
    details: { causes: [{ reason: 'FieldValueInvalid', field: 'env.WF_SERVED_NAMES' }] },
  });
};

/**
 * The names a store is served at besides the loopback, which a write with no token may be addressed to (the api's write guard) and
 * `nemia doctor` says: on a store marked exposed, the address it binds (`bound`, `NEMIA_BIND`, an IPv6 one in brackets) but every
 * interface, which names none a browser reaches, and the names the person declares it reached by (`declared`, `WF_SERVED_NAMES`); none
 * on a store not marked exposed.
 * @param exposed Whether the store is marked exposed.
 * @param bound The address the api listens on.
 * @param declared The names the person declares the store reached by.
 */
export const servedNamesOf = (exposed: boolean, bound: string, declared: readonly string[]) => {
  if (!exposed) return [];
  if (bound === '' || bound === '0.0.0.0' || bound === '::') return declared;
  return [bound.includes(':') ? `[${bound.toLowerCase()}]` : bound, ...declared];
};

/**
 * `WF_SESSION_TOKEN`, the token of the session a command runs in, which says who calls a verb that proposes in its place
 * (`sessionCaller`; `nemia factory resolve`): undefined, the person, where it is unset or empty.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
const sessionToken = (env: Env) => env.WF_SESSION_TOKEN || undefined;

/**
 * The daemon's per-session variables: what it sets on each session it starts, and so what no process but a session's starts with — the
 * session's token, the memory limit and slice a limited session runs under, and the request and floor it was admitted by. A test seat
 * drops them, so a test reads what CI reads.
 */
export const SESSION_VARIABLES = [
  'WF_SESSION_TOKEN',
  'WF_MEMORY_LIMIT',
  'WF_MEMORY_REQUEST',
  'WF_CHECK_MEMORY_REQUEST',
  'WF_MEMORY_RESERVED',
  'WF_CGROUP_PARENT',
] as const;

/**
 * The daemon's serving variables: where its api listens (`NEMIA_BIND`), whether its store is marked exposed (`WF_EXPOSED`) and the names
 * it is reached at besides (`WF_SERVED_NAMES`), which a
 * service bound beyond its machine sets in its unit. No run inherits them; a test seat drops them for a shell that set one, so an api a
 * test starts listens on the loopback and the store it made reads as not exposed, as on CI; a test that means one sets it itself.
 */
export const SERVING_VARIABLES = ['NEMIA_BIND', 'WF_EXPOSED', 'WF_SERVED_NAMES'] as const;

/**
 * `NEMIA_PASS_ENV`, the names of the daemon's variables every run of every factory is let have beside what it needs, as an administrator
 * lists them in systemd's `PassEnvironment=`: split at commas, spaces around each dropped, as written, none where it is unset or blank.
 * Which of them may pass is `namesPassed`'s to say.
 * @param env The environment the variable is read from, as `process.env` holds it.
 */
export const passEnv = (env: Env) =>
  (env.NEMIA_PASS_ENV ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

/** Every `WF_` setting a program reads besides the root, each as its reader answers it. */
export type Settings = {
  readonly maxConcurrent: number;
  readonly keptTurns: number;
  readonly maxRuns: number;
  readonly verifyRest: boolean;
  readonly keepWorktrees: boolean;
  readonly teardownSucceededDays: number;
  readonly teardownFailedDays: number;
  readonly teardownTranscriptsDays: number;
  readonly teardownDutyHours: number;
  readonly dutyLateMinutes: number;
  readonly metricsMinuteDays: number;
  readonly metricsHourDays: number | undefined;
  readonly memoryLimit: string | undefined;
  readonly memoryRequest: string | undefined;
  readonly checkMemoryRequest: string;
  readonly installMemoryRequest: string;
  readonly memoryReserved: string | undefined;
  readonly cgroupParent: string | undefined;
  readonly defaultFactoryStarts: boolean;
  readonly sessionToken: string | undefined;
  readonly exposed: boolean;
  readonly servedNames: readonly string[];
  readonly releaseCheck: boolean;
  readonly passEnv: readonly string[];
  readonly folderRoots: readonly string[];
  readonly engineStore: string;
};

/**
 * `env`'s settings, each read by its reader when it is read, so a value set wrong is refused (`Invalid`, exit 2) by the program that
 * reads it and by no other: a command that never reads `WF_MAX_RUNS` runs whatever it holds, as it did when each read its own.
 * @param env The environment the settings are read from, as `process.env` holds it, each variable when its setting is read.
 */
export const settingsOf = (env: Env) =>
  ({
    get maxConcurrent() {
      return maxConcurrent(env);
    },
    get keptTurns() {
      return keptTurns(env);
    },
    get maxRuns() {
      return maxRuns(env);
    },
    get verifyRest() {
      return verifiesRest(env);
    },
    get keepWorktrees() {
      return keepsWorktrees(env);
    },
    get teardownSucceededDays() {
      return teardownSucceededDays(env);
    },
    get teardownFailedDays() {
      return teardownFailedDays(env);
    },
    get teardownTranscriptsDays() {
      return teardownTranscriptsDays(env);
    },
    get teardownDutyHours() {
      return teardownDutyHours(env);
    },
    get dutyLateMinutes() {
      return dutyLateMinutes(env);
    },
    get metricsMinuteDays() {
      return metricsMinuteDays(env);
    },
    get metricsHourDays() {
      return metricsHourDays(env);
    },
    get memoryLimit() {
      return memoryLimit(env);
    },
    get memoryRequest() {
      return memoryRequest(env);
    },
    get checkMemoryRequest() {
      return checkMemoryRequest(env);
    },
    get installMemoryRequest() {
      return installMemoryRequest(env);
    },
    get memoryReserved() {
      return memoryReserved(env);
    },
    get cgroupParent() {
      return cgroupParent(env);
    },
    get defaultFactoryStarts() {
      return defaultFactoryStarts(env);
    },
    get sessionToken() {
      return sessionToken(env);
    },
    get exposed() {
      return exposedStore(env);
    },
    get servedNames() {
      return servedNames(env);
    },
    passEnv: passEnv(env),
    get releaseCheck() {
      return releaseCheck(env);
    },
    get folderRoots() {
      return folderRoots(env);
    },
    get engineStore() {
      return engineStore(env);
    },
  }) satisfies Settings as Settings;

/**
 * The store's configuration a program asks for, given by whoever composes it, as `StoreRoot` is. It has no default: a program that asks
 * it and is given none does not compile.
 */
export class StoreConfig extends Context.Service<StoreConfig, Settings>()('orchestrator/StoreConfig') {
  /** `settings` as the layer that gives them to a program. */
  static readonly layer = (settings: Settings) => Layer.succeed(StoreConfig)(StoreConfig.of(settings));
}

/**
 * The setting `key` of the configuration the program was given, or the `Invalid` its reader refuses a value set wrong with.
 * @param key The name of the setting to read, a key of `Settings`.
 */
export const setting = <K extends keyof Settings>(key: K) =>
  Effect.flatMap(StoreConfig, (config) =>
    Effect.try({
      try: () => config[key],
      catch: (error) =>
        error instanceof Invalid
          ? error
          : new Invalid({ message: String(error), details: { causes: [{ reason: 'FieldValueInvalid', field: 'env' }] } }),
    }),
  );
