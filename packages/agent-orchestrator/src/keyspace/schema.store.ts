/**
 * The keyspace's migrations, in one place: `KEYSPACE_MIGRATIONS`, by `<id>_<name>`, each run once in id order by Effect's Migrator (a
 * table change is one appended here, after which `docs/database.md` is written again by
 * `node packages/agent-orchestrator/test/database-schema.ts`).
 *
 * `0013_tables` is the whole schema a new file starts with, the one that the first thirteen migrations of the store left once Kine's
 * table was no longer in it; a file that recorded a migration below 13 was never opened by a release that has moved every kind into
 * its own table, and is refused `older` (`KEYSPACE_FLOOR`). `0014_kine_dropped` ends Kine: it carries a run's pointers to the
 * frozen records it froze into `run_frozen`, folds the revisions each kind moved at into the revision compacted up to, and drops
 * `kine`, `kine_pointers` and `kind_moves`, refusing a file whose `kine` still holds a record a release before this one would have moved.
 * `0015_run_facts_recounted` has each run that succeeded but whose `run_facts` row says it never finished counted again: the release
 * before read a wait node, which files no task, as never done. `0016_run_teardown` puts what a run's teardown is judged by on its row, and
 * `0018_run_duties` adds the table of the duties runs hold of their factory's programs. `0019_session_attempts` adds the table of the
 * long-lived sessions' attempts, whose memory the stats read. `0020_run_clock_recounted` gives each run's clock its wait on other runs and
 * keeps a finished run's clock in its `run_facts` row, in place of `wall_ms`; the pass then judges every run again.
 * `0021_run_holds_lifted` adds the holds lifted off a run to its row, and gives each run's clock its wait on a card.
 * `0022_run_events` adds the table of what was told of each run's lifecycle events, with no row for a run already there.
 * `0023_read_indexes` gives the lists of runs, their stamps, the runs of a card and the Files a card names an index each, and drops
 * the indexes no statement reads by.
 * `0024_feed_folded` adds what the feed carries of the lines it dropped, with no row until it first drops some.
 * `0025_activity_spans` adds the table of how long each factory was at work or idle, and why, which the stats read; it starts empty.
 * `0026_task_packs` adds the packs the journals of settled tasks are moved to, and which pack holds each; it moves no row, the daemon's
 * sweep does.
 * `0027_products` adds the files folders of runs' steps and a row for each file in them, with no row until the daemon lists one.
 * `0028_product_base` keeps on a file's row whether the run's base holds the same bytes at its path, and at which commit; none is known
 * yet.
 * `0031_headers_moved` takes the headers of MCP servers out of the rows and into Secrets, and adds the rebuild the file is owed for it
 * (`headers-moved.store.ts`).
 * `0032_folder_retention` adds the days a factory keeps its finished runs' folders, and gives each run that has ended a date before which
 * none of its folders goes (`folder-retention.store.ts`).
 * `0033_strays` adds the table of the files no row names, with none in it yet
 * (`strays-table.store.ts`).
 * `0034_deletions` marks a folder of kept files whose run was deleted, and adds the table of the deletes of factories.
 * `0035_files_imported` changes no table: it says the store was asked once for records of before the database, and held none.
 * `0036_journals_imported` says it was asked for the runtime's journals too, drops the table of their imports and moves the copy the import
 * kept under `imported/` (`journals-imported.store.ts`).
 * `0037_runs_converted` says it was asked once for runs still as a release before the frozen store wrote them, and held none
 * (`unconverted-runs.store.ts`), and drops what was kept of their conversions (`runs-converted.store.ts`).
 */
import { Data, Effect } from 'effect';
import { SqlClient } from 'effect/sql';
import { deletions } from './deletions.store.ts';
import { folderRetention } from './folder-retention.store.ts';
import { strays } from './strays-table.store.ts';
import { headersMoved } from './headers-moved.store.ts';
import { journalsEnded } from './journals-imported.store.ts';
import { pastPrefix } from './keyspace.ts';
import { runsConverted } from './runs-converted.store.ts';

/** The oldest migration a file may stop at and still be opened: the baseline's id. Below it, the file is refused `older`. */
export const KEYSPACE_FLOOR = 13;

