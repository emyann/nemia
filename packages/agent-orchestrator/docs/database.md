# The store's database

<!-- Generated from the migrations by `node packages/agent-orchestrator/test/database-schema.ts`. Do not edit by hand: change a migration, then run the command. -->

The store keeps its records in SQLite. Two files hold them, `<store>/db/state.db` and `<store>/db/audit.db`, and the same migrations lay out both. This page lists each table the migrations leave, with its columns, foreign keys and indexes.

## What the store keeps, and where

What Nemia keeps is of six classes. Who writes a thing decides its class, and its class decides where it lives.

| Class | Who writes it | Where it lives | Tables |
| --- | --- | --- | --- |
| definition | A person, or an agent whose proposal a person approved | A file of its factory’s own files or of a repository, which git can hold. The store keeps an index of it, and a clone of the repository under `clones/`, shared by every run, which has no row. | `definitions` |
| setting | A person, through the board or a command | A row of the database | `factories`, `access`, `retention`, `servers` |
| record | Nemia, of what it did and saw | A row of the database | `runs`, `tries`, `checks`, `changes`, `feed`, `frozen`, `strays`, `standing_places`, `standing_read`, `passes`, `pass_cost`, `pass_ceilings`, `schedule_tries`, `program_tasks`, `chat_lines`, `chat_reads` |
| product | A step of a run, for whoever reads its work | A file under `runs/<id>/artifacts/<step>`, with a row | `product_folders`, `products` |
| byproduct | A step or a tool as it works, for itself alone | A folder of its run, such as its worktrees, its installs, its cache and its check logs, with a row for the folder and none for a file in it. What the runtime keeps of its own has none. | `run_folders` |
| upload | A person, who hands a file to Nemia | A file under `files/<namespace>/`, by its id, with a row; or a copy in the inputs folder of a run, which has one row | `files`, `run_folders` |

### What stays in files

A file is kept where a person or a tool opens it by its path, where its bytes are too large for a row, or where it holds a secret, which the database never does. Some records and settings are still files only because no table holds them yet, and the last column says so. Each path is from the store’s folder.

