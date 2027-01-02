/**
 * The store's database, described: a fresh in-memory database is migrated by `KEYSPACE_MIGRATIONS` and read, and the result is written
 * as `docs/database.md`. Run from the repository's root, `node packages/agent-orchestrator/test/database-schema.ts` writes it;
 * `test/database-schema.test.ts` refuses a committed copy that differs. Tooling, not product code: nothing in `src` reads it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SqliteClient, SqliteMigrator } from '@effect/sql-sqlite-node';
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';
import { KEYSPACE_MIGRATIONS } from '../src/keyspace/schema.store.ts';
import { FILE_CLASSES, STORE_FILES } from '../src/store-files/index.ts';

/** The migrations as the keyspace holds them: each an Effect over the SQL client. */
type Migrations = Record<string, Effect.Effect<void, unknown, SqlClient.SqlClient>>;

/** A column of a table, as SQLite reports it. */
export type Column = { name: string; type: string; notNull: boolean; default: string | null; key: number; autoincrement: boolean };

/** A foreign key of a table: its columns, the table and columns they point at, and what a delete of the target does. */
export type ForeignKey = { columns: string[]; table: string; target: string[]; onDelete: string };

/** An index of a table: its name and columns, whether it is unique, and the condition of a partial one. */
export type TableIndex = { name: string; columns: string[]; unique: boolean; condition: string | null };

/** A table of the database. */
export type Table = { name: string; columns: Column[]; foreignKeys: ForeignKey[]; indexes: TableIndex[] };

/** The database as the migrations leave it: its tables in name order and the migrations applied, in order. */
export type Schema = { tables: Table[]; migrations: { id: number; name: string }[] };

/** The file the document is written to, by absolute path. */
export const SCHEMA_DOC = path.join(import.meta.dirname, '..', 'docs', 'database.md');

/** The command that writes the document, typed from the repository's root. */
export const SCHEMA_COMMAND = 'node packages/agent-orchestrator/test/database-schema.ts';

/** The document's path from the repository's root, as a refusal names it. */
const DOC_FROM_ROOT = 'packages/agent-orchestrator/docs/database.md';