/** The tables and indexes of a new file, exactly the schema the store held once every kind lived in a table of its own. */
const BASELINE: readonly string[] = [
  `CREATE TABLE sweeps
(
	head INTEGER NOT NULL,
	at INTEGER NOT NULL
)`,
  `CREATE TABLE store_revision (head INTEGER NOT NULL, compacted INTEGER NOT NULL)`,
  `CREATE TABLE changes
(
	revision INTEGER PRIMARY KEY,
	kind TEXT NOT NULL,
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	created_revision INTEGER NOT NULL,
	deleted INTEGER NOT NULL
, was TEXT)`,
  `CREATE INDEX changes_kind_revision_index ON changes (kind, revision)`,
  `CREATE TABLE files
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	digest TEXT NOT NULL,
	size INTEGER NOT NULL,
	created_at TEXT NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE proposals
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	phase TEXT NOT NULL,
	title TEXT NOT NULL,
	proposed_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	objects_file TEXT NOT NULL,
	result_file TEXT,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name),
	FOREIGN KEY (namespace, objects_file) REFERENCES files (namespace, name),
	FOREIGN KEY (namespace, result_file) REFERENCES files (namespace, name)
)`,
  `CREATE INDEX proposals_phase_index ON proposals (namespace, phase)`,
  `CREATE TABLE proposal_objects
(
	namespace TEXT NOT NULL,
	proposal TEXT NOT NULL,
	side TEXT NOT NULL,
	ord INTEGER NOT NULL,
	kind TEXT NOT NULL,
	name TEXT NOT NULL,
	verb TEXT,
	doc TEXT NOT NULL,
	added INTEGER,
	removed INTEGER,
	PRIMARY KEY (namespace, proposal, side, ord),
	FOREIGN KEY (namespace, proposal) REFERENCES proposals (namespace, name) ON DELETE CASCADE
)`,
  `CREATE TABLE factories
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE access
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE servers
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE applied
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE frozen
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE conversions
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE definitions
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE runs
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	factory TEXT,
	run_namespace TEXT NOT NULL,
	card TEXT,
	parent TEXT,
	created_at TEXT,
	cancelled TEXT,
	pruned TEXT,
	hold TEXT,
	unheld TEXT,
	assignee TEXT,
	unassigned TEXT,
	refresh TEXT,
	released TEXT,
	labels TEXT,
	stamp_revision INTEGER NOT NULL,
	open INTEGER NOT NULL,
	status TEXT,
	fingerprint TEXT,
	state TEXT,
	outcome TEXT,
	finished_ms INTEGER,
	phase TEXT,
	unjudged INTEGER,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE INDEX runs_state_index ON runs (state, name)`,
  `CREATE INDEX runs_card_index ON runs (card)`,
  `CREATE INDEX runs_namespace_index ON runs (run_namespace, name)`,
  `CREATE INDEX runs_open ON runs (name) WHERE open = 1`,
  `CREATE TABLE run_asks
(
	run TEXT NOT NULL,
	name TEXT NOT NULL,
	spent INTEGER NOT NULL,
	of TEXT,
	step TEXT,
	n INTEGER,
	at TEXT,
	doc TEXT NOT NULL,
	PRIMARY KEY (run, spent, name)
)`,
  `CREATE TABLE run_said
(
	run TEXT NOT NULL,
	n INTEGER NOT NULL,
	text TEXT NOT NULL,
	PRIMARY KEY (run, n)
)`,
  `CREATE TABLE run_children
(
	parent TEXT NOT NULL,
	node TEXT NOT NULL,
	part TEXT NOT NULL,
	child TEXT NOT NULL,
	PRIMARY KEY (parent, node, part)
)`,
  `CREATE INDEX run_children_child_index ON run_children (child)`,
  `CREATE TABLE card_claims
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	run TEXT NOT NULL,
	released INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE run_forgetting
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE labels
(
	kind TEXT NOT NULL,
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	key TEXT NOT NULL,
	value TEXT NOT NULL,
	PRIMARY KEY (kind, namespace, name, key)
)`,
  `CREATE INDEX labels_selector_index ON labels (kind, key, value)`,
  `CREATE TABLE tries
(
	run TEXT NOT NULL,
	step TEXT NOT NULL,
	try INTEGER NOT NULL,
	task TEXT,
	filed_at TEXT NOT NULL,
	ended INTEGER NOT NULL,
	agent TEXT,
	day TEXT,
	ran_ms INTEGER,
	check_ms INTEGER,
	cost_usd REAL,
	input_tokens INTEGER,
	output_tokens INTEGER,
	cache_read_tokens INTEGER,
	cache_write_tokens INTEGER,
	uncached_tokens INTEGER,
	tool_calls INTEGER,
	verdict TEXT,
	gate_wait_ms INTEGER,
	denials INTEGER,
	doc TEXT,
	PRIMARY KEY (run, step, try)
)`,
  `CREATE INDEX tries_task_index ON tries (task)`,
  `CREATE TABLE checks
(
	run TEXT NOT NULL,
	step TEXT NOT NULL,
	try INTEGER NOT NULL,
	name TEXT NOT NULL,
	task TEXT,
	ms INTEGER,
	verdict TEXT,
	PRIMARY KEY (run, step, try, name)
)`,
  `CREATE TABLE run_facts
(
	run TEXT NOT NULL,
	factory TEXT,
	workflow TEXT NOT NULL,
	repo TEXT,
	created_at TEXT NOT NULL,
	day TEXT NOT NULL,
	unreadable INTEGER NOT NULL,
	cost_usd REAL,
	wall_ms INTEGER,
	merged INTEGER,
	doc TEXT NOT NULL,
	PRIMARY KEY (run)
)`,
  `CREATE INDEX run_facts_workflow_index ON run_facts (factory, workflow, created_at)`,
  `CREATE TABLE cards
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	filed_at TEXT NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE card_tries
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE subscriptions
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE deliveries
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE catalogs
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE card_files
(
	card_namespace TEXT NOT NULL DEFAULT '',
	card TEXT NOT NULL,
	namespace TEXT NOT NULL,
	file TEXT NOT NULL,
	PRIMARY KEY (card_namespace, card, namespace, file),
	FOREIGN KEY (card_namespace, card) REFERENCES cards (namespace, name) ON DELETE CASCADE,
	FOREIGN KEY (namespace, file) REFERENCES files (namespace, name)
)`,
  `CREATE INDEX card_files_file_index ON card_files (namespace, file)`,
  `CREATE TABLE audit_events
(
	day TEXT NOT NULL,
	received_at TEXT NOT NULL,
	audit_id TEXT NOT NULL,
	username TEXT NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (received_at, audit_id)
)`,
  `CREATE INDEX audit_events_day_index ON audit_events (day)`,
  `CREATE INDEX audit_events_username_index ON audit_events (username, day)`,
  `CREATE TABLE feed (id INTEGER PRIMARY KEY AUTOINCREMENT, line TEXT NOT NULL)`,
  `CREATE TABLE feed_imports
(
	digest TEXT PRIMARY KEY,
	lines INTEGER NOT NULL,
	skipped INTEGER NOT NULL,
	at TEXT NOT NULL
)`,
  `CREATE TABLE roles
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	origin TEXT NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE cluster_roles
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	origin TEXT NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE role_bindings
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	origin TEXT NOT NULL,
	role_kind TEXT,
	role_name TEXT,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE cluster_role_bindings
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	origin TEXT NOT NULL,
	role_kind TEXT,
	role_name TEXT,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`,
  `CREATE TABLE binding_subjects
(
	binding_kind TEXT NOT NULL,
	namespace TEXT NOT NULL,
	binding TEXT NOT NULL,
	ord INTEGER NOT NULL,
	subject_kind TEXT NOT NULL,
	subject_name TEXT NOT NULL,
	subject_namespace TEXT,
	subject_workflow TEXT,
	PRIMARY KEY (binding_kind, namespace, binding, ord)
)`,
  `CREATE INDEX binding_subjects_subject_index ON binding_subjects (subject_kind, subject_name, binding_kind)`,
  `CREATE TABLE session_tokens
(
	digest TEXT NOT NULL PRIMARY KEY,
	task TEXT NOT NULL,
	run TEXT,
	factory TEXT,
	workflow TEXT,
	step TEXT,
	attempt INTEGER NOT NULL,
	agent TEXT NOT NULL,
	holds TEXT NOT NULL,
	asks INTEGER NOT NULL
)`,
  `CREATE INDEX session_tokens_task_index ON session_tokens (task)`,
  `CREATE TABLE standing_tokens
(
	digest TEXT NOT NULL PRIMARY KEY,
	name TEXT NOT NULL UNIQUE,
	user TEXT NOT NULL,
	minted_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	expires_at TEXT
)`,
  `CREATE INDEX standing_tokens_user_index ON standing_tokens (user)`,
  `CREATE TABLE ungranted_calls
(
	digest TEXT NOT NULL,
	run TEXT,
	day TEXT NOT NULL,
	at TEXT NOT NULL,
	request_factory TEXT,
	doc TEXT NOT NULL
)`,
  `CREATE UNIQUE INDEX ungranted_calls_run_index ON ungranted_calls (run, digest) WHERE run IS NOT NULL`,
  `CREATE UNIQUE INDEX ungranted_calls_day_index ON ungranted_calls (day, digest) WHERE run IS NULL`,
  `CREATE INDEX ungranted_calls_factory_index ON ungranted_calls (request_factory)`,
  `CREATE TABLE tasks
(
	id TEXT PRIMARY KEY,
	events INTEGER NOT NULL,
	marked_attempts INTEGER,
	marked_events INTEGER
)`,
  `CREATE TABLE task_events
(
	cursor INTEGER PRIMARY KEY AUTOINCREMENT,
	task TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
	seq INTEGER NOT NULL,
	doc TEXT NOT NULL,
	UNIQUE (task, seq)
)`,
  `CREATE TABLE task_imports
(
	at TEXT NOT NULL,
	tasks INTEGER NOT NULL,
	events INTEGER NOT NULL,
	skipped INTEGER NOT NULL
)`,
];