| Path | Class | Why it is a file |
| --- | --- | --- |
| `factories/<factory>/tree/` | definition | A person reads and edits it, and git can hold it |
| `factories/<factory>/applied/` | definition | What the last upgrade applied, compared with the files a person edited |
| `factories/<factory>/applied-source/` | definition | The template as the last upgrade took it, compared the same way |
| `factories/<factory>/RULES.md` | definition | The factory’s rules: a person reads and edits them |
| `factories/<factory>/NEMIA.md` | definition | The factory’s instruction: a person reads and edits it |
| `workflows/` | definition | The library: a person reads and edits its workflows, agents and skills |
| `custom-instructions/` | definition | Words a person writes for every agent |
| `sources/` | definition | The templates fetched, as their repository holds them |
| `templates-sent/` | definition | The templates a client sent, as the archives an upgrade reads |
| `repositories/` | definition | The repositories a person made in the store, which git reads |
| `clones/` | definition | The clones of repositories, which git reads |
| `auto/` | setting | The permission rules a person confirmed for an agent, kept where no agent can write |
| `models.json` | setting | No table holds it yet |
| `a2a-agents.json` | setting | No table holds it yet |
| `cordon` | setting | The pause, read even where the database does not open |
| `cordon.lifted` | record | Who last lifted the pause, kept beside it |
| `pause-timeout.json` | setting | How long a pause gives a call before it is cut: no table holds it yet |
| `storage-scan.json` | record | The last scan of what is beside the store, one document nobody lists or watches, so an older release that does not know it still opens the store |
| `bare.json` | setting | That a person lets sessions run with no wall: no table holds it yet |
| `wall-warned.json` | record | That an upgrade already said this machine makes no wall: no table holds it yet |
| `secrets/` | setting | The values of a factory’s secrets, which are never written in the database, in files only their owner reads |
| `<harness>-token` | setting | The token a harness signs in with, never written in the database |
| `credential` | setting | The token the command line signs in with, which it reads from this file |
| `session-key` | record | The key the tokens of sessions are made from, never written in the database |
| `pairings/` | record | The clients asking to be paired: no table holds them yet |
| `links/` | record | The links that sign a person in once: no table holds them yet |
| `upload-links/` | record | The links a file is sent by: no table holds them yet |
| `export-links/` | record | The links a factory is taken out by: no table holds them yet |
| `agent-sources/` | record | Where each agent copied to the library came from: no table holds it yet |
| `schedules/` | record | When each schedule last fired, as an earlier release kept it: made rows once, as the store is first opened, and moved under `imported/state/`. One that did not read stays, and the feed names it |
| `factories/<factory>/library.json` | setting | What the factory added of the library: no table holds it yet |
| `factories/<factory>/skills.json` | setting | The skills the factory added: no table holds it yet |
| `factories/<factory>/resolutions.json` | record | How each conflict of an upgrade was settled: no table holds it yet |
| `factories/<factory>/state/<program>/` | byproduct | A program keeps its own state there, in a shape only it knows |
| `factories/<factory>/harness/` | setting | A harness reads its own settings from a folder |
| `daemon.json` | record | Who holds the store, read before the database is opened |
| `store.json` | record | The oldest release that can read the store, read before the database is opened |
| `tick.json` | record | The ceilings the last pass ran with, as an earlier release kept it: made rows once, as the store is first opened, and moved under `imported/state/`. One that did not read stays, and the feed names it |
| `tick-stats.json` | record | What the last pass cost, as an earlier release kept it: made rows once, as the store is first opened, and moved under `imported/state/`. One that did not read stays, and the feed names it |
| `tick-recent.json` | record | The last passes, as an earlier release kept it: made rows once, as the store is first opened, and moved under `imported/state/`. One that did not read stays, and the feed names it |
| `standing.json` | record | Where the branches stood when last asked, as an earlier release kept it: made rows once, as the store is first opened, and moved under `imported/state/`. One that did not read stays, and the feed names it |
| `programs.json` | record | The task of each program, as an earlier release kept it: made rows once, as the store is first opened, and moved under `imported/state/`. One that did not read stays, and the feed names it |
| `nemia/` | record | Nemia’s memory and session, which her harness reads: no table holds them yet |
| `nemia/chat/` | record | What was written in Nemia’s chat, as an earlier release kept it: made rows once, as the store is first opened, and moved under `imported/state/`. One that did not read stays, and the feed names it |
| `fixes/` | record | The fixes the board ran: no table holds them yet |
| `turns/` | record | The checks of a harness’s sign-in: no table holds them yet |
| `upgrades/` | record | Each release upgrade, written while no daemon holds the database |
| `releases/` | byproduct | The installed releases of Nemia, which are programs |
| `daemon.log` | record | What the daemon says, as lines a person reads |
| `feed.jsonl` | record | The feed an earlier release kept: its lines are made rows and the file is removed as soon as it is found |
| `feed.jsonl.importing` | record | The same file while its lines are made rows |
| `db/` | record | The database itself, its two files and what SQLite keeps beside them |
| `runs/<id>/artifacts/` | product | What a step handed over, of any kind and size, with a row for each file |
| `runs/<id>/inputs/` | upload | The files a run was started with, which its steps read, with one row |
| `files/<namespace>/` | upload | The bytes a person uploaded, with a row for each file |
| `frozen/` | byproduct | The workflow folders runs froze, which a step reads as files, each found by its digest in a row |
| `worktrees/<id>/` | byproduct | The checkouts a step works in |
| `tries/` | byproduct | The workflow folder a try of an agent is started from |
| `git/` | byproduct | What a git command writes as it runs |
| `checks/` | byproduct | The closeout a check reads, which a command opens by its path |
| `caches/` | byproduct | The caches of installs, which tools read and write |
| `programs/` | byproduct | The folders shared programs work in |
| `tools/` | byproduct | The tools Nemia installed, which are programs |
| `installing/` | byproduct | Where an install is made before it is moved into place |
| `metrics/` | record | The series of figures, appended to by the minute and by the hour |
| `engine/` | byproduct | What the runtime keeps of each task: the output of a session and of a check, and its files |
| `inbox/<folder>/` | definition | A workflow folder a card names. A Markdown file put in `inbox/` itself is no card, and is not read |
| `imported/` | byproduct | Old files earlier releases moved aside, already in rows. The feed names it once, and it is removed seven days later |

## Migrations

| Id | Name |
| --- | --- |
| 13 | `tables` |
| 14 | `kine_dropped` |
| 15 | `run_facts_recounted` |
| 16 | `run_teardown` |
| 17 | `factory_ledgers` |
| 18 | `run_duties` |
| 19 | `session_attempts` |
| 20 | `run_clock_recounted` |
| 21 | `run_holds_lifted` |
| 22 | `run_events` |
| 23 | `read_indexes` |
| 24 | `feed_folded` |
| 25 | `activity_spans` |
| 26 | `task_packs` |
| 27 | `products` |
| 28 | `product_base` |
| 29 | `product_list` |
| 30 | `run_folders` |
| 31 | `headers_moved` |
| 32 | `folder_retention` |
| 33 | `strays` |
| 34 | `deletions` |
| 35 | `files_imported` |
| 36 | `journals_imported` |
| 37 | `runs_converted` |
| 38 | `daemon_state` |
| 39 | `chat` |
| 40 | `last_pass` |

