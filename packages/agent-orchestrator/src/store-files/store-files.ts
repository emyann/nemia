/**
 * The rule of the store's layout: who writes a thing says where it lives. Each thing the store keeps is of one class (`FileClass`), and
 * `FILE_CLASSES` says of each who writes it, where it lives and the tables that hold it. The database's document is written from it
 * (`test/database-schema.ts`), so a class with no line does not compile. `STORE_FILES` says what stays in files, by path, and why: the
 * rest is rows. Pure.
 */

/**
 * The class of a thing the store keeps, by who writes it.
 * @public
 */
export type FileClass = 'definition' | 'setting' | 'record' | 'product' | 'byproduct' | 'upload';

/** What the rule says of one class: who writes its things, where they live, and the tables that hold a row for each, if any. */
type ClassRule = { readonly writer: string; readonly lives: string; readonly tables: readonly string[] };

/** Each class, in the order the document says them. */
export const FILE_CLASSES: Readonly<Record<FileClass, ClassRule>> = {
  definition: {
    writer: 'A person, or an agent whose proposal a person approved',
    lives:
      'A file of its factory’s own files or of a repository, which git can hold. The store keeps an index of it, and a clone of the repository under `clones/`, shared by every run, which has no row.',
    tables: ['definitions'],
  },
  setting: {
    writer: 'A person, through the board or a command',
    lives: 'A row of the database',
    tables: ['factories', 'access', 'retention', 'servers'],
  },
  record: {
    writer: 'Nemia, of what it did and saw',
    lives: 'A row of the database',
    tables: [
      'runs',
      'tries',
      'checks',
      'changes',
      'feed',
      'frozen',
      'strays',
      'standing_places',
      'standing_read',
      'passes',
      'pass_cost',
      'pass_ceilings',
      'schedule_tries',
      'program_tasks',
      'chat_lines',
      'chat_reads',
    ],
  },
  product: {
    writer: 'A step of a run, for whoever reads its work',
    lives: 'A file under `runs/<id>/artifacts/<step>`, with a row',
    tables: ['product_folders', 'products'],
  },
  byproduct: {
    writer: 'A step or a tool as it works, for itself alone',
    lives:
      'A folder of its run, such as its worktrees, its installs, its cache and its check logs, with a row for the folder and none for a file in it. What the runtime keeps of its own has none.',
    tables: ['run_folders'],
  },
  upload: {
    writer: 'A person, who hands a file to Nemia',
    lives: 'A file under `files/<namespace>/`, by its id, with a row; or a copy in the inputs folder of a run, which has one row',
    tables: ['files', 'run_folders'],
  },
};

/** What stays a file: its class, and why it is no row. */
type FileStays = { readonly is: FileClass; readonly why: string };

/** Why a file an earlier release kept may still be met, now that its records are rows. */
const BEFORE_ROWS =
  'as an earlier release kept it: made rows once, as the store is first opened, and moved under `imported/state/`. One that did not read stays, and the feed names it';

/**
 * What the store keeps in files, each path from the store's root, a folder said with all it holds. Every name the code joins to the
 * store's root is under one of these (`test/store-files-said.ts`).
 */