/**
 * Kine's records of a kind a release before this one moves into its table at open: a live one left in `kine` is a store that release
 * never opened.
 */
const MOVED_PREFIXES = [
  '/registry/runs/',
  '/registry/runstatus/',
  '/registry/openruns/',
  '/registry/claims/',
  '/registry/forgetting/',
  '/registry/runstats/',
  '/registry/proposals/',
] as const;

/** Kine's records that are a run's own, each under the run's id: its asks and its markers. */
const RUN_PREFIXES = ['/registry/asks/', '/registry/runmarks/'] as const;

/**
 * A file whose `kine` still holds a live record that a release before this one would have moved: the open is refused, the file
 * untouched.
 */
export class KineNotMoved extends Data.TaggedError('KineNotMoved')<{ readonly message: string; readonly records: number }> {}

/** The live records of `kine`: its latest row of each key, where that row deletes nothing. */
const LIVE_KINE = `SELECT kv.name AS name FROM kine AS kv
  JOIN (SELECT MAX(mkv.id) AS id FROM kine AS mkv GROUP BY mkv.name) AS maxkv ON maxkv.id = kv.id
  WHERE kv.deleted = 0`;

/** The baseline: every table and index of a new file, and the store's revision counter at 0. */
const tables = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  for (const statement of BASELINE) yield* sql.unsafe(statement);
  yield* sql`INSERT INTO store_revision (head, compacted) VALUES (0, 0)`;
});