## access

The factories’ access modes, one row for each, which only a person writes.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## activity_spans

How long each factory was at work or idle, and why, one row for each stretch of one state; all the factories together are the one with no name. A stretch still going on has no end, and says when it was last seen.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `factory` | TEXT | no |  | primary key (1) |
| `from_ms` | INTEGER | no |  | primary key (2) |
| `to_ms` | INTEGER | yes |  |  |
| `seen_ms` | INTEGER | no |  |  |
| `state` | TEXT | no |  |  |
| `idle_since_ms` | INTEGER | yes |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `activity_spans_ended_index` | `to_ms` | no |  |
| `activity_spans_open_index` | `factory` | yes | `to_ms IS NULL` |

## applied

What the factory controller last observed of each factory, one row for each.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## audit_events

The writes the api took and the edits of factories’ files made outside Nemia, one row for each, by day and by who made a write, kept 30 days.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `day` | TEXT | no |  |  |
| `received_at` | TEXT | no |  | primary key (1) |
| `audit_id` | TEXT | no |  | primary key (2) |
| `username` | TEXT | no |  |  |
| `doc` | TEXT | no |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `audit_events_day_index` | `day` | no |  |
| `audit_events_username_index` | `username`, `day` | no |  |

## binding_subjects

Who each role binding names, one row for each subject of each binding, found by the subject.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `binding_kind` | TEXT | no |  | primary key (1) |
| `namespace` | TEXT | no |  | primary key (2) |
| `binding` | TEXT | no |  | primary key (3) |
| `ord` | INTEGER | no |  | primary key (4) |
| `subject_kind` | TEXT | no |  |  |
| `subject_name` | TEXT | no |  |  |
| `subject_namespace` | TEXT | yes |  |  |
| `subject_workflow` | TEXT | yes |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `binding_subjects_subject_index` | `subject_kind`, `subject_name`, `binding_kind` | no |  |

## card_claims

The inbox cards a run has claimed, one row for each card, with the run that holds the claim and whether it was released.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `run` | TEXT | no |  |  |
| `released` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## card_files

The files each inbox card carries, one row for each file of each card.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `card_namespace` | TEXT | no | '' | primary key (1) |
| `card` | TEXT | no |  | primary key (2) |
| `namespace` | TEXT | no |  | primary key (3) |
| `file` | TEXT | no |  | primary key (4) |

### Foreign keys

| Columns | References | On delete |
| --- | --- | --- |
| `namespace`, `file` | `files` (`namespace`, `name`) | no action |
| `card_namespace`, `card` | `cards` (`namespace`, `name`) | cascade |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `card_files_file_index` | `namespace`, `file` | no |  |

## card_tries

The tick’s last try to start each inbox card, one row for each card it tried.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## cards

The inbox cards, one row for each, with when it was filed and its document.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `filed_at` | TEXT | no |  |  |
| `doc` | TEXT | no |  |  |

## catalogs

The skill catalogs a factory reads, one row for each, with when each was last read.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## changes

A log of every write to the store, one row each, which clients that follow changes read. `was` keeps what they ask of the row as it was before: a card’s document, a run’s namespace and labels, nothing for any other kind.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `revision` | INTEGER | no |  | primary key |
| `kind` | TEXT | no |  |  |
| `namespace` | TEXT | no |  |  |
| `name` | TEXT | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `deleted` | INTEGER | no |  |  |
| `was` | TEXT | yes |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `changes_kind_revision_index` | `kind`, `revision` | no |  |

## chat_lines

What the store keeps of each chat with a long-lived agent, one row for each line: the words sent to it, its questions, the answers, and the marks of what was carried.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | no |  | primary key, autoincrement |
| `chat` | TEXT | no |  |  |
| `part` | TEXT | no |  |  |
| `doc` | TEXT | no |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `chat_lines_chat_index` | `chat`, `id` | no |  |

## chat_reads

How far the person has read each chat, one row for each chat.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `chat` | TEXT | no |  | primary key |
| `through` | TEXT | no |  |  |
| `at` | TEXT | no |  |  |

## checks

The checks of each try, one row for each, with the task that ran it, how long it ran and its verdict.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `run` | TEXT | no |  | primary key (1) |
| `step` | TEXT | no |  | primary key (2) |
| `try` | INTEGER | no |  | primary key (3) |
| `name` | TEXT | no |  | primary key (4) |
| `task` | TEXT | yes |  |  |
| `ms` | INTEGER | yes |  |  |
| `verdict` | TEXT | yes |  |  |