/** What each table holds, in one plain sentence: a table the migrations leave has one here, and a table they no longer leave has none. */
export const TABLE_ABOUT: Record<string, string> = {
  roles: 'The roles of each factory, one row for each, with who wrote it and its document.',
  cluster_roles: 'The roles that hold across the store, one row for each, with who wrote it and its document.',
  role_bindings: 'The role bindings of each factory, one row for each, with the role it grants and its document.',
  cluster_role_bindings: 'The role bindings that hold across the store, one row for each, with the role it grants and its document.',
  binding_subjects: 'Who each role binding names, one row for each subject of each binding, found by the subject.',
  session_tokens: 'The tokens of the sessions the store files, found by the digest of the token, never the token itself, and by the task.',
  standing_tokens:
    'The tokens a person minted, one row for each, found by the digest of the token, with its name and the user it signs in.',
  ungranted_calls:
    'The calls the api answered that no role granted, one row for each distinct call of a caller, kept once for a run or for a day.',
  card_claims: 'The inbox cards a run has claimed, one row for each card, with the run that holds the claim and whether it was released.',
  access: 'The factories’ access modes, one row for each, which only a person writes.',
  applied: 'What the factory controller last observed of each factory, one row for each.',
  conversions:
    'What is kept of a one-time change of the store, one row for each: when the feed said the folder of old files is to be removed, and the old files left where they were until the feed has said them.',
  definitions: 'The index of the workflow and agent definitions found in the files, rebuilt by the store’s sweep.',
  factory_deletions: 'The deletes of factories, one row for each name: whether it goes on, and what was asked, kept, left and waited on.',
  retention: 'How long the finished runs of a factory keep their folders, one row for each factory that set days of its own.',
  factories: 'The factories, one row for each, with the document that says their volumes, workflows and hires.',
  frozen: 'What runs froze, kept once under the digest of its content, which each run that names it points to.',
  servers: 'The MCP servers of each factory, one row for each factory.',
  changes:
    'A log of every write to the store, one row each, which clients that follow changes read. `was` keeps what they ask of the row as it was before: a card’s document, a run’s namespace and labels, nothing for any other kind.',
  audit_events:
    'The writes the api took and the edits of factories’ files made outside Nemia, one row for each, by day and by who made a write, kept 30 days.',
  factory_ledgers: 'The factories whose definition files are watched for edits made outside Nemia, one row for each.',
  factory_ledger_files:
    'What each definition file of a factory held when Nemia last wrote or looked at it, one row for each file: its digest and, for text, its content.',
  factory_ledger_writes: 'The writes Nemia has open on factories’ files, one row for each, removed as the write ends.',
  card_files: 'The files each inbox card carries, one row for each file of each card.',
  standing_places:
    'Where the branches of each repository stood when the tick last asked, one row for each repository and base branch, or why they were not read.',
  standing_read: 'When the tick last read where the branches stand, one row at most.',
  passes: 'What the last 150 passes of the tick cost and saw, one row for each.',
  pass_cost: 'What the last pass of the tick cost, phase by phase and harness by harness, one row at most.',
  pass_ceilings: 'How many sessions and how many runs at once the last pass of the tick ran with, one row at most.',
  schedule_tries: 'The last try to start each scheduled workflow of a factory, one row for each, with the fire it was for.',
  program_tasks: 'The tasks the programs of factories run as, one row for each, with the factories it serves.',
  chat_lines:
    'What the store keeps of each chat with a long-lived agent, one row for each line: the words sent to it, its questions, the answers, and the marks of what was carried.',
  chat_reads: 'How far the person has read each chat, one row for each chat.',
  card_tries: 'The tick’s last try to start each inbox card, one row for each card it tried.',
  cards: 'The inbox cards, one row for each, with when it was filed and its document.',
  catalogs: 'The skill catalogs a factory reads, one row for each, with when each was last read.',
  deliveries: 'Where each subscription has delivered the feed up to, one row for each subscription.',
  subscriptions: 'The subscriptions to the feed, one row for each, with what wakes them and the task they file.',
  effect_sql_migrations: 'The migrations this file has applied. Each release applies the ones it is missing.',
  feed: 'The workflow feed, one row for each line, whose id is what a feed cursor names. It keeps its newest lines.',
  feed_folded:
    'What the feed carries of the older lines it dropped, one row at most: the id of the last of them, and what they last said of each thing.',
  feed_imports: 'The old feed files this store has taken into the feed table, each by its digest, so that none is taken twice.',
  tasks: "The runtime's tasks, one row each, with how many events it holds and the settled mark the engine kept of it.",
  task_events:
    "The runtime's tasks' events not packed yet, one row each in order, whose id is the cursor the engine's feed is read by. Those of a task that settled some days ago are in a pack.",
  task_packs:
    'The packed events of settled tasks, one row for each pack, which holds those of several tasks compressed together, with the cursor of the last of them.',
  packed_tasks:
    'Which pack holds the events of each packed task, one row for each, with how many they are, their bytes, the cursor of the first and what the disk measure reads of them.',
  files: 'The files the store keeps, one row for each, with their digest, size and document.',
  product_folders:
    'The files folders of each run’s steps, one row for each: which try and task it was last listed at, whether that try had ended, whether Nemia removed its files, whether its run was deleted and its files kept, the factory it came from where that was deleted too, and when it was listed, empty while it was not yet.',
  products:
    'The files steps left, one row for each file of each folder, named by its step or not, with its size, when it was written and its state: kept, removed by Nemia, or lost.',
  run_folders:
    'The folders runs leave behind, one row for each, by its kind and its name and never its path: whose session it is where it is a transcript, whether it is there or gone, the size and files last measured once its run was at rest, and, for a work folder, the try that signed off last in it and what that try left there.',
  strays:
    'The files and folders the store keeps that no run, card or proposal names, one row for each found, by its kind and its name and never its path: when the feed said it, its size, whether it waits on a person, and whether its removal has begun.',
  labels: 'The labels of the rows of the tables that select by label, one row for each label of each row.',
  run_frozen:
    'The frozen workflow files each run points at, one row for each run and what it froze, so that what a run uses is never swept.',
  proposal_objects: 'The objects a proposal adds, changes or removes, in order, on each side of it.',
  proposals: 'The proposals, one row for each, with their phase, title and the files they use.',
  run_asks: 'The asks of each run, waiting and spent, one row for each, with the step they are about.',
  run_duties:
    'The duties each run holds of its factory’s programs, one row for each, with how often and when it was asked and its last answer.',
  run_events:
    'What was told of each run’s lifecycle events, one row for each run: the events told of it and the occurrences told so far. A run made before events were told has none.',
  tries:
    'The tries of each run, one row for each try of a step, with the task it filed and, once it ended, its figures: cost, time, the verdict of its checks, the wait at its gate and the calls refused.',
  checks: 'The checks of each try, one row for each, with the task that ran it, how long it ran and its verdict.',
  run_facts:
    'The figures of each run that is over, one row for each: what it froze, its cost, its clock and whether it merged, which the stats and the costs read.',
  session_attempts:
    'The attempts of each long-lived session run under a memory limit, one row for each: who the session is, whether the attempt ended and on which day, what it asked and the most memory it used.',
  activity_spans:
    'How long each factory was at work or idle, and why, one row for each stretch of one state; all the factories together are the one with no name. A stretch still going on has no end, and says when it was last seen.',
  run_children: 'The runs a run started from a node of its own, one row for each, with the node and the run it started.',
  run_forgetting: 'The runs that are being forgotten, one row for each, so that a forget cut short is finished at the next open.',
  run_said: 'The words said to each run, in order, one row for each.',
  runs: 'The runs, one row for each: its record, the columns a list reads, its markers, its status and the revisions that tell a pass the run moved.',
  store_revision: 'The store’s revision counter: its latest revision and the last revision whose old records were cleaned up.',
  rebuild_owed:
    'Whether the file is owed a rebuild since an upgrade took values out of its rows: one row until its free pages and its log are cleared.',
  sweeps: 'When the store last swept its old records, and the revision it swept up to.',
};

