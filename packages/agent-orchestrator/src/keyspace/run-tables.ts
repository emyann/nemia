/**
 * The tables of a run's row and what hangs from it, made by the keyspace's migration `0008_runs` (`keyspace.store.ts`): the run's row, its
 * asks, its words and the claims its nodes hold on the runs they started, the card claims, the forgetting markers, and the labels of the
 * rows of the tables that select by label. The migration runs once, in the order of the keyspace's migrations.
 */
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';

/** The tables of a run's row, its asks, its words and its children. */
const RUN_TABLES = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE runs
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
	facts_revision INTEGER NOT NULL,
	open INTEGER NOT NULL,
	status TEXT,
	fingerprint TEXT,
	state TEXT,
	outcome TEXT,
	finished_ms INTEGER,
	phase TEXT,
	unjudged INTEGER,
	PRIMARY KEY (namespace, name)
)`;
  yield* sql`CREATE INDEX runs_state_index ON runs (state, name)`;
  yield* sql`CREATE INDEX runs_card_index ON runs (card)`;
  yield* sql`CREATE INDEX runs_namespace_index ON runs (run_namespace, name)`;
  yield* sql`CREATE INDEX runs_open ON runs (name) WHERE open = 1`;
  yield* sql`CREATE TABLE run_asks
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
)`;
  yield* sql`CREATE TABLE run_said
(
	run TEXT NOT NULL,
	n INTEGER NOT NULL,
	text TEXT NOT NULL,
	PRIMARY KEY (run, n)
)`;
  yield* sql`CREATE TABLE run_children
(
	parent TEXT NOT NULL,
	node TEXT NOT NULL,
	part TEXT NOT NULL,
	child TEXT NOT NULL,
	PRIMARY KEY (parent, node, part)
)`;
  yield* sql`CREATE INDEX run_children_child_index ON run_children (child)`;
});

/** The migration `0008_runs`: the tables, and each kind recorded as moved at the store's head. */
export const RUNS_MIGRATION = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* RUN_TABLES;
  yield* sql`CREATE TABLE card_claims
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	run TEXT NOT NULL,
	released INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`;
  yield* sql`CREATE TABLE run_forgetting
(
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`;
  yield* sql`CREATE TABLE labels
(
	kind TEXT NOT NULL,
	namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	key TEXT NOT NULL,
	value TEXT NOT NULL,
	PRIMARY KEY (kind, namespace, name, key)
)`;
  yield* sql`CREATE INDEX labels_selector_index ON labels (kind, key, value)`;
  yield* sql`INSERT INTO kind_moves (kind, revision) VALUES ('runs', (SELECT head FROM store_revision))`;
  yield* sql`INSERT INTO kind_moves (kind, revision) VALUES ('card_claims', (SELECT head FROM store_revision))`;
  yield* sql`INSERT INTO kind_moves (kind, revision) VALUES ('run_forgetting', (SELECT head FROM store_revision))`;
});