## cluster_role_bindings

The role bindings that hold across the store, one row for each, with the role it grants and its document.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `origin` | TEXT | no |  |  |
| `role_kind` | TEXT | yes |  |  |
| `role_name` | TEXT | yes |  |  |
| `doc` | TEXT | no |  |  |

## cluster_roles

The roles that hold across the store, one row for each, with who wrote it and its document.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `origin` | TEXT | no |  |  |
| `doc` | TEXT | no |  |  |

## conversions

What is kept of a one-time change of the store, one row for each: when the feed said the folder of old files is to be removed, and the old files left where they were until the feed has said them.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## definitions

The index of the workflow and agent definitions found in the files, rebuilt by the store’s sweep.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## deliveries

Where each subscription has delivered the feed up to, one row for each subscription.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## effect_sql_migrations

The migrations this file has applied. Each release applies the ones it is missing.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `migration_id` | INTEGER | no |  | primary key |
| `created_at` | datetime | no | current_timestamp |  |
| `name` | VARCHAR(255) | no |  |  |

## factories

The factories, one row for each, with the document that says their volumes, workflows and hires.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## factory_deletions

The deletes of factories, one row for each name: whether it goes on, and what was asked, kept, left and waited on.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `state` | TEXT | no |  |  |
| `doc` | TEXT | no |  |  |

## factory_ledger_files

What each definition file of a factory held when Nemia last wrote or looked at it, one row for each file: its digest and, for text, its content.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `factory` | TEXT | no |  | primary key (1) |
| `path` | TEXT | no |  | primary key (2) |
| `digest` | TEXT | no |  |  |
| `text` | TEXT | yes |  |  |

## factory_ledger_writes

The writes Nemia has open on factories’ files, one row for each, removed as the write ends.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | TEXT | no |  | primary key |
| `factory` | TEXT | no |  |  |
| `opened_at` | INTEGER | no |  |  |

## factory_ledgers

The factories whose definition files are watched for edits made outside Nemia, one row for each.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `factory` | TEXT | no |  | primary key |

## feed

The workflow feed, one row for each line, whose id is what a feed cursor names. It keeps its newest lines.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | no |  | primary key, autoincrement |
| `line` | TEXT | no |  |  |

## feed_folded

What the feed carries of the older lines it dropped, one row at most: the id of the last of them, and what they last said of each thing.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `floor` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## feed_imports

The old feed files this store has taken into the feed table, each by its digest, so that none is taken twice.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `digest` | TEXT | yes |  | primary key |
| `lines` | INTEGER | no |  |  |
| `skipped` | INTEGER | no |  |  |
| `at` | TEXT | no |  |  |

## files

The files the store keeps, one row for each, with their digest, size and document.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `digest` | TEXT | no |  |  |
| `size` | INTEGER | no |  |  |
| `created_at` | TEXT | no |  |  |
| `doc` | TEXT | no |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `files_name_index` | `name` | no |  |

## frozen

What runs froze, kept once under the digest of its content, which each run that names it points to.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## labels

The labels of the rows of the tables that select by label, one row for each label of each row.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `kind` | TEXT | no |  | primary key (1) |
| `namespace` | TEXT | no |  | primary key (2) |
| `name` | TEXT | no |  | primary key (3) |
| `key` | TEXT | no |  | primary key (4) |
| `value` | TEXT | no |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `labels_selector_index` | `kind`, `key`, `value` | no |  |

## packed_tasks

Which pack holds the events of each packed task, one row for each, with how many they are, their bytes, the cursor of the first and what the disk measure reads of them.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `task` | TEXT | no |  | primary key |
| `pack` | INTEGER | no |  |  |
| `events` | INTEGER | no |  |  |
| `first_cursor` | INTEGER | no |  |  |
| `bytes` | INTEGER | no |  |  |
| `summary` | TEXT | no |  |  |

### Foreign keys

| Columns | References | On delete |
| --- | --- | --- |
| `pack` | `task_packs` (`id`) | no action |
| `task` | `tasks` (`id`) | cascade |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `packed_tasks_pack_index` | `pack` | no |  |

## pass_ceilings

How many sessions and how many runs at once the last pass of the tick ran with, one row at most.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | no |  | primary key |
| `sessions` | INTEGER | no |  |  |
| `runs` | INTEGER | no |  |  |

## pass_cost

What the last pass of the tick cost, phase by phase and harness by harness, one row at most.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | no |  | primary key |
| `doc` | TEXT | no |  |  |

## passes