/**
 * Kine's end. Where the file has `kine` it refuses a live record a release before this one moves (`KineNotMoved`), carries each run's
 * pointers to its frozen records into `run_frozen`, raises the revision compacted up to over the revisions the kinds moved at, and drops
 * the three tables; a new file has none of them, and only `run_frozen` is made.
 */
const kineDropped = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE run_frozen
(
	run_namespace TEXT NOT NULL DEFAULT '',
	run TEXT NOT NULL,
	frozen_namespace TEXT NOT NULL DEFAULT '',
	frozen TEXT NOT NULL,
	PRIMARY KEY (run_namespace, run, frozen_namespace, frozen),
	FOREIGN KEY (run_namespace, run) REFERENCES runs (namespace, name) ON DELETE CASCADE,
	FOREIGN KEY (frozen_namespace, frozen) REFERENCES frozen (namespace, name)
)`;
  yield* sql`CREATE INDEX run_frozen_frozen_index ON run_frozen (frozen_namespace, frozen)`;
  const there = yield* sql<{ n: number }>`SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'kine'`;
  if ((there[0]?.n ?? 0) === 0) return;
  const ranges = MOVED_PREFIXES.map(() => '(l.name >= ? AND l.name < ?)').join(' OR ');
  const rangeParams = MOVED_PREFIXES.flatMap((prefix) => [prefix, pastPrefix(prefix)]);
  const owned = RUN_PREFIXES.map(
    (prefix) =>
      `(l.name >= ? AND l.name < ? AND EXISTS (SELECT 1 FROM runs AS r WHERE r.namespace = '' AND r.name = substr(l.name, ${prefix.length + 1}, instr(substr(l.name, ${prefix.length + 1}) || '/', '/') - 1)))`,
  ).join(' OR ');
  const ownedParams = RUN_PREFIXES.flatMap((prefix) => [prefix, pastPrefix(prefix)]);
  const unmoved = yield* sql.unsafe<{ n: number }>(
    `SELECT COUNT(*) AS n FROM (${LIVE_KINE}) AS l WHERE ${ranges} OR l.name = '/registry/openrunsbuilt' OR ${owned}`,
    [...rangeParams, ...ownedParams],
  );
  const records = unmoved[0]?.n ?? 0;
  if (records > 0)
    return yield* new KineNotMoved({
      records,
      message: `its Kine table still holds ${records} record(s) that the release before this one moves into the tables when it opens the store: open the store once with that release (\`nemia upgrade v1.72.0\`, then start the daemon), and upgrade again`,
    });
  yield* sql`INSERT OR IGNORE INTO run_frozen (run_namespace, run, frozen_namespace, frozen)
    SELECT '', substr(kp.name, 16), '', substr(kp.target, 18) FROM kine_pointers AS kp
    WHERE kp.name >= '/registry/runs/' AND kp.name < '/registry/runs0' AND kp.target >= '/registry/frozen/' AND kp.target < '/registry/frozen0'
      AND EXISTS (SELECT 1 FROM runs AS r WHERE r.namespace = '' AND r.name = substr(kp.name, 16))
      AND EXISTS (SELECT 1 FROM frozen AS f WHERE f.namespace = '' AND f.name = substr(kp.target, 18))`;
  yield* sql`UPDATE store_revision SET compacted = MAX(compacted, COALESCE((SELECT MAX(revision) FROM kind_moves), 0))`;
  yield* sql`DELETE FROM changes WHERE revision <= (SELECT compacted FROM store_revision)`;
  const left = yield* sql.unsafe<{ n: number }>(`SELECT COUNT(*) AS n FROM (${LIVE_KINE})`);
  yield* sql`DROP TABLE kine_pointers`;
  yield* sql`DROP TABLE kind_moves`;
  yield* sql`DROP TABLE kine`;
  yield* Effect.logInfo(
    `Kine's table was dropped from the store's file; ${left[0]?.n ?? 0} record(s) of it that no table holds went with it. The file is rebuilt at the next compaction sweep.`,
  );
});

