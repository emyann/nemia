/**
 * The migration `0011_access`: the tables of access control and of tokens, each filled from Kine's rows and its old prefix deleted.
 * Roles, ClusterRoles, RoleBindings and ClusterRoleBindings are rows of `roles`, `cluster_roles`, `role_bindings` and
 * `cluster_role_bindings`, written by the one shared write (`tableWrite`) because a watch replays them; each keeps the revision it had. A
 * binding's subjects are rows of `binding_subjects`, indexed by subject. Session tokens, standing tokens and the calls no role granted are
 * plain rows (`session_tokens`, `standing_tokens`, `ungranted_calls`): no revision and no change log, since nothing watches them. A record
 * that does not read as its kind is left behind, which the doors read as none. Written once, in the Migrator's own transaction.
 */
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';

/** The columns every table of a watched kind shares, and its primary key. */
const SHARED = `namespace TEXT NOT NULL,
	name TEXT NOT NULL,
	revision INTEGER NOT NULL,
	created_revision INTEGER NOT NULL,`;

/** The SQL of a session token's read: one row by its primary key, its digest. */
export const SESSION_TOKEN_SQL =
  'SELECT task, run, factory, workflow, step, attempt, agent, holds, asks FROM session_tokens WHERE digest = ?';

/** The SQL of a standing token's read: one row by its primary key, its digest. */
export const STANDING_TOKEN_SQL = 'SELECT name, user, minted_by, created_at, expires_at FROM standing_tokens WHERE digest = ?';

/**
 * The SQL of the session tokens a sweep's page holds: those of the tasks after the one it ended at, by task, over the task's index. A
 * token is derived from its task, so a task has one.
 */
export const SESSION_PAGE_SQL =
  'SELECT task, run, factory, workflow, step, attempt, agent, holds, asks FROM session_tokens WHERE task > ? ORDER BY task LIMIT ?';

/**
 * The SQL of the bindings of one kind that name a subject, over the subject index: the subject's kind and name are its parameters.
 * @param table The table of the bindings, `role_bindings` or `cluster_role_bindings`.
 * @param kind The kind the subject rows hold them under.
 * @param named Whether it asks one subject's name (a third parameter), or every subject of the kind.
 */
export const BINDINGS_NAMING_SQL = (
  table: 'role_bindings' | 'cluster_role_bindings',
  kind: 'RoleBinding' | 'ClusterRoleBinding',
  named: boolean,
) =>
  `SELECT DISTINCT b.namespace, b.name, b.doc FROM binding_subjects AS s JOIN ${table} AS b ON b.namespace = s.namespace AND b.name = s.binding
    WHERE s.subject_kind = ? ${named ? 'AND s.subject_name = ? ' : ''}AND s.binding_kind = '${kind}' ORDER BY b.namespace, b.name`;

/** The tables of the four kinds of access control, and the rows of their bindings' subjects. */
const RBAC_TABLES = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql.unsafe(`CREATE TABLE roles
(
	${SHARED}
	origin TEXT NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`);
  yield* sql.unsafe(`CREATE TABLE cluster_roles
(
	${SHARED}
	origin TEXT NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`);
  yield* sql.unsafe(`CREATE TABLE role_bindings
(
	${SHARED}
	origin TEXT NOT NULL,
	role_kind TEXT,
	role_name TEXT,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`);
  yield* sql.unsafe(`CREATE TABLE cluster_role_bindings
(
	${SHARED}
	origin TEXT NOT NULL,
	role_kind TEXT,
	role_name TEXT,
	doc TEXT NOT NULL,
	PRIMARY KEY (namespace, name)
)`);
  yield* sql`CREATE TABLE binding_subjects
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
)`;
  yield* sql`CREATE INDEX binding_subjects_subject_index ON binding_subjects (subject_kind, subject_name, binding_kind)`;
});

/** The tables of the tokens and of the calls no role granted. */
const TOKEN_TABLES = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE session_tokens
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
)`;
  yield* sql`CREATE INDEX session_tokens_task_index ON session_tokens (task)`;
  yield* sql`CREATE TABLE standing_tokens