What the last 150 passes of the tick cost and saw, one row for each.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | no |  | primary key, autoincrement |
| `at` | TEXT | no |  |  |
| `doc` | TEXT | no |  |  |

## product_folders

The files folders of each run’s steps, one row for each: which try and task it was last listed at, whether that try had ended, whether Nemia removed its files, whether its run was deleted and its files kept, the factory it came from where that was deleted too, and when it was listed, empty while it was not yet.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | no |  | primary key, autoincrement |
| `run` | TEXT | no |  |  |
| `run_created` | INTEGER | no |  |  |
| `step` | TEXT | no |  |  |
| `factory` | TEXT | no |  |  |
| `factory_created` | INTEGER | yes |  |  |
| `try` | INTEGER | no |  |  |
| `task` | TEXT | yes |  |  |
| `ended` | INTEGER | no |  |  |
| `checked` | INTEGER | no |  |  |
| `removed` | INTEGER | no |  |  |
| `removing` | INTEGER | yes |  |  |
| `listed_at` | TEXT | yes |  |  |
| `version` | INTEGER | no | 0 |  |
| `run_gone` | INTEGER | no | 0 |  |
| `former_factory` | TEXT | yes |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `product_folders_factory_index` | `factory` | no |  |
| `product_folders_former_index` | `former_factory` | no | `former_factory IS NOT NULL` |
| `product_folders_gone_index` | `factory` | no | `run_gone = 1` |
| `product_folders_step_index` | `step` | no |  |
| `sqlite_autoindex_product_folders_1` | `run`, `run_created`, `step` | yes |  |

## products

The files steps left, one row for each file of each folder, named by its step or not, with its size, when it was written and its state: kept, removed by Nemia, or lost.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `folder` | INTEGER | no |  | primary key (1) |
| `path` | TEXT | no |  | primary key (2) |
| `size` | INTEGER | yes |  |  |
| `written_ms` | INTEGER | yes |  |  |
| `state` | TEXT | no |  |  |
| `base_ref` | TEXT | yes |  |  |
| `at_base` | TEXT | yes |  |  |
| `removing` | INTEGER | no | 0 |  |

### Foreign keys

| Columns | References | On delete |
| --- | --- | --- |
| `folder` | `product_folders` (`id`) | cascade |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `products_removing_index` | `folder` | no | `removing = 1` |

## program_tasks

The tasks the programs of factories run as, one row for each, with the factories it serves.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | TEXT | no |  | primary key |
| `doc` | TEXT | no |  |  |

## proposal_objects

The objects a proposal adds, changes or removes, in order, on each side of it.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `proposal` | TEXT | no |  | primary key (2) |
| `side` | TEXT | no |  | primary key (3) |
| `ord` | INTEGER | no |  | primary key (4) |
| `kind` | TEXT | no |  |  |
| `name` | TEXT | no |  |  |
| `verb` | TEXT | yes |  |  |
| `doc` | TEXT | no |  |  |
| `added` | INTEGER | yes |  |  |
| `removed` | INTEGER | yes |  |  |

### Foreign keys

| Columns | References | On delete |
| --- | --- | --- |
| `namespace`, `proposal` | `proposals` (`namespace`, `name`) | cascade |

## proposals

The proposals, one row for each, with their phase, title and the files they use.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `phase` | TEXT | no |  |  |
| `title` | TEXT | no |  |  |
| `proposed_by` | TEXT | no |  |  |
| `created_at` | TEXT | no |  |  |
| `objects_file` | TEXT | no |  |  |
| `result_file` | TEXT | yes |  |  |
| `doc` | TEXT | no |  |  |

### Foreign keys

| Columns | References | On delete |
| --- | --- | --- |
| `namespace`, `result_file` | `files` (`namespace`, `name`) | no action |
| `namespace`, `objects_file` | `files` (`namespace`, `name`) | no action |

## rebuild_owed

Whether the file is owed a rebuild since an upgrade took values out of its rows: one row until its free pages and its log are cleared.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `since` | TEXT | no |  |  |

## retention

How long the finished runs of a factory keep their folders, one row for each factory that set days of its own.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## role_bindings

The role bindings of each factory, one row for each, with the role it grants and its document.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `origin` | TEXT | no |  |  |
| `role_kind` | TEXT | yes |  |  |
| `role_name` | TEXT | yes |  |  |
| `doc` | TEXT | no |  |  |

## roles

The roles of each factory, one row for each, with who wrote it and its document.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `origin` | TEXT | no |  |  |
| `doc` | TEXT | no |  |  |

## run_asks