/** A column's declared type, kept as SQLite spells it, with a dash for an untyped one. */
const typeOf = (type: string) => (type === '' ? '-' : type);

/**
 * The tables of a database migrated by `migrations`, with their columns, foreign keys and indexes, and the migrations applied. The
 * database is a fresh one in memory, so the answer is the code's alone.
 * @param migrations The migrations to run, by `<id>_<name>`: the keyspace's by default.
 */
export const databaseSchema = (migrations: Migrations = KEYSPACE_MIGRATIONS) =>
  Effect.gen(function* () {
    yield* SqliteMigrator.run({ loader: SqliteMigrator.fromRecord(migrations) });
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<{
      name: string;
      sql: string;
    }>`SELECT name, sql FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`;
    const tables: Table[] = [];
    for (const { name, sql: ddl } of rows) {
      const columns = yield* sql<{
        name: string;
        type: string;
        notnull: number;
        dflt_value: string | null;
        pk: number;
      }>`SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info(${name}) ORDER BY cid`;
      const keys = yield* sql<{
        id: number;
        table: string;
        from: string;
        to: string | null;
        on_delete: string;
      }>`SELECT id, "table", "from", "to", on_delete FROM pragma_foreign_key_list(${name}) ORDER BY id, seq`;
      const listed = yield* sql<{
        name: string;
        unique: number;
        origin: string;
      }>`SELECT name, "unique", origin FROM pragma_index_list(${name}) WHERE origin IN ('c', 'u') ORDER BY name`;
      const foreignKeys: ForeignKey[] = [];
      for (const id of new Set(keys.map((key) => key.id))) {
        const parts = keys.filter((key) => key.id === id);
        foreignKeys.push({
          columns: parts.map((p) => p.from),
          table: parts[0].table,
          target: parts.map((p) => p.to ?? ''),
          onDelete: parts[0].on_delete,
        });
      }
      const indexes: TableIndex[] = [];
      for (const index of listed) {
        const parts = yield* sql<{ name: string }>`SELECT name FROM pragma_index_info(${index.name}) ORDER BY seqno`;
        const created = yield* sql<{ sql: string | null }>`SELECT sql FROM sqlite_schema WHERE type = 'index' AND name = ${index.name}`;
        const where = /\bWHERE\b([\s\S]*)$/i.exec(created[0]?.sql ?? '');
        indexes.push({
          name: index.name,
          columns: parts.map((p) => p.name),
          unique: index.unique === 1,
          condition: where ? where[1].trim() : null,
        });
      }
      tables.push({
        name,
        columns: columns.map((c) => {
          const rowid =
            c.pk === 1 &&
            columns.filter((o) => o.pk > 0).length === 1 &&
            c.type.toUpperCase() === 'INTEGER' &&
            !/WITHOUT\s+ROWID/i.test(ddl);
          return {
            name: c.name,
            type: c.type,
            notNull: c.notnull === 1 || rowid,
            default: c.dflt_value,
            key: c.pk,
            autoincrement: rowid && /\bAUTOINCREMENT\b/i.test(ddl),
          };
        }),
        foreignKeys,
        indexes,
      });
    }
    return {
      tables,
      migrations: Object.keys(migrations)
        .sort()
        .map((key) => ({ id: Number.parseInt(key, 10), name: key.slice(key.indexOf('_') + 1) })),
    } satisfies Schema;
  }).pipe(Effect.provide(SqliteClient.layer({ filename: ':memory:' })));

/** A markdown table: its header and rows, unpadded. */
const grid = (head: string[], rows: string[][]) =>
  [head, head.map(() => '---'), ...rows].map((row) => `| ${row.map((cell) => cell.replaceAll('|', '\\|')).join(' | ')} |`).join('\n');

/** A list of names as code, joined by commas. */
const codes = (names: string[]) => names.map((n) => `\`${n}\``).join(', ');

/**
 * The tables of `schema` with no sentence in `TABLE_ABOUT`, and the sentences there for a table the migrations no longer leave.
 * @param schema The database as `databaseSchema` read it.
 */
