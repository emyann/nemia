/**
 * The SQL the access control's and the tokens' doors read their tables by: a session token's, by its digest or by its task, a standing
 * token's, a page of the session tokens and the bindings that name a subject, each over the primary key or the index its table keeps
 * (`schema.store.ts`).
 */

/** The SQL of a session token's read: one row by its primary key, its digest. */
export const SESSION_TOKEN_SQL =
  'SELECT task, run, factory, workflow, step, attempt, agent, holds, asks FROM session_tokens WHERE digest = ?';

/** The SQL of the session token of a task: one row, over the task's index. A token is derived from its task, so a task has one. */
export const SESSION_TASK_SQL = 'SELECT task, run, factory, workflow, step, attempt, agent, holds, asks FROM session_tokens WHERE task = ?';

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