The asks of each run, waiting and spent, one row for each, with the step they are about.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `run` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (3) |
| `spent` | INTEGER | no |  | primary key (2) |
| `of` | TEXT | yes |  |  |
| `step` | TEXT | yes |  |  |
| `n` | INTEGER | yes |  |  |
| `at` | TEXT | yes |  |  |
| `doc` | TEXT | no |  |  |

## run_children

The runs a run started from a node of its own, one row for each, with the node and the run it started.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `parent` | TEXT | no |  | primary key (1) |
| `node` | TEXT | no |  | primary key (2) |
| `part` | TEXT | no |  | primary key (3) |
| `child` | TEXT | no |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `run_children_child_index` | `child` | no |  |

## run_duties

The duties each run holds of its factory’s programs, one row for each, with how often and when it was asked and its last answer.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `run` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `phase` | TEXT | no |  |  |
| `required` | INTEGER | no |  |  |
| `program` | TEXT | no |  |  |
| `held` | INTEGER | no |  |  |
| `mark` | TEXT | no |  |  |
| `tries` | INTEGER | no |  |  |
| `asked_ms` | INTEGER | yes |  |  |
| `answer` | TEXT | yes |  |  |

## run_events

What was told of each run’s lifecycle events, one row for each run: the events told of it and the occurrences told so far. A run made before events were told has none.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `run` | TEXT | no |  | primary key |
| `doc` | TEXT | no |  |  |

## run_facts

The figures of each run that is over, one row for each: what it froze, its cost, its clock and whether it merged, which the stats and the costs read.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `run` | TEXT | no |  | primary key |
| `factory` | TEXT | yes |  |  |
| `workflow` | TEXT | no |  |  |
| `repo` | TEXT | yes |  |  |
| `created_at` | TEXT | no |  |  |
| `day` | TEXT | no |  |  |
| `unreadable` | INTEGER | no |  |  |
| `cost_usd` | REAL | yes |  |  |
| `merged` | INTEGER | yes |  |  |
| `doc` | TEXT | no |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `run_facts_workflow_index` | `factory`, `workflow`, `created_at` | no |  |

## run_folders

The folders runs leave behind, one row for each, by its kind and its name and never its path: whose session it is where it is a transcript, whether it is there or gone, the size and files last measured once its run was at rest, and, for a work folder, the try that signed off last in it and what that try left there.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | no |  | primary key, autoincrement |
| `run` | TEXT | no |  |  |
| `run_created` | INTEGER | no |  |  |
| `factory` | TEXT | no |  |  |
| `factory_created` | INTEGER | yes |  |  |
| `kind` | TEXT | no |  |  |
| `name` | TEXT | no |  |  |
| `task` | TEXT | yes |  |  |
| `state` | TEXT | no |  |  |
| `size` | INTEGER | yes |  |  |
| `files` | INTEGER | yes |  |  |
| `measured_at` | TEXT | yes |  |  |
| `gone_at` | TEXT | yes |  |  |
| `left_step` | TEXT | yes |  |  |
| `left_try` | INTEGER | yes |  |  |
| `left_task` | TEXT | yes |  |  |
| `left_files` | INTEGER | yes |  |  |
| `left_bytes` | INTEGER | yes |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `run_folders_factory_index` | `factory` | no |  |
| `run_folders_transcript_index` | `name` | no | `kind = 'transcript'` |
| `sqlite_autoindex_run_folders_1` | `run`, `run_created`, `kind`, `name` | yes |  |

## run_forgetting

The runs that are being forgotten, one row for each, so that a forget cut short is finished at the next open.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## run_frozen

The frozen workflow files each run points at, one row for each run and what it froze, so that what a run uses is never swept.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `run_namespace` | TEXT | no | '' | primary key (1) |
| `run` | TEXT | no |  | primary key (2) |
| `frozen_namespace` | TEXT | no | '' | primary key (3) |
| `frozen` | TEXT | no |  | primary key (4) |

### Foreign keys

| Columns | References | On delete |
| --- | --- | --- |
| `frozen_namespace`, `frozen` | `frozen` (`namespace`, `name`) | no action |
| `run_namespace`, `run` | `runs` (`namespace`, `name`) | cascade |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `run_frozen_frozen_index` | `frozen_namespace`, `frozen` | no |  |

## run_said

The words said to each run, in order, one row for each.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `run` | TEXT | no |  | primary key (1) |
| `n` | INTEGER | no |  | primary key (2) |
| `text` | TEXT | no |  |  |

## runs