/** A run's `run_facts` row that says the run never finished, though a journal of it read: the release before wrote it with no fact. */
const UNFINISHED_FACTS = "SELECT run FROM run_facts WHERE unreadable = 0 AND json_extract(doc, '$.run') IS NULL";

/** A run whose observed status says it finished and succeeded. */
const SUCCEEDED_RUNS = "SELECT name FROM runs WHERE namespace = '' AND state = 'finished' AND outcome = 'succeeded'";

/**
 * Each run that succeeded but whose `run_facts` row says it never finished counted again: the release before read a wait node, which
 * files no task, as never done, so no run that lands by one was counted. Its row is removed and the run opened again, so the daemon
 * loads it, its pass writes the row from its journals as for any run that is over (`rowsDue`), and the run leaves the working set
 * again. The stats count it once the row is there.
 */
const runFactsRecounted = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql.unsafe(`UPDATE runs SET open = 1 WHERE namespace = '' AND name IN (${UNFINISHED_FACTS}) AND name IN (${SUCCEEDED_RUNS})`);
  yield* sql.unsafe(`DELETE FROM run_facts WHERE run IN (${UNFINISHED_FACTS}) AND run IN (${SUCCEEDED_RUNS})`);
});

/** The ISO 8601 time the SQL `text` answers, in whole epoch milliseconds, null where it is none. */
const msOf = (text: string) => `CAST(ROUND(unixepoch(${text}, 'subsec') * 1000) AS INTEGER)`;

/**
 * What a run's teardown is judged by, on its row: its last activity (`active_ms`), the next moment the sweep looks at it
 * (`teardown_due`, none once its teardown is done) and what the last look found (`teardown`). A run of before was last active at the
 * latest of when its work stopped, its cancellation and any time its record holds, and each is due for a look.
 */
const runTeardown = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`ALTER TABLE runs ADD COLUMN active_ms INTEGER`;
  yield* sql`ALTER TABLE runs ADD COLUMN teardown_due INTEGER`;
  yield* sql`ALTER TABLE runs ADD COLUMN teardown TEXT`;
  yield* sql.unsafe(
    `UPDATE runs SET teardown_due = 0, active_ms = MAX(
      CASE WHEN state = 'finished' THEN COALESCE(finished_ms, 0) ELSE 0 END,
      COALESCE(${msOf('created_at')}, 0),
      COALESCE(${msOf("CASE WHEN json_valid(status) THEN json_extract(status, '$.status.cancelledAt') END")}, 0),
      COALESCE((SELECT MAX(${msOf('t.value')}) FROM json_tree(CASE WHEN json_valid(doc) THEN doc ELSE '{}' END) AS t
        WHERE t.type = 'text' AND t.value GLOB '20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:*Z' AND length(t.value) <= 30), 0))`,
  );
  yield* sql`CREATE INDEX runs_teardown_index ON runs (teardown_due) WHERE teardown_due IS NOT NULL`;
});

/**
 * The factory ledger (`src/audit/ledger.store.ts`): the factories it holds, what each of their definition files held when Nemia last
 * wrote or looked at them, and the writes Nemia has open on them. Used in `db/audit.db` alone.
 */
const factoryLedgers = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE factory_ledgers (factory TEXT NOT NULL PRIMARY KEY)`;
  yield* sql`CREATE TABLE factory_ledger_files
(
	factory TEXT NOT NULL,
	path TEXT NOT NULL,
	digest TEXT NOT NULL,
	text TEXT,
	PRIMARY KEY (factory, path)
)`;
  yield* sql`CREATE TABLE factory_ledger_writes (id TEXT NOT NULL PRIMARY KEY, factory TEXT NOT NULL, opened_at INTEGER NOT NULL)`;
});

/**
 * The duties each run holds of its factory's programs, one row for each: what it froze at its start, who holds it, where it is, how often
 * and when it was asked, and the last answer as JSON. A run of before holds none.
 */
const runDuties = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE run_duties
(
	run TEXT NOT NULL,
	name TEXT NOT NULL,
	phase TEXT NOT NULL,
	required INTEGER NOT NULL,
	program TEXT NOT NULL,
	held INTEGER NOT NULL,
	mark TEXT NOT NULL,
	tries INTEGER NOT NULL,
	asked_ms INTEGER,
	answer TEXT,
	PRIMARY KEY (run, name)
)`;
  yield* sql`CREATE INDEX run_duties_owed_index ON run_duties (name, run) WHERE mark IN ('asked', 'failed')`;
});