export const unsaid = (schema: Schema) => {
  const names = schema.tables.map((t) => t.name);
  return {
    missing: names.filter((n) => TABLE_ABOUT[n] === undefined),
    gone: Object.keys(TABLE_ABOUT).filter((n) => !names.includes(n)),
  };
};

/**
 * The document for a schema, in markdown. Throws, naming `TABLE_ABOUT`, for a table with no sentence there and for a sentence whose
 * table the migrations no longer leave.
 * @param schema The database as `databaseSchema` read it.
 */
export const schemaDocument = (schema: Schema) => {
  const about = TABLE_ABOUT;
  const { missing, gone } = unsaid(schema);
  if (missing.length > 0)
    throw new Error(
      `no sentence in TABLE_ABOUT (packages/agent-orchestrator/test/database-schema.ts) for ${missing.join(', ')}: add one for each`,
    );
  if (gone.length > 0)
    throw new Error(
      `TABLE_ABOUT (packages/agent-orchestrator/test/database-schema.ts) has a sentence for ${gone.join(', ')}, a table the migrations no longer leave: remove it`,
    );
  const sections = schema.tables.map((table) => {
    const keyOf = (column: Column) =>
      column.key === 0
        ? ''
        : table.columns.filter((c) => c.key > 0).length > 1
          ? `primary key (${column.key})`
          : column.autoincrement
            ? 'primary key, autoincrement'
            : 'primary key';
    return [
      `## ${table.name}`,
      about[table.name],
      '### Columns',
      grid(
        ['Column', 'Type', 'Null', 'Default', 'Key'],
        table.columns.map((c) => [`\`${c.name}\``, typeOf(c.type), c.notNull ? 'no' : 'yes', c.default ?? '', keyOf(c)]),
      ),
      ...(table.foreignKeys.length === 0
        ? []
        : [
            '### Foreign keys',
            grid(
              ['Columns', 'References', 'On delete'],
              table.foreignKeys.map((k) => [codes(k.columns), `\`${k.table}\` (${codes(k.target)})`, k.onDelete.toLowerCase()]),
            ),
          ]),
      ...(table.indexes.length === 0
        ? []
        : [
            '### Indexes',
            grid(
              ['Name', 'Columns', 'Unique', 'Condition'],
              table.indexes.map((i) => [
                `\`${i.name}\``,
                codes(i.columns),
                i.unique ? 'yes' : 'no',
                i.condition === null ? '' : `\`${i.condition}\``,
              ]),
            ),
          ]),
    ].join('\n\n');
  });
  return (
    [
      "# The store's database",
      `<!-- Generated from the migrations by \`${SCHEMA_COMMAND}\`. Do not edit by hand: change a migration, then run the command. -->`,
      'The store keeps its records in SQLite. Two files hold them, `<store>/db/state.db` and `<store>/db/audit.db`, and the same migrations lay out both. This page lists each table the migrations leave, with its columns, foreign keys and indexes.',
      '## What the store keeps, and where',
      'What Nemia keeps is of six classes. Who writes a thing decides its class, and its class decides where it lives.',
      grid(
        ['Class', 'Who writes it', 'Where it lives', 'Tables'],
        Object.entries(FILE_CLASSES).map(([name, { writer, lives, tables }]) => [name, writer, lives, codes([...tables])]),
      ),
      '### What stays in files',
      'A file is kept where a person or a tool opens it by its path, where its bytes are too large for a row, or where it holds a secret, which the database never does. Some records and settings are still files only because no table holds them yet, and the last column says so. Each path is from the store’s folder.',
      grid(
        ['Path', 'Class', 'Why it is a file'],
        Object.entries(STORE_FILES).map(([at, { is, why }]) => [`\`${at}\``, is, why]),
      ),
      '## Migrations',
      grid(
        ['Id', 'Name'],
        schema.migrations.map((m) => [String(m.id), `\`${m.name}\``]),
      ),
      ...sections,
    ].join('\n\n') + '\n'
  );
};

/**
 * The faults of a committed document against the one the migrations give: none when they are equal, otherwise one naming the document
 * and the command that writes it.
 * @param committed The text of the committed document.
 * @param generated The text the migrations give.
 */
export const staleness = (committed: string, generated: string) =>
  committed === generated
    ? []
    : [
        `${DOC_FROM_ROOT} is not what the migrations give: write it again with \`${SCHEMA_COMMAND}\` from the repository's root, and commit it`,
      ];

if (import.meta.main) {
  const document = schemaDocument(await Effect.runPromise(databaseSchema()));
  fs.mkdirSync(path.dirname(SCHEMA_DOC), { recursive: true });
  fs.writeFileSync(SCHEMA_DOC, document);
  console.log(`wrote ${DOC_FROM_ROOT}`);
}