The runs, one row for each: its record, the columns a list reads, its markers, its status and the revisions that tell a pass the run moved.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |
| `factory` | TEXT | yes |  |  |
| `run_namespace` | TEXT | no |  |  |
| `card` | TEXT | yes |  |  |
| `parent` | TEXT | yes |  |  |
| `created_at` | TEXT | yes |  |  |
| `cancelled` | TEXT | yes |  |  |
| `pruned` | TEXT | yes |  |  |
| `hold` | TEXT | yes |  |  |
| `unheld` | TEXT | yes |  |  |
| `assignee` | TEXT | yes |  |  |
| `unassigned` | TEXT | yes |  |  |
| `refresh` | TEXT | yes |  |  |
| `released` | TEXT | yes |  |  |
| `labels` | TEXT | yes |  |  |
| `stamp_revision` | INTEGER | no |  |  |
| `open` | INTEGER | no |  |  |
| `status` | TEXT | yes |  |  |
| `fingerprint` | TEXT | yes |  |  |
| `state` | TEXT | yes |  |  |
| `outcome` | TEXT | yes |  |  |
| `finished_ms` | INTEGER | yes |  |  |
| `phase` | TEXT | yes |  |  |
| `unjudged` | INTEGER | yes |  |  |
| `active_ms` | INTEGER | yes |  |  |
| `teardown_due` | INTEGER | yes |  |  |
| `teardown` | TEXT | yes |  |  |
| `lifted` | TEXT | yes |  |  |
| `products_seen` | INTEGER | no | 0 |  |
| `letGo` | TEXT | yes |  |  |
| `folders_not_before` | INTEGER | yes |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `runs_card_index` | `card`, `name` | no | `card IS NOT NULL` |
| `runs_finished_index` | `state`, `finished_ms`, `name` | no | `status IS NOT NULL` |
| `runs_namespace_finished_index` | `run_namespace`, `state`, `finished_ms`, `name` | no | `status IS NOT NULL` |
| `runs_namespace_index` | `run_namespace`, `name` | no |  |
| `runs_open` | `name` | no | `open = 1` |
| `runs_products_due_index` | `open`, `name` | no | `revision > products_seen` |
| `runs_stamps_index` | `namespace`, `name`, `stamp_revision` | no |  |
| `runs_state_index` | `state`, `name` | no |  |
| `runs_teardown_index` | `teardown_due` | no | `teardown_due IS NOT NULL` |

## schedule_tries

The last try to start each scheduled workflow of a factory, one row for each, with the fire it was for.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `factory` | TEXT | no |  | primary key (1) |
| `workflow` | TEXT | no |  | primary key (2) |
| `doc` | TEXT | no |  |  |

## servers

The MCP servers of each factory, one row for each factory.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## session_attempts

The attempts of each long-lived session run under a memory limit, one row for each: who the session is, whether the attempt ended and on which day, what it asked and the most memory it used.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `task` | TEXT | no |  | primary key (1) |
| `filed_at` | TEXT | no |  | primary key (2) |
| `attempt` | INTEGER | no |  | primary key (3) |
| `kind` | TEXT | no |  |  |
| `name` | TEXT | no |  |  |
| `factory` | TEXT | yes |  |  |
| `ended` | INTEGER | no |  |  |
| `day` | TEXT | yes |  |  |
| `asked_bytes` | INTEGER | yes |  |  |
| `peak_bytes` | INTEGER | yes |  |  |
| `in_use_peak_bytes` | INTEGER | yes |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `session_attempts_day_index` | `day` | no |  |
| `session_attempts_open_index` | `task` | no | `ended = 0` |

## session_tokens

The tokens of the sessions the store files, found by the digest of the token, never the token itself, and by the task.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `digest` | TEXT | no |  | primary key |
| `task` | TEXT | no |  |  |
| `run` | TEXT | yes |  |  |
| `factory` | TEXT | yes |  |  |
| `workflow` | TEXT | yes |  |  |
| `step` | TEXT | yes |  |  |
| `attempt` | INTEGER | no |  |  |
| `agent` | TEXT | no |  |  |
| `holds` | TEXT | no |  |  |
| `asks` | INTEGER | no |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `session_tokens_task_index` | `task` | no |  |

## standing_places

Where the branches of each repository stood when the tick last asked, one row for each repository and base branch, or why they were not read.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `repo` | TEXT | no |  | primary key (1) |
| `base` | TEXT | no |  | primary key (2) |
| `doc` | TEXT | no |  |  |

## standing_read

When the tick last read where the branches stand, one row at most.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | no |  | primary key |
| `at` | TEXT | no |  |  |

## standing_tokens

The tokens a person minted, one row for each, found by the digest of the token, with its name and the user it signs in.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `digest` | TEXT | no |  | primary key |
| `name` | TEXT | no |  |  |
| `user` | TEXT | no |  |  |
| `minted_by` | TEXT | no |  |  |
| `created_at` | TEXT | no |  |  |
| `expires_at` | TEXT | yes |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `sqlite_autoindex_standing_tokens_2` | `name` | yes |  |
| `standing_tokens_user_index` | `user` | no |  |