export const STORE_FILES: Readonly<Record<string, FileStays>> = {
  'factories/<factory>/tree/': { is: 'definition', why: 'A person reads and edits it, and git can hold it' },
  'factories/<factory>/applied/': { is: 'definition', why: 'What the last upgrade applied, compared with the files a person edited' },
  'factories/<factory>/applied-source/': { is: 'definition', why: 'The template as the last upgrade took it, compared the same way' },
  'factories/<factory>/RULES.md': { is: 'definition', why: 'The factory’s rules: a person reads and edits them' },
  'factories/<factory>/NEMIA.md': { is: 'definition', why: 'The factory’s instruction: a person reads and edits it' },
  'workflows/': { is: 'definition', why: 'The library: a person reads and edits its workflows, agents and skills' },
  'custom-instructions/': { is: 'definition', why: 'Words a person writes for every agent' },
  'sources/': { is: 'definition', why: 'The templates fetched, as their repository holds them' },
  'templates-sent/': { is: 'definition', why: 'The templates a client sent, as the archives an upgrade reads' },
  'repositories/': { is: 'definition', why: 'The repositories a person made in the store, which git reads' },
  'clones/': { is: 'definition', why: 'The clones of repositories, which git reads' },
  'auto/': { is: 'setting', why: 'The permission rules a person confirmed for an agent, kept where no agent can write' },
  'models.json': { is: 'setting', why: 'No table holds it yet' },
  'a2a-agents.json': { is: 'setting', why: 'No table holds it yet' },
  cordon: { is: 'setting', why: 'The pause, read even where the database does not open' },
  'cordon.lifted': { is: 'record', why: 'Who last lifted the pause, kept beside it' },
  'pause-timeout.json': { is: 'setting', why: 'How long a pause gives a call before it is cut: no table holds it yet' },
  'storage-scan.json': {
    is: 'record',
    why: 'The last scan of what is beside the store, one document nobody lists or watches, so an older release that does not know it still opens the store',
  },
  'bare.json': { is: 'setting', why: 'That a person lets sessions run with no wall: no table holds it yet' },
  'wall-warned.json': { is: 'record', why: 'That an upgrade already said this machine makes no wall: no table holds it yet' },
  'secrets/': {
    is: 'setting',
    why: 'The values of a factory’s secrets, which are never written in the database, in files only their owner reads',
  },
  '<harness>-token': { is: 'setting', why: 'The token a harness signs in with, never written in the database' },
  credential: { is: 'setting', why: 'The token the command line signs in with, which it reads from this file' },
  'session-key': { is: 'record', why: 'The key the tokens of sessions are made from, never written in the database' },
  'pairings/': { is: 'record', why: 'The clients asking to be paired: no table holds them yet' },
  'links/': { is: 'record', why: 'The links that sign a person in once: no table holds them yet' },
  'upload-links/': { is: 'record', why: 'The links a file is sent by: no table holds them yet' },
  'export-links/': { is: 'record', why: 'The links a factory is taken out by: no table holds them yet' },
  'agent-sources/': { is: 'record', why: 'Where each agent copied to the library came from: no table holds it yet' },
  'schedules/': { is: 'record', why: `When each schedule last fired, ${BEFORE_ROWS}` },
  'factories/<factory>/library.json': { is: 'setting', why: 'What the factory added of the library: no table holds it yet' },
  'factories/<factory>/skills.json': { is: 'setting', why: 'The skills the factory added: no table holds it yet' },
  'factories/<factory>/resolutions.json': { is: 'record', why: 'How each conflict of an upgrade was settled: no table holds it yet' },
  'factories/<factory>/state/<program>/': { is: 'byproduct', why: 'A program keeps its own state there, in a shape only it knows' },
  'factories/<factory>/harness/': { is: 'setting', why: 'A harness reads its own settings from a folder' },
  'daemon.json': { is: 'record', why: 'Who holds the store, read before the database is opened' },
  'store.json': { is: 'record', why: 'The oldest release that can read the store, read before the database is opened' },
  'tick.json': { is: 'record', why: `The ceilings the last pass ran with, ${BEFORE_ROWS}` },
  'tick-stats.json': { is: 'record', why: `What the last pass cost, ${BEFORE_ROWS}` },
  'tick-recent.json': { is: 'record', why: `The last passes, ${BEFORE_ROWS}` },
  'standing.json': { is: 'record', why: `Where the branches stood when last asked, ${BEFORE_ROWS}` },
  'programs.json': { is: 'record', why: `The task of each program, ${BEFORE_ROWS}` },
  'nemia/': { is: 'record', why: 'Nemia’s memory and session, which her harness reads: no table holds them yet' },
  'nemia/chat/': { is: 'record', why: `What was written in Nemia’s chat, ${BEFORE_ROWS}` },
  'fixes/': { is: 'record', why: 'The fixes the board ran: no table holds them yet' },
  'turns/': { is: 'record', why: 'The checks of a harness’s sign-in: no table holds them yet' },
  'upgrades/': { is: 'record', why: 'Each release upgrade, written while no daemon holds the database' },
  'releases/': { is: 'byproduct', why: 'The installed releases of Nemia, which are programs' },
  'daemon.log': { is: 'record', why: 'What the daemon says, as lines a person reads' },
  'feed.jsonl': {
    is: 'record',
    why: 'The feed an earlier release kept: its lines are made rows and the file is removed as soon as it is found',
  },
  'feed.jsonl.importing': { is: 'record', why: 'The same file while its lines are made rows' },
  'db/': { is: 'record', why: 'The database itself, its two files and what SQLite keeps beside them' },
  'runs/<id>/artifacts/': { is: 'product', why: 'What a step handed over, of any kind and size, with a row for each file' },
  'runs/<id>/inputs/': { is: 'upload', why: 'The files a run was started with, which its steps read, with one row' },
  'files/<namespace>/': { is: 'upload', why: 'The bytes a person uploaded, with a row for each file' },
  'frozen/': { is: 'byproduct', why: 'The workflow folders runs froze, which a step reads as files, each found by its digest in a row' },
  'worktrees/<id>/': { is: 'byproduct', why: 'The checkouts a step works in' },
  'tries/': { is: 'byproduct', why: 'The workflow folder a try of an agent is started from' },
  'git/': { is: 'byproduct', why: 'What a git command writes as it runs' },
  'checks/': { is: 'byproduct', why: 'The closeout a check reads, which a command opens by its path' },
  'caches/': { is: 'byproduct', why: 'The caches of installs, which tools read and write' },
  'programs/': { is: 'byproduct', why: 'The folders shared programs work in' },
  'tools/': { is: 'byproduct', why: 'The tools Nemia installed, which are programs' },
  'installing/': { is: 'byproduct', why: 'Where an install is made before it is moved into place' },
  'metrics/': { is: 'record', why: 'The series of figures, appended to by the minute and by the hour' },
  'engine/': { is: 'byproduct', why: 'What the runtime keeps of each task: the output of a session and of a check, and its files' },
  'inbox/<folder>/': {
    is: 'definition',
    why: 'A workflow folder a card names. A Markdown file put in `inbox/` itself is no card, and is not read',
  },
  'imported/': {
    is: 'byproduct',
    why: 'Old files earlier releases moved aside, already in rows. The feed names it once, and it is removed seven days later',
  },
};

/** The first name of each path of `STORE_FILES`, a harness's own name standing in one as `<harness>`. */
const FIRST_NAMES = [...new Set(Object.keys(STORE_FILES).flatMap((at) => at.split('/')[0] ?? []))];

/**
 * Whether Nemia knows a name of the store's root: the first of a path of `STORE_FILES`, or the hidden file or folder a write of one makes
 * beside it before it is renamed.
 * @param name The name, directly under the store's root.
 * @param harnesses The names of the harnesses, each of which may have a token file.
 */
export const storeNameKnown = (name: string, harnesses: readonly string[]) =>
  FIRST_NAMES.flatMap((first) =>
    first.includes('<harness>') ? harnesses.map((harness) => first.replace('<harness>', harness)) : [first],
  ).some((first) => name === first || name.startsWith(`.${first}.`) || name.startsWith(`.${first}-`));