(
	digest TEXT NOT NULL PRIMARY KEY,
	name TEXT NOT NULL UNIQUE,
	user TEXT NOT NULL,
	minted_by TEXT NOT NULL,
	created_at TEXT NOT NULL,
	expires_at TEXT
)`;
  yield* sql`CREATE INDEX standing_tokens_user_index ON standing_tokens (user)`;
  yield* sql`CREATE TABLE ungranted_calls
(
	digest TEXT NOT NULL,
	run TEXT,
	day TEXT NOT NULL,
	at TEXT NOT NULL,
	request_factory TEXT,
	doc TEXT NOT NULL
)`;
  yield* sql`CREATE UNIQUE INDEX ungranted_calls_run_index ON ungranted_calls (run, digest) WHERE run IS NOT NULL`;
  yield* sql`CREATE UNIQUE INDEX ungranted_calls_day_index ON ungranted_calls (day, digest) WHERE run IS NULL`;
  yield* sql`CREATE INDEX ungranted_calls_factory_index ON ungranted_calls (request_factory)`;
});

/** The latest live rows of the records under `prefix` that are JSON, as `kv`: its `name`, `id`, `create_revision` and `v` (the text). */
const LIVE = (prefix: string) =>
  `(SELECT k.name AS name, k.id AS id, k.create_revision AS create_revision, CAST(k.value AS TEXT) AS v FROM kine AS k
    JOIN (SELECT MAX(m.id) AS id FROM kine AS m WHERE m.name >= '${prefix}' AND m.name < '${prefix.slice(0, -1)}0' GROUP BY m.name) AS latest ON latest.id = k.id
    WHERE k.deleted = 0 AND json_valid(CAST(k.value AS TEXT))) AS kv`;

/** The four kinds of access control: their table, the prefix they were under, whether a namespace holds them, and their bindings' kind. */
const RBAC = [
  ['roles', '/registry/roles/', true, null],
  ['cluster_roles', '/registry/clusterroles/', false, null],
  ['role_bindings', '/registry/rolebindings/', true, 'RoleBinding'],
  ['cluster_role_bindings', '/registry/clusterrolebindings/', false, 'ClusterRoleBinding'],
] as const;

/** Copies each live record of the four kinds, with its revision, and each binding's subjects. */
const rbacMoved = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  for (const [table, prefix, namespaced, binding] of RBAC) {
    const at = prefix.length + 1;
    const rest = `substr(kv.name, ${at})`;
    const place = namespaced ? `substr(${rest}, 1, instr(${rest}, '/') - 1), substr(${rest}, instr(${rest}, '/') + 1)` : `'', ${rest}`;
    const columns = binding === null ? '' : ', role_kind, role_name';
    const values = binding === null ? '' : ", json_extract(kv.v, '$.spec.roleRef.kind'), json_extract(kv.v, '$.spec.roleRef.name')";
    yield* sql.unsafe(
      `INSERT INTO ${table} (namespace, name, revision, created_revision, origin${columns}, doc)
      SELECT ${place}, kv.id, kv.create_revision, COALESCE(json_extract(kv.v, '$.origin'), 'user')${values}, kv.v
      FROM ${LIVE(prefix)}${namespaced ? ` WHERE instr(${rest}, '/') > 0` : ''}`,
    );
    if (binding !== null)
      yield* sql.unsafe(
        `INSERT INTO binding_subjects (binding_kind, namespace, binding, ord, subject_kind, subject_name, subject_namespace, subject_workflow)
      SELECT '${binding}', b.namespace, b.name, j.key, json_extract(j.value, '$.kind'), json_extract(j.value, '$.name'),
        json_extract(j.value, '$.namespace'), json_extract(j.value, '$.workflow')
      FROM ${table} AS b, json_each(b.doc, '$.spec.subjects') AS j
      WHERE json_extract(j.value, '$.kind') IS NOT NULL AND json_extract(j.value, '$.name') IS NOT NULL`,
      );
  }
});

/**
 * Copies the tokens and the calls no role granted that read as their records. A standing token of before users (no `user`) that held no
 * agent's roles is the owner's: it signs in `owner`, as the move of before did; an agent's is left behind.
 */
const tokensMoved = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql.unsafe(
    `INSERT OR IGNORE INTO session_tokens (digest, task, run, factory, workflow, step, attempt, agent, holds, asks)
    SELECT substr(kv.name, 18), json_extract(kv.v, '$.task'), json_extract(kv.v, '$.run'), json_extract(kv.v, '$.factory'),
      json_extract(kv.v, '$.workflow'), json_extract(kv.v, '$.step'), json_extract(kv.v, '$.attempt'), json_extract(kv.v, '$.agent'),
      COALESCE(json_extract(kv.v, '$.holds'), 'agent'), COALESCE(json_extract(kv.v, '$.asks'), 0)
    FROM ${LIVE('/registry/tokens/')}
    WHERE json_type(kv.v, '$.task') = 'text' AND json_type(kv.v, '$.agent') = 'text' AND json_type(kv.v, '$.attempt') IN ('integer', 'real')
      AND COALESCE(json_extract(kv.v, '$.holds'), 'agent') IN ('agent', 'step', 'program')`,
  );
  yield* sql.unsafe(
    `INSERT OR IGNORE INTO standing_tokens (digest, name, user, minted_by, created_at, expires_at)
    SELECT substr(kv.name, 24), json_extract(kv.v, '$.name'), COALESCE(json_extract(kv.v, '$.user'), 'owner'),
      COALESCE(json_extract(kv.v, '$.mintedBy'), 'owner'), json_extract(kv.v, '$.createdAt'), json_extract(kv.v, '$.expiresAt')
    FROM ${LIVE('/registry/persontokens/')}
    WHERE json_type(kv.v, '$.name') = 'text' AND json_type(kv.v, '$.createdAt') = 'text'
      AND (json_type(kv.v, '$.user') = 'text' OR (json_type(kv.v, '$.user') IS NULL AND json_extract(kv.v, '$.holder.kind') IS NOT 'agent'))
    ORDER BY json_extract(kv.v, '$.createdAt')`,
  );
  yield* sql.unsafe(
    `INSERT OR IGNORE INTO ungranted_calls (digest, run, day, at, request_factory, doc)
    SELECT substr(kv.name, -32), json_extract(kv.v, '$.run'),
      CASE WHEN kv.name < '/registry/ungranted/runs/' THEN substr(kv.name, 26, 10) ELSE substr(json_extract(kv.v, '$.at'), 1, 10) END,
      json_extract(kv.v, '$.at'), json_extract(kv.v, '$.request.factory'), kv.v
    FROM ${LIVE('/registry/ungranted/')}
    WHERE json_type(kv.v, '$.at') = 'text' AND json_type(kv.v, '$.request') = 'object'
      AND (kv.name LIKE '/registry/ungranted/days/%' OR kv.name LIKE '/registry/ungranted/runs/%')`,
  );
});

/**
 * The migration `0011_access`: the eight tables, filled from Kine's rows, the seven old prefixes and `/registry/levels/` (written by
 * code long gone, read by none) deleted with the pointers under them, and the four watched kinds recorded as moved at the store's head.
 */
export const ACCESS_MIGRATION = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* RBAC_TABLES;
  yield* TOKEN_TABLES;
  yield* rbacMoved;
  yield* tokensMoved;
  for (const prefix of ['roles', 'clusterroles', 'rolebindings', 'clusterrolebindings', 'tokens', 'persontokens', 'ungranted', 'levels']) {
    yield* sql.unsafe('DELETE FROM kine_pointers WHERE name >= ? AND name < ?', [`/registry/${prefix}/`, `/registry/${prefix}0`]);
    yield* sql.unsafe('DELETE FROM kine WHERE name >= ? AND name < ?', [`/registry/${prefix}/`, `/registry/${prefix}0`]);
  }
  for (const [table] of RBAC) yield* sql`INSERT INTO kind_moves (kind, revision) VALUES (${table}, (SELECT head FROM store_revision))`;
});