## store_revision

The store’s revision counter: its latest revision and the last revision whose old records were cleaned up.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `head` | INTEGER | no |  |  |
| `compacted` | INTEGER | no |  |  |

## strays

The files and folders the store keeps that no run, card or proposal names, one row for each found, by its kind and its name and never its path: when the feed said it, its size, whether it waits on a person, and whether its removal has begun.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `kind` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `found_ms` | INTEGER | no |  |  |
| `size` | INTEGER | yes |  |  |
| `waits` | INTEGER | no |  |  |
| `removing` | INTEGER | no | 0 |  |

## subscriptions

The subscriptions to the feed, one row for each, with what wakes them and the task they file.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `namespace` | TEXT | no |  | primary key (1) |
| `name` | TEXT | no |  | primary key (2) |
| `revision` | INTEGER | no |  |  |
| `created_revision` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

## sweeps

When the store last swept its old records, and the revision it swept up to.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `head` | INTEGER | no |  |  |
| `at` | INTEGER | no |  |  |

## task_events

The runtime's tasks' events not packed yet, one row each in order, whose id is the cursor the engine's feed is read by. Those of a task that settled some days ago are in a pack.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `cursor` | INTEGER | no |  | primary key, autoincrement |
| `task` | TEXT | no |  |  |
| `seq` | INTEGER | no |  |  |
| `doc` | TEXT | no |  |  |

### Foreign keys

| Columns | References | On delete |
| --- | --- | --- |
| `task` | `tasks` (`id`) | cascade |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `sqlite_autoindex_task_events_1` | `task`, `seq` | yes |  |

## task_packs

The packed events of settled tasks, one row for each pack, which holds those of several tasks compressed together, with the cursor of the last of them.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | no |  | primary key, autoincrement |
| `last_cursor` | INTEGER | no |  |  |
| `doc` | BLOB | no |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `task_packs_cursor_index` | `last_cursor` | no |  |

## tasks

The runtime's tasks, one row each, with how many events it holds and the settled mark the engine kept of it.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `id` | TEXT | yes |  | primary key |
| `events` | INTEGER | no |  |  |
| `marked_attempts` | INTEGER | yes |  |  |
| `marked_events` | INTEGER | yes |  |  |

## tries

The tries of each run, one row for each try of a step, with the task it filed and, once it ended, its figures: cost, time, the verdict of its checks, the wait at its gate and the calls refused.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `run` | TEXT | no |  | primary key (1) |
| `step` | TEXT | no |  | primary key (2) |
| `try` | INTEGER | no |  | primary key (3) |
| `task` | TEXT | yes |  |  |
| `filed_at` | TEXT | no |  |  |
| `ended` | INTEGER | no |  |  |
| `agent` | TEXT | yes |  |  |
| `day` | TEXT | yes |  |  |
| `ran_ms` | INTEGER | yes |  |  |
| `check_ms` | INTEGER | yes |  |  |
| `cost_usd` | REAL | yes |  |  |
| `input_tokens` | INTEGER | yes |  |  |
| `output_tokens` | INTEGER | yes |  |  |
| `cache_read_tokens` | INTEGER | yes |  |  |
| `cache_write_tokens` | INTEGER | yes |  |  |
| `uncached_tokens` | INTEGER | yes |  |  |
| `tool_calls` | INTEGER | yes |  |  |
| `verdict` | TEXT | yes |  |  |
| `gate_wait_ms` | INTEGER | yes |  |  |
| `denials` | INTEGER | yes |  |  |
| `doc` | TEXT | yes |  |  |

## ungranted_calls

The calls the api answered that no role granted, one row for each distinct call of a caller, kept once for a run or for a day.

### Columns

| Column | Type | Null | Default | Key |
| --- | --- | --- | --- | --- |
| `digest` | TEXT | no |  |  |
| `run` | TEXT | yes |  |  |
| `day` | TEXT | no |  |  |
| `at` | TEXT | no |  |  |
| `request_factory` | TEXT | yes |  |  |
| `doc` | TEXT | no |  |  |

### Indexes

| Name | Columns | Unique | Condition |
| --- | --- | --- | --- |
| `ungranted_calls_day_index` | `day`, `digest` | yes | `run IS NULL` |
| `ungranted_calls_factory_index` | `request_factory` | no |  |
| `ungranted_calls_run_index` | `run`, `digest` | yes | `run IS NOT NULL` |