/**
 * The attempts of the long-lived sessions that ran under a memory limit, one row for each, written by the pass
 * (`src/stats/session-attempts.verb.ts`): who the session is, whether the attempt ended and on which day, what it asked and what it used.
 * A store of before gains the attempts of the tasks still running on its first pass.
 */
const sessionAttempts = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE session_attempts
(
	task TEXT NOT NULL,
	filed_at TEXT NOT NULL,
	attempt INTEGER NOT NULL,
	kind TEXT NOT NULL,
	name TEXT NOT NULL,
	factory TEXT,
	ended INTEGER NOT NULL,
	day TEXT,
	asked_bytes INTEGER,
	peak_bytes INTEGER,
	in_use_peak_bytes INTEGER,
	PRIMARY KEY (task, filed_at, attempt)
)`;
  yield* sql`CREATE INDEX session_attempts_day_index ON session_attempts (day)`;
  yield* sql`CREATE INDEX session_attempts_open_index ON session_attempts (task) WHERE ended = 0`;
});

/** Where a run's observed status holds its clock, and whether it holds one: a status that is no JSON holds none. */
const STATUS_CLOCK = "CASE WHEN json_valid(status) THEN json_extract(status, '$.status.clock') END";
const HOLDS_CLOCK = "CASE WHEN json_valid(status) THEN json_type(status, '$.status.clock') = 'object' ELSE 0 END";

/**
 * A run's clock counted again: a wait on the runs it was started after, and a wait node's on its conditions, had no part of their own.
 * Each clock a status holds gains `runsMs`, none measured yet, and each finished run's is copied into its `run_facts` row, which held
 * its wall time alone (`wall_ms`). Every run is then judged again by the pass, off its journals: a finished one is opened, so the daemon
 * loads it and it leaves the working set once its rows hold what the pass reads (`rowsDue`), and an open one loses the fingerprint its
 * status is compared by. No row is removed, so a run a journal of which no longer reads keeps its facts.
 */
const runClockRecounted = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql.unsafe(`UPDATE runs SET status = json_set(status, '$.status.clock.runsMs', 0)
    WHERE ${HOLDS_CLOCK} AND json_extract(status, '$.status.clock.runsMs') IS NULL`);
  yield* sql.unsafe(`UPDATE run_facts SET doc = json_set(doc, '$.clock',
    json(COALESCE((SELECT ${STATUS_CLOCK} FROM runs WHERE namespace = '' AND name = run_facts.run), 'null')))`);
  yield* sql`ALTER TABLE run_facts DROP COLUMN wall_ms`;
  yield* sql`UPDATE runs SET fingerprint = NULL WHERE namespace = '' AND open = 1`;
  yield* sql`UPDATE runs SET open = 1 WHERE namespace = '' AND state = 'finished'`;
});

/** Where a run's row in `run_facts` holds its clock, and whether it holds one. */
const FACTS_CLOCK = "CASE WHEN json_valid(doc) THEN json_type(doc, '$.clock') = 'object' ELSE 0 END";

/**
 * From when to when each hold stood on a run, in a column of its row (`lifted`), and a run's wait on a card, a part of its clock. A hold
 * lifted before says nowhere when it did, so none is made up, and each clock held gains `cardsMs`, none measured yet. A run that a hold
 * still stands on is judged again by the pass, one at work by its fingerprint and one that is over by being opened.
 */
const runHoldsLifted = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`ALTER TABLE runs ADD COLUMN lifted TEXT`;
  yield* sql.unsafe(`UPDATE runs SET status = json_set(status, '$.status.clock.cardsMs', 0) WHERE ${HOLDS_CLOCK}`);
  yield* sql.unsafe(`UPDATE run_facts SET doc = json_set(doc, '$.clock.cardsMs', 0) WHERE ${FACTS_CLOCK}`);
  yield* sql`UPDATE runs SET fingerprint = NULL WHERE namespace = '' AND open = 1 AND hold IS NOT NULL`;
  yield* sql`UPDATE runs SET open = 1 WHERE namespace = '' AND state = 'finished' AND hold IS NOT NULL`;
});

/**
 * What was told of each run's lifecycle events, one row for each run (`src/runs/events.store.ts`): the events told of it, and the
 * occurrences they were told for. No row is written for a run already there: having none is what says it was made before events were told,
 * so nothing that already happened to it is told as news.
 */
const runEvents = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE run_events
(
	run TEXT PRIMARY KEY NOT NULL,
	doc TEXT NOT NULL
)`;
});

/**
 * The indexes the store's lists are read by, each held to its statement by `test/read-plans.test.ts`: the stamps of every run off the
 * index alone, never the row past its `doc`; the finished runs newest first, of every factory and of one, which also count the runs by
 * state; the runs of a card by name; and a File by its name in any namespace. The four dropped are read by no statement.
 */
const readIndexes = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`DROP INDEX runs_card_index`;
  yield* sql`DROP INDEX tries_task_index`;
  yield* sql`DROP INDEX run_duties_owed_index`;
  yield* sql`DROP INDEX proposals_phase_index`;
  yield* sql`CREATE INDEX runs_stamps_index ON runs (namespace, name, stamp_revision)`;
  yield* sql`CREATE INDEX runs_finished_index ON runs (state, finished_ms DESC, name) WHERE status IS NOT NULL`;
  yield* sql`CREATE INDEX runs_namespace_finished_index ON runs (run_namespace, state, finished_ms DESC, name) WHERE status IS NOT NULL`;
  yield* sql`CREATE INDEX runs_card_index ON runs (card, name) WHERE card IS NOT NULL`;
  yield* sql`CREATE INDEX files_name_index ON files (name)`;
});

/**
 * What the workflow feed carries of the lines it dropped, one row at most (`src/feed/feed.store.ts`): the id of the last line dropped, and
 * the fold of every line up to it. No row is there until the first drop, so a feed already there keeps every line it has.
 */
const feedFolded = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE feed_folded
(
	floor INTEGER NOT NULL,
	doc TEXT NOT NULL
)`;
});

/**
 * How long each factory was in each state, one row for each stretch of one state, written by the pass (`src/stats/idle.verb.ts`): at
 * work, or idle for one reason. All the factories together are the one named `''`. A stretch still going on has no end, and says when it
 * was last seen; a factory has at most one. Nothing says what a factory did before, so a store of before starts with none.
 */
const activitySpans = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE activity_spans
(
	factory TEXT NOT NULL,
	from_ms INTEGER NOT NULL,
	to_ms INTEGER,
	seen_ms INTEGER NOT NULL,
	state TEXT NOT NULL,
	idle_since_ms INTEGER,
	PRIMARY KEY (factory, from_ms)
)`;
  yield* sql`CREATE UNIQUE INDEX activity_spans_open_index ON activity_spans (factory) WHERE to_ms IS NULL`;
  yield* sql`CREATE INDEX activity_spans_ended_index ON activity_spans (to_ms)`;
});

/**
 * The packed journals of settled tasks (`src/task-events/packs.store.ts`): `task_packs`, one row a pack, its entries compressed together
 * and the feed's cursor of the last of them; and `packed_tasks`, one row for each task packed, with how many entries it had, the cursor of
 * its first, their bytes, and what the runtime said its journal says. Both start empty: every entry stays in its row until the sweep.
 */
const taskPacks = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE task_packs
(
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	last_cursor INTEGER NOT NULL,
	doc BLOB NOT NULL
)`;
  yield* sql`CREATE INDEX task_packs_cursor_index ON task_packs (last_cursor)`;
  yield* sql`CREATE TABLE packed_tasks
(
	task TEXT PRIMARY KEY NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
	pack INTEGER NOT NULL REFERENCES task_packs (id),
	events INTEGER NOT NULL,
	first_cursor INTEGER NOT NULL,
	bytes INTEGER NOT NULL,
	summary TEXT NOT NULL
)`;
  yield* sql`CREATE INDEX packed_tasks_pack_index ON packed_tasks (pack)`;
});

/**
 * The files folders of runs' steps (`product_folders`), each with who owns it, what its last listing was taken at and the try Nemia
 * began to remove its files at (`removing`), and how many writes it had (`version`), which tells a listing that another came between;
 * and a row for each file in one (`products`), written by
 * `src/store-files/products.store.ts`. An owner is held by what a name used again does not move: the revision its row was made at. A
 * run's row gains the revision the sweep last looked at it (`products_seen`), so each run of before is due for a look.
 * No key points at `runs`: the rows can outlive their run.
 */
const productRows = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE product_folders
(
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	run TEXT NOT NULL,
	run_created INTEGER NOT NULL,
	step TEXT NOT NULL,
	factory TEXT NOT NULL,
	factory_created INTEGER,
	try INTEGER NOT NULL,
	task TEXT,
	ended INTEGER NOT NULL,
	checked INTEGER NOT NULL,
	removed INTEGER NOT NULL,
	removing INTEGER,
	listed_at TEXT,
	version INTEGER NOT NULL DEFAULT 0,
	UNIQUE (run, run_created, step)
)`;
  yield* sql`CREATE TABLE products
(
	folder INTEGER NOT NULL REFERENCES product_folders (id) ON DELETE CASCADE,
	path TEXT NOT NULL,
	size INTEGER,
	written_ms INTEGER,
	state TEXT NOT NULL,
	PRIMARY KEY (folder, path)
) WITHOUT ROWID`;
  yield* sql`ALTER TABLE runs ADD COLUMN products_seen INTEGER NOT NULL DEFAULT 0`;
  yield* sql`CREATE INDEX runs_products_due_index ON runs (open DESC, name) WHERE revision > products_seen`;
});

/**
 * Whether a picture is the one the run's base holds at its path (`at_base`: `same` or `differs`), and the commit it was compared at
 * (`base_ref`), which a merge moves: both null until its bytes were compared, and again once the file is written.
 */
const productBase = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`ALTER TABLE products ADD COLUMN base_ref TEXT`;
  yield* sql`ALTER TABLE products ADD COLUMN at_base TEXT`;
});

/**
 * The products read as one list, and one of them removed: a product a person asked to remove is marked (`removing`) until its bytes are
 * gone and its row says so, so a removal cut short is finished by the sweep, which finds it by its own index; and the folders of a factory
 * and of a step are found by an index each, in the order of their ids. A run's are found by the key they had.
 */
const productList = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`ALTER TABLE products ADD COLUMN removing INTEGER NOT NULL DEFAULT 0`;
  yield* sql`CREATE INDEX products_removing_index ON products (folder) WHERE removing = 1`;
  yield* sql`CREATE INDEX product_folders_factory_index ON product_folders (factory)`;
  yield* sql`CREATE INDEX product_folders_step_index ON product_folders (step)`;
});

/**
 * The folders runs leave behind (`run_folders`), a row for each, by its kind and its name among its run's of that kind, never a path:
 * whether it is there, its size when last measured, and, for a work folder, the try it was last counted at and what was left in it
 * (`left_*`). Written by `src/store-files/folders.store.ts`. An owner is held as `product_folders` holds it, and no key points at `runs`.
 * Every run is due a look again, so a run of before has its rows made by the pass that makes a new one's.
 */
const runFolders = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE run_folders
(
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	run TEXT NOT NULL,
	run_created INTEGER NOT NULL,
	factory TEXT NOT NULL,
	factory_created INTEGER,
	kind TEXT NOT NULL,
	name TEXT NOT NULL,
	task TEXT,
	state TEXT NOT NULL,
	size INTEGER,
	files INTEGER,
	measured_at TEXT,
	gone_at TEXT,
	left_step TEXT,
	left_try INTEGER,
	left_task TEXT,
	left_files INTEGER,
	left_bytes INTEGER,
	UNIQUE (run, run_created, kind, name)
)`;
  yield* sql`CREATE INDEX run_folders_factory_index ON run_folders (factory)`;
  yield* sql`UPDATE runs SET products_seen = 0`;
});

/**
 * The migration that says the store was asked for its old files, all but the runtime's journals, and held none: a database below it is
 * asked for all, by the loader (`formerRefused`, `keyspace.store.ts`). It changes nothing in the tables.
 */
export const FILES_IMPORTED = 35;

/** The migration that says the store was asked for the runtime's journals too: a database below it is asked, and none at or past it. */
export const JOURNALS_IMPORTED = 36;

/** The migration that says the store was asked for unconverted runs: a database below it is asked, and none at or past it. */
export const RUNS_CONVERTED = 37;

/** The keyspace's migrations, by `<id>_<name>`, each run once in id order by Effect's Migrator: a table change is one appended here. */
export const KEYSPACE_MIGRATIONS = {
  '0013_tables': tables,
  '0014_kine_dropped': kineDropped,
  '0015_run_facts_recounted': runFactsRecounted,
  '0016_run_teardown': runTeardown,
  '0017_factory_ledgers': factoryLedgers,
  '0018_run_duties': runDuties,
  '0019_session_attempts': sessionAttempts,
  '0020_run_clock_recounted': runClockRecounted,
  '0021_run_holds_lifted': runHoldsLifted,
  '0022_run_events': runEvents,
  '0023_read_indexes': readIndexes,
  '0024_feed_folded': feedFolded,
  '0025_activity_spans': activitySpans,
  '0026_task_packs': taskPacks,
  '0027_products': productRows,
  '0028_product_base': productBase,
  '0029_product_list': productList,
  '0030_run_folders': runFolders,
  '0031_headers_moved': headersMoved,
  '0032_folder_retention': folderRetention,
  '0033_strays': strays,
  '0034_deletions': deletions,
  '0035_files_imported': Effect.void,
  '0036_journals_imported': journalsEnded,
  '0037_runs_converted': runsConverted,
} satisfies Record<string, Effect.Effect<void, unknown, SqlClient.SqlClient>>;

/** The highest migration the code knows: the id of the last of `KEYSPACE_MIGRATIONS`. */
export const KEYSPACE_SCHEMA = Math.max(...Object.keys(KEYSPACE_MIGRATIONS).map((key) => Number.parseInt(key, 10)));
