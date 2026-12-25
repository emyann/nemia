/**
 * An inbox is cards before they are started: `$WF_ROOT/inbox/`, beside `runs/`, one card per file — an idea parked where the work is
 * looked at, until a person starts it.
 *
 *     ---
 *     workflow: dev
 *     factory: app
 *     queued: 2026-09-16T10:00:00.000Z
 *     ---
 *     Cache the engine's views between passes.
 *
 * A card in a plan's format (plan.ts), with two differences. `workflow:` is optional: an idea often does not know what will run it, and
 * that is chosen at start; it is a workflow's name, the folder its factory offers. And an inbox card's `after:` names cards, not steps: the
 * cards it waits on, by name, since a card has no run before it starts. While any of them has not succeeded (`cardWaitsOf`, waits.ts) no
 * trigger queues it and the tick starts none of it (`queueOrder`), and it is listed with each (`waits`), read on every pass and never
 * written on the card; a start by hand still starts it, saying which had not released. `nemia start --after <run>` still waits on runs.
 *
 * `repo:` is retired: a card names its factory and its workflow, never a repository, and the factory's wiring places its run (`nemia
 * edit factories/<factory>`, its `workflowRepos` line). A new one is refused where a card is filed or written whole; an old card's still
 * reads, lists and is said as not read at its start (`ignoredRepoLine`), whatever it names.
 *
 * `queued:` marks a card to start on its own (`nemia inbox queue`): the time it was queued, which orders the queue. The tick starts the
 * oldest such card when a run slot is free (`queueOrder`, `startQueued` in inbox.verb.ts).
 *
 * `gate:` names a step of the card's workflow whose closeout waits for a person — `nemia approve` — before anything after it is filed, for
 * the run the card starts and no other: a plan read before anyone implements it. Whether the workflow has that step is the start's to say.
 *
 * `factory:` names the factory that processes the card: its run is started in it, on the repository its wiring names for the card's
 * workflow, else its only one (`workflowRepo`). A card is started only in a factory named for it, here or at start, never one inferred from
 * its folder (`unfactoredCardRefusal`). Whether the factory is there, offers the workflow and names it a repository is the start's to say.
 *
 * `files:` is the files the card carries, a YAML map of the name its text and its run find each by to the File it names (`files: {
 * shot.png: file_… }`), uploaded to its factory first: each copied into the `inputs/` of every run started from it (`startFromInbox`),
 * and kept by the files' prune while the card's text names its id (the File door's `pruned`).
 *
 * `labels:` is a person's labels on the card, a YAML map of a key to its value (`labels: { team: core }`), each pair as a label is
 * spelled (`labelRefusal`): what a selector picks the card by, beside its `workflow:` and `factory:` (`cardLabels`), and what the run it
 * starts is created with (`inheritedLabels`).
 *
 * **The keys are a closed list**, as a plan card's are: a key nothing reads is a constraint nobody enforces.
 *
 * Nothing about a run changes. A card started is a run like any other, whose record carries `from: { inbox: <name> }`, and the card is
 * kept: the card and its run are two records. Its `CardState` is its own until it starts — read by the listing (`cardState`) from its
 * file and the tick's tries — and its run's phase from then on, read from the run each time the inbox is read and never stored on the
 * card; sent as is.
 *
 * Pure: handed a card's text, the folder's entries, the run records and the factories, never reading one (inbox.store.ts and inbox.verb.ts
 * read them).
 */
import { modelsOf, modelsText } from '../start/index.ts';
import path from 'node:path';
import {
  CARD_KEY_MEANINGS,
  CARD_KEYS,
  CARD_NAME_MOST,
  CARD_STATES,
  DEFAULT_NAMESPACE,
  headline,
  waitsOnAPerson,
  type CardPhase,
} from 'objects';
import type { CardAsk } from '../../contracts/card-asks.contract.ts';
import { asksRead, cardAsks, type JoinAsks } from './card-asks.ts';
import { cardPhase } from './card-phase.ts';
import { chainOf } from './card-chain.ts';
import { bodyOf, frontmatterKeys, type PlanFile } from '../plan/plan.ts';
import { factoryNameRefusal, namedRepos, workflowNameRefusal, workflowRepo, type Factory } from '../factory/factory.ts';
import type { CardStateOf } from '../../contracts/card-state.contract.ts';
import type { Run } from '../record/record.ts';
import { RUN_PHASE_IN_PLAY, type RunPhase } from '../phase/phase.ts';
import { isReadme, splitFrontmatter, WorkflowError, type FileCause } from '../step/step.ts';
import {
  frontmatterOrNull,
  readFrontmatter,
  renderFrontmatter,
  type FrontmatterEntry,
  type FrontmatterPair,
} from '../frontmatter/frontmatter.ts';
import { labelRefusal, labelsText, type Labels } from '../labels/labels.ts';
import { labelsMissing } from '../label-spelling/label-spelling.ts';
import { FILE_ID_PREFIX } from 'objects';
import { cardTriggered, matchingTriggers, triggerCardOf, type SelectingTrigger } from './triggered.ts';
import type { CardClaim } from '../../contracts/card-claim.contract.ts';
import { cardWork, sentBackBy, workRuns, type Worked } from './card-work.ts';
import { afterCycle, cardWaitsOf, waitStalled, type CardLook } from './waits.ts';

export type InboxCard = {
  /** Its file's name in the inbox, minus `.md`: what `nemia delete cards/<name>` and a start name it by. */
  name: string;
  /** Its file's name, as a refusal names it. */
  file: string;
  /**
   * The workflow to start it on, as written, when it says: a workflow's name, the folder its factory offers. An old card's path to a
   * workflow folder still reads, and its start names no workflow by it.
   */
  workflow?: string;
  /** An old card's `repo:`, retired: read as written and never to place a run (`ignoredRepoLine`). */
  repo?: string;
  /** When it was queued to start on its own (`nemia inbox queue`), as an ISO time: what orders the queue. Absent on a card not queued. */
  queued?: string;
  /** The step its run is gated at, as written: frozen on the run's `gates` at start, beside any `--gate`. Absent on a card with no gate. */
  gate?: string;
  /**
   * The model each step it names runs on in its run alone (`model:`, `<step>=<model>`, comma-separated), by the step's name: frozen on the
   * run's `models` at start, a `--model` for the same step over it. Absent on a card that names none.
   */
  model?: Record<string, string>;
  /** The factory its run is started in, as written: absent on a card of the default factory. */
  factory?: string;
  /** The runs its run is handed as context (`from:`), by id, in the order written: absent on a card that names none. */
  from?: string[];
  /** The cards it waits on (`after:`), by name, in the order written: absent on a card that names none. */
  after?: string[];
  /** A person's labels on it (`labels:`), a key to its value: absent on a card that carries none. */
  labels?: Labels;
  /** The files it carries (`files:`), each its name in the card and the File it names, in the order written: absent on a card with none. */
  files?: CardFiles;
  /** Everything below the frontmatter: the idea, and its run's brief unless a brief given at start replaces it. */
  body: string;
};

/** Every key an inbox card may set, each optional. Anything else is refused by name. */
export const INBOX_KEYS = CARD_KEYS;

/** A key an inbox card may set. */
type InboxKey = (typeof INBOX_KEYS)[number];

/** The files a card carries: each its name in the card and the File it names, in the order written. */
export type CardFiles = readonly { readonly name: string; readonly file: string }[];

/** A key whose value is one line of text: every key but `labels` and `files`, which are maps. */
type FlatKey = Exclude<InboxKey, 'labels' | 'files'>;

/** The keys whose value is one line of text, in `INBOX_KEYS`' order. */
const FLAT_KEYS = INBOX_KEYS.filter((key): key is FlatKey => key !== 'labels' && key !== 'files');

/** A card's keys as its frontmatter gives them: each line of text, the labels' map and the files'. */
type CardKeys = Partial<Record<FlatKey, string>> & { labels?: Labels; files?: CardFiles };

/** A File's id as the api mints it: the prefix, then 32 hexadecimal digits. */
const FILE_ID = new RegExp(`^${FILE_ID_PREFIX}[0-9a-f]{32}$`);

/**
 * An ISO time as `new Date().toISOString()` writes it, to the second or the millisecond, in UTC: what `queued:` takes, so the order is
 * stable.
 */
const isInstant = (value: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) && !Number.isNaN(Date.parse(value));

/**
 * What each of an inbox card's keys means, in one line, in `INBOX_KEYS`' order: `objects`' `CARD_KEY_MEANINGS`, the one source of the
 * words, which the Card's fields carry as their descriptions; kept here under its name.
 */
export const INBOX_KEY_MEANINGS: Readonly<Record<InboxKey, string>> = CARD_KEY_MEANINGS;

function refuse(cause: Omit<FileCause, 'message'>, why: string): never {
  throw new WorkflowError([{ ...cause, message: why }]);
}

/**
 * One inbox card, from its file's text — or refused, naming the file and the fix: a key an inbox card does not have, an `after:` with a
 * blank entry, a name that is no card's, a card named twice or the card itself (`afterCards`), a key set twice or to nothing, a `queued:`
 * that is not an ISO time or is on a card with no `workflow:` — nothing would say what starts it — a `gate:` that names more than one
 * step or is a step's
 * `true`, a `factory:` that is not a factory's name (`factoryNameRefusal`), an empty body, and a frontmatter that never closes.
 * @param file The card's file name in the inbox, with its `.md`: its name, and what a refusal names.
 * @param text The file's text, frontmatter and body.
 */
export function parseInboxCard(file: string, text: string) {
  const { block, body } = splitFrontmatter(file, text);
  const keys = block === null ? {} : inboxKeys(file, readFrontmatter(file, block).entries);
  const { workflow, queued, gate, model, factory, from, after } = keys;
  const name = file.slice(0, -'.md'.length);
  if (queued !== undefined && !isInstant(queued)) {
    refuse(
      { reason: 'FieldValueInvalid', field: 'queued' },
      `${file}: \`queued: ${queued}\` is not a time. \`queued:\` is when the card was queued to start on its own, as nemia inbox queue writes it — \`queued: 2026-09-16T10:00:00.000Z\` — which orders the queue. Delete the line, and queue the card with nemia inbox queue ${name}.`,
    );
  }
  if (queued !== undefined && workflow === undefined) {
    refuse(
      { reason: 'FieldValueRequired', field: 'workflow' },
      `${file}: \`queued:\` with no \`workflow:\` — a card that starts on its own has nothing to say what runs it. Write \`workflow:\`, or delete the \`queued:\` line and queue the card with its workflow: nemia inbox queue ${name} --workflow <w> writes both.`,
    );
  }
  if (gate !== undefined && gate.includes(',')) {
    refuse(
      { reason: 'FieldValueInvalid', field: 'gate' },
      `${file}: \`gate: ${gate}\` names more than one step. A card gates one step of its workflow — \`gate: plan\` — and its start gates any other: nemia start <inbox>/${file} --gate <step>.`,
    );
  }
  if (gate === 'true') {
    refuse(
      { reason: 'FieldValueInvalid', field: 'gate' },
      `${file}: \`gate: true\` is how a step's own file gates it, and a card names the step its run waits at — \`gate: plan\` — since a card is not a step. Name the step, or delete the line.`,
    );
  }
  if (factory !== undefined) refuseFactoryKey(file, factory);
  const { from: _, model: __, after: ___, ...rest } = keys;
  return {
    name,
    file,
    ...rest,
    ...(model !== undefined ? { model: cardModels(file, model) } : {}),
    ...(from !== undefined ? { from: fromRuns(file, from) } : {}),
    ...(after !== undefined ? { after: afterCards(file, name, after) } : {}),
    body: bodyOf(file, body),
  };
}

/**
 * A card's `model:` as the model each step it names runs on (`modelsOf`), comma-separated `<step>=<model>`: refused, naming the file, where
 * a pair does not read or a step is named twice. Whether each is a step of its workflow, and one that can run on the model, is the start's
 * to say (`cardModels` in inbox.verb.ts, `modelsRefusal`).
 */
function cardModels(file: string, line: string) {
  const read = modelsOf(line.split(','));
  if ('why' in read)
    refuse(
      { reason: 'FieldValueInvalid', field: 'model' },
      `${file}: \`model: ${line}\` ${read.why}, comma-separated: \`model: implement=fable, review=opus\`. Correct the line.`,
    );
  return read.models;
}

/**
 * A card's `from:` as the runs it names, comma-separated, in the order written: refused, naming the file, where one is blank or named
 * twice. Whether each is a run is the start's to say (`contextRefusal`).
 */
function fromRuns(file: string, from: string) {
  const runs = from.split(',').map((r) => r.trim());
  if (runs.some((r) => !r || /\s/.test(r)))
    refuse(
      { reason: 'FieldValueInvalid', field: 'from' },
      `${file}: \`from: ${from}\` — \`from:\` names runs by id, comma-separated: \`from: add-a-cache-k2q9, b-3z4w\`. Correct the line.`,
    );
  const twice = runs.find((r, i) => runs.indexOf(r) !== i);
  if (twice !== undefined)
    refuse(
      { reason: 'FieldValueDuplicate', field: 'from' },
      `${file}: \`from: ${from}\` names ${twice} twice, and a run is handed another once. Name each run once.`,
    );
  return runs;
}

/**
 * A card's `after:` as the cards it waits on, comma-separated, in the order written: refused, naming the file and the fix, where one is
 * blank, is no card's name (`inboxNameRefusal`), is named twice, or is the card itself. Whether each is a card is the listing's to say,
 * every pass: a name the store does not know is listed as a wait only a person can release.
 */
function afterCards(file: string, name: string, after: string) {
  const cards = after.split(',').map((c) => c.trim());
  const blank = cards.some((c) => !c || /\s/.test(c));
  const refused = blank ? undefined : cards.map(inboxNameRefusal).find((why) => why !== undefined);
  if (blank || refused !== undefined)
    refuse(
      { reason: 'FieldValueInvalid', field: 'after' },
      `${file}: \`after: ${after}\` — ${refused ?? ''}\`after:\` names the cards it waits on, by name as nemia get cards lists them, comma-separated: \`after: add-a-cache-k2q9, parse-the-flag-1x2y\`. Correct the line.`,
    );
  const twice = cards.find((c, i) => cards.indexOf(c) !== i);
  if (twice !== undefined)
    refuse(
      { reason: 'FieldValueDuplicate', field: 'after' },
      `${file}: \`after: ${after}\` names ${twice} twice, and a card waits on another once. Name each card once.`,
    );
  if (cards.includes(name))
    refuse(
      { reason: 'FieldValueInvalid', field: 'after' },
      `${file}: \`after: ${after}\` names the card itself, which would wait on itself for ever. Take ${name} off the line.`,
    );
  return cards;
}

/** A card as the inbox reads it, or why it does not read. */
export type CardOrWhy = { card: InboxCard } | { why: string };

/** An entry of the inbox's folder with, where a caller kept it, its parse: a caller with no memo hands none and gets a fresh parse. */
export type ReadFile = PlanFile & { readonly read?: CardOrWhy };

/**
 * One inbox card as `parseInboxCard` reads it, or why it does not read (`why`, the refusal's words, which name the file and the fix): what
 * the inbox's listing shows a card it cannot read with. A failure that is no refusal is no reason a card gives, and is thrown.
 * @param file The card's file name in the inbox, with its `.md`.
 * @param text The file's text.
 */
export function cardOrWhy(file: string, text: string) {
  try {
    return { card: parseInboxCard(file, text) } satisfies CardOrWhy as CardOrWhy;
  } catch (err) {
    if (err instanceof WorkflowError) return { why: err.message } satisfies CardOrWhy as CardOrWhy;
    throw err;
  }
}

/**
 * A card's `from:` line's value, written as `parseInboxCard` reads it back.
 * @param runs The runs the card was started as, none where it names none.
 */
export const fromLine = (runs: readonly string[] | undefined) => (runs?.length ? runs.join(', ') : undefined);

/**
 * A card's `after:` line's value, written as `parseInboxCard` reads it back.
 * @param cards The cards it waits on, none where it names none.
 */
export const afterLine = (cards: readonly string[] | undefined) => (cards?.length ? cards.join(', ') : undefined);

/** Refuses a card's `factory:` that is not a factory's name (`factoryNameRefusal`), naming the file and the fix. */
function refuseFactoryKey(file: string, factory: string) {
  const refused = factoryNameRefusal(factory);
  if (refused)
    refuse(
      { reason: 'FieldValueInvalid', field: 'factory' },
      `${file}: \`factory: ${factory}\` — ${refused} Correct it to a factory nemia get factories lists.`,
    );
}

/**
 * Why the card in `file` cannot start: neither it nor its start names a factory, and a card is started only in the factory named for it —
 * never one inferred from a folder, which can be two factories'. Names the line to write, with the store's factories (`names`), the
 * start's own words for naming one (`fix`, `--factory <name>` say) when it has any, and how a new card names one as it is filed.
 * @param file The card's file, as the refusal names it.
 * @param names The names of the store's factories, offered to choose from; none where none is filed.
 * @param fix The start's own words for naming a factory, `--factory <name>` say; absent where the start has none.
 */
export function unfactoredCardRefusal(file: string, names: readonly string[], fix?: string) {
  const which = names.length ? `one of ${[...names].sort().join(', ')}` : 'once one is filed: nemia factory add <name> --volume <root>:rw';
  const atStart = fix === undefined ? '' : `, or name it at start: ${fix}`;
  return `${file}: this card names no factory, and a card is started only in the factory named for it, never one taken from its folder, which can be two factories'. Write \`factory: <name>\` in its frontmatter — ${which}${atStart}; a new card names it as it is filed: nemia inbox add "<idea>" --factory <name>. Nothing was started.`;
}

/** An inbox card's frontmatter as key → value: each of its keys at most once, to something; any other key refused by name. */
function inboxKeys(file: string, all: readonly FrontmatterEntry[]) {
  const entries = all.filter((entry) => entry.key === 'labels');
  const fileEntries = all.filter((entry) => entry.key === 'files');
  const flat = all.filter((entry) => entry.key !== 'labels' && entry.key !== 'files');
  const labels = labelsOf(file, entries);
  const files = filesOf(file, fileEntries);
  return {
    ...flatKeys(file, flat),
    ...(labels !== undefined ? { labels } : {}),
    ...(files !== undefined ? { files } : {}),
  };
}

/**
 * A card's `files:` as the files it carries, in the order written, or undefined where the card has none — refused, naming the file and
 * the line: the key set twice, a value that is not a map, and a value that is not a File's id. Whether each name is a file's own, and each
 * File is kept, is the write's to judge (`cardFilesRefusal`).
 */
function filesOf(file: string, entries: readonly FrontmatterEntry[]) {
  const [entry, twice] = entries;
  if (entry === undefined) return undefined;
  if (twice !== undefined)
    refuse(
      { reason: 'FieldValueDuplicate', field: 'files' },
      `${file}: \`files\` is set twice, and a card that says two things says nothing. Keep one map with every file in it.`,
    );
  const { value, line } = entry;
  if (typeof value === 'string' || Array.isArray(value))
    refuse(
      { reason: 'FieldValueInvalid', field: 'files' },
      `${file}:${line}: \`files\` is a map of a file's name to the File it names — \`files: { shot.png: file_… }\`, or each \`shot.png: file_…\` indented under it. Attach a file with nemia inbox attach <card> <path>, or delete the line.`,
    );
  const files: { name: string; file: string }[] = [];
  for (const [name, id] of Object.entries(value as Readonly<Record<string, unknown>>)) {
    if (typeof id !== 'string' || !FILE_ID.test(id))
      refuse(
        { reason: 'FieldValueInvalid', field: 'files' },
        `${file}:${line}: \`files\` gives ${name} ${JSON.stringify(id)}, which is no File's id (${FILE_ID_PREFIX} and 32 hexadecimal digits). Attach the file with nemia inbox attach <card> <path>, which uploads it and writes its id.`,
      );
    files.push({ name, file: id });
  }
  return files;
}

/**
 * A card's `labels:` as the map it holds, or undefined where the card has none — refused, naming the file and the line: the key set
 * twice, a value that is not a map, a label's value that is not one line of text, and a pair a label cannot be (`labelRefusal`).
 */
function labelsOf(file: string, entries: readonly FrontmatterEntry[]) {
  const [entry, twice] = entries;
  if (entry === undefined) return undefined;
  if (twice !== undefined)
    refuse(
      { reason: 'FieldValueDuplicate', field: 'labels' },
      `${file}: \`labels\` is set twice, and a card that says two things says nothing. Keep one map with every label in it.`,
    );
  const { value, line } = entry;
  if (typeof value === 'string' || Array.isArray(value))
    refuse(
      { reason: 'FieldValueInvalid', field: 'labels' },
      `${file}:${line}: \`labels\` is a map of a key to its value — \`labels: { team: core }\`, or each \`team: core\` indented under it. Correct the line, or delete it.`,
    );
  const labels: Record<string, string> = {};
  for (const [key, label] of Object.entries(value as Readonly<Record<string, unknown>>)) {
    if (typeof label !== 'string')
      refuse(
        { reason: 'FieldValueInvalid', field: 'labels' },
        `${file}:${line}: \`labels\` gives ${key} more than one word: a label's value is one, as \`${key}: core\`. Correct the line.`,
      );
    const refused = labelRefusal(key, label);
    if (refused) refuse({ reason: 'FieldValueInvalid', field: 'labels' }, `${file}:${line}: \`labels\` — ${refused}. Correct the line.`);
    labels[key] = label;
  }
  return labels;
}

/** A card's frontmatter but its `labels:`, as key → one line of text. */
function flatKeys(file: string, entries: readonly FrontmatterEntry[]) {
  return frontmatterKeys(
    file,
    entries,
    FLAT_KEYS,
    (key) =>
      `${file}: \`${key}\` is not a key an inbox card has. An inbox card's keys are: ${INBOX_KEYS.join(', ')}, each optional — what runs it, an old card's retired repository, when it was queued to start on its own, the step its run waits at for a person, the model a step runs on in its run, the factory that processes it, the runs it is handed as context, the cards it waits on, a person's labels on it, and the files it carries; how its steps run is its workflow's to say. Correct the spelling or delete the line — a key nothing reads is a constraint nobody enforces.`,
  );
}

/**
 * The workflow a card names by its `workflow:`, or none: its value where it is a workflow's name (`workflowNameRefusal`), and nothing for
 * an old card's path, which names no workflow its factory offers.
 * @param workflow The card's `workflow:` value, null or undefined where it has none.
 */
export const cardWorkflowName = (workflow: string | null | undefined) =>
  workflow == null || workflowNameRefusal(workflow) !== undefined ? undefined : workflow;

/**
 * Why `workflow`, given as a card's `workflow:` by `where` (`--workflow`, `spec.workflow`, a file's line), cannot be one, or undefined: a
 * card names its workflow by its name, the folder its factory offers, never a path (`workflowNameRefusal`); then what was not done.
 * Silent for an empty one, which the card's reader refuses as a key with no value.
 * @param where What gave the workflow, said first: `--workflow`, `spec.workflow`, a file's line.
 * @param workflow The workflow as given.
 * @param notDone What was not done, said last.
 */
export function cardWorkflowRefusal(where: string, workflow: string, notDone: string) {
  const refused = workflow.trim() === '' ? undefined : workflowNameRefusal(workflow);
  return refused === undefined
    ? undefined
    : `${where} ${workflow}: ${refused} A card names the workflow its factory offers, by name — nemia get factories lists them. ${notDone}`;
}

/**
 * Why `name` cannot name a card, or undefined when it can: empty; a slash, `.` or `..`, which would reach outside the inbox; a leading
 * dot, a hidden file `nemia get cards` never lists; or more than `CARD_NAME_MOST` characters, which no path of the api carries. Whether a
 * card of that name is there is the folder's to say (`noCardLine`).
 * @param name The name as typed.
 */
export function inboxNameRefusal(name: string) {
  if (!name.trim())
    return 'A card is named by its file in the inbox, minus .md, as nemia get cards lists it, and this name is empty. Give the name: nemia get cards lists them.';
  if (/[\\/\0]/.test(name) || name === '.' || name === '..') {
    return `\`${name}\` is not a card's name: a name stays in the inbox, with no slash and not . or .., since it names a file there. Give the name nemia get cards lists — cache-the-views-k2q9, say.`;
  }
  if (name.startsWith('.'))
    return `\`${name}\` is not a card's name: a name that starts with a dot is a hidden file, and nemia get cards lists none. Give the name nemia get cards lists — cache-the-views-k2q9, say.`;
  if (name.length > CARD_NAME_MOST)
    return `A card's name is ${CARD_NAME_MOST} characters at most, and this one is ${name.length}: ${name.slice(0, 40)}…. Give a shorter name.`;
  return undefined;
}

/**
 * That the inbox has no card `name`, and which it has — the cards `nemia get cards` lists, by name — with the name without its `.md` when
 * that is one of them.
 * @param name The name as typed.
 * @param cards The names of the cards the inbox has.
 */
export function noCardLine(name: string, cards: readonly string[]) {
  const bare =
    name.endsWith('.md') && cards.includes(name.slice(0, -'.md'.length))
      ? ` A card is named without its .md: \`${name.slice(0, -'.md'.length)}\`.`
      : '';
  return `no card ${name} in the inbox.${bare} ${cards.length ? `Its cards are: ${[...cards].sort().join(', ')}.` : 'The inbox is empty.'}`;
}

/**
 * A card as `nemia get cards` lists it, or an entry of the folder that does not read as one — `error` says why — in which case `name` is
 * its file's.
 */
export type InboxListing = {
  name: string;
  file: string;
  /** The first line of its body. */
  title: string | null;
  workflow: string | null;
  repo: string | null;
  /** The factory the card names (`factory:`), or null for a card of the default factory and an entry that does not read as a card. */
  factory: string | null;
  /** On a card that names one only: the step its run is gated at (`gate:`). */
  gate?: string;
  /** On a card that names one only: the model each step it names runs on in its run (`model:`), by the step's name. */
  model?: Record<string, string>;
  /** The runs its run is handed as context (`from:`): none on a card that names none, and on an entry that does not read as a card. */
  from: string[];
  /** The cards it waits on (`after:`): none on a card that names none, and on an entry that does not read as a card. */
  after: string[];
  /**
   * On a card not started whose `after:` names cards that have not succeeded, as the listing was handed what the store and git say
   * (`Waiting`): each, with where its work stands and whether only a person can release it. No trigger queues it and the tick starts none
   * of it while any is listed (`queueOrder`).
   */
  waits?: ListedWait[];
  /** The run that holds this card and the runs its nodes started: the runs it was started as. A card sent back reads none. */
  startedAs: string[];
  /** The runs that sent this card back to the inbox, oldest first: absent on a card none sent back. */
  sentBackBy?: string[];
  /** A person's labels on the card (`labels:`): none, `{}`, on a card that carries none and on an entry that does not read as a card. */
  labels: Labels;
  /** The files the card carries (`files:`): absent on a card that carries none and on an entry that does not read as a card. */
  files?: CardFiles;
  /** Where the card is in its life (`cardState`): computed here once, its runs' phase once started, and read as is above. */
  state: CardState;
  /** The runs of its work to go to for what waits on a person (`cardAsks`), in the order they were started. */
  asks: readonly CardAsk[];
  /** Where the card stands as a person sorts cards (`cardPhase`), worked out from its state and its waits. */
  phase: CardPhase;
  /** When the card was filed, as an ISO time; empty on an entry that does not read as a card, which has none. */
  filedAt: string;
  /** The cards whose `after:` names this one (`chainOf`), by name. */
  followedBy: string[];
  /** Whether the card is in play and tied by an `after:` to another card in play (`chainOf`). */
  chained: boolean;
  /** Why the entry does not read as a card: its card's refusal, or not a `.md` file. Null for a card. */
  error: string | null;
  /**
   * On a queued card only: when it was queued, and its place in the order the tick starts cards in (`queueOrder`), from 1 — null for a card
   * a record says was started, which the tick never starts again. A card a trigger of its factory queues (`cardTriggered`), which writes
   * nothing on it, is queued when it was filed, `by` those triggers, on `workflow`, its own or their target.
   */
  queued?: { at: string; place: number | null; by?: string[]; workflow?: string };
  /**
   * On a card the card triggers of its factory would send, naming no workflow, to two workflows: each of them. It waits, unqueued, until
   * a selector or its labels change.
   */
  clash?: string[];
  /** On a card whose factory requires label keys it carries no value for: each key with the values the factory takes. */
  labelsMissing?: { key: string; takes: string[] }[];
  /**
   * On a queued card only, whose start the tick tried and did not make, as the card stands (`MissedStart`): when, on which repository, why,
   * and whether the package refused it or something else failed.
   */
  tried?: { at: string; repo: string; why: string; refused: boolean };
  /**
   * The repository the card's factory works on for its workflow (`factoryRepoOf`): the one its wiring names, else its only one — null for
   * a card of the default factory, one whose factory names none for it or does not read, one that names no workflow by its name, and an
   * entry that does not read as a card.
   */
  factoryRepo: string | null;
};

/**
 * A queued card's start the tick tried and did not make, as it writes it down: when, the card's text as it was, the repository it was tried
 * on (`queueRepo`) — its factory's for its workflow, `''` where its factory names none, or the daemon's for a card of the default factory —
 * why, and whether it was a refusal.
 *
 * `refused` is the package's own refusal, by name, exit 2 — the workflow gone, no repository wired, a card that does not read: it lasts.
 * The tick does not try that card again while its text is the same and it would be tried on the same repository (`nextQueued`) — an edit, a
 * queue taken back and given again, a factory's wiring that names a repository now, or a daemon in another repository for a card of the
 * default factory, is a new try. Anything else — git failing
 * while the start reads the repository, a file that cannot be read — is a failure, not a verdict on the card: it is tried again on the next
 * pass.
 */
export type MissedStart = { at: string; text: string; repo: string; why: string; refused: boolean };

/**
 * Where a card is in its life, closed: its own word until it starts — `filed`, in the inbox, to be started by a person; `queued`, waiting
 * for the tick to start it; `refused`, queued, and the tick's start of it as it stands was refused, so it waits for a person — and its
 * run's phase from then on (`RUN_PHASES`). A card whose run's record is gone is free again, and reads its own word. The list is held in
 * `objects` beside the Card, and `inbox.test.ts` holds it to `RUN_PHASES`.
 */
export { CARD_STATES };
export type CardState = (typeof CARD_STATES)[number];

/**
 * A run as the inbox reads it: its id, the card it was started from, its phase as the runs list judges it, read now, and what it asks at
 * its join (`joinAsks`), on a run that waits on a person there.
 */
export type CardRun = Pick<Run, 'id' | 'from'> & Partial<Pick<Run, 'startedBy' | 'createdAt'>> & { phase: RunPhase; joinAsks?: JoinAsks };

/**
 * A listed entry's state, from what the listing read of it: the phase of its run when a record names it, whatever the card carries —
 * `waiting` while any of its runs waits on a person, else the first of its runs still in play where several do, else the first that ended
 * without succeeding, else (every run succeeded) the first's; else `refused` when it is queued and its try as it stands was refused; else
 * `queued` when it is queued; else `filed` — an entry that does not read as a card among them, its `error` saying why. Pure.
 * @param card The entry: whether it is queued, whether its last try was refused, and the phases of the runs that name it, in the order
 * they were started.
 */
export const cardState: CardStateOf = (card) =>
  card.phases.find(waitsOnAPerson) ??
  card.phases.find((phase) => CARD_IN_PLAY[phase]) ??
  card.phases.find((phase) => phase !== 'succeeded') ??
  card.phases.at(0) ??
  (card.queued ? (card.refused ? 'refused' : 'queued') : 'filed');

/**
 * Whether a card in each state is still in play, which is what `nemia get cards` and the board's Inbox list by default: a card not started,
 * and one whose run has not ended — `pending`, `running`, `waiting`. A card whose run ended (`succeeded`, `failed`, `stopped`,
 * `cancelled`) is listed with `--all`. Total, so a new state is placed here before it typechecks.
 */
export const CARD_IN_PLAY: Readonly<Record<CardState, boolean>> = {
  filed: true,
  queued: true,
  refused: true,
  ...RUN_PHASE_IN_PLAY,
};

/**
 * Whether `l` is a card still in play (`CARD_IN_PLAY`). Pure.
 * @param l The listed entry, its state worked out.
 */
export const cardInPlay = (l: Pick<InboxListing, 'state'>) => CARD_IN_PLAY[l.state];

/**
 * One card a card waits on that has not succeeded, as the listing says it: the card named; `waiting` at the card its work stands at (`at`,
 * where it is another), `missing` where the store knows nothing of it, or `cycle` where its `after:` leads back to the waiting card, by
 * the route (`cycle`); the state of the card the work stands at as listed, where it was read; and whether only a person can release it
 * (`waitStalled`). The objects' `CardWait`.
 */
export type ListedWait = {
  card: string;
  kind: 'waiting' | 'missing' | 'cycle';
  at?: string;
  state?: CardState;
  cycle?: string[];
  stalled: boolean;
};

/**
 * What the listing reads of the cards a card waits on, handed by the verb that read the store and git (`waitingOf`, inbox.verb.ts):
 * what each card named, or one its runs passed work on to, is (`look`), and the phase of a run as read now, where it was (`phaseOf`).
 */
export type Waiting = {
  readonly look: (name: string) => CardLook;
  readonly phaseOf: (run: string) => RunPhase | undefined;
};

/** An entry as the inbox lists it before its runs' phases are read: everything but its `state` (`cardsListed`). */
export type CardListing = Omit<InboxListing, 'state' | 'asks' | 'phase' | 'filedAt' | 'followedBy' | 'chained'>;

/**
 * The keys of a listing a card's own text decides: its title, workflow, repo, factory, gate, model, `from:`, `after:`, labels and files,
 * each as the listing says it where the card sets it.
 * @param card The card as its text reads.
 */
export const cardKeysListed = (card: InboxCard) => ({
  title: headline(card.body),
  workflow: card.workflow ?? null,
  repo: card.repo ?? null,
  factory: card.factory ?? null,
  ...(card.gate !== undefined ? { gate: card.gate } : {}),
  ...(card.model !== undefined ? { model: card.model } : {}),
  from: card.from ?? [],
  after: card.after ?? [],
  labels: card.labels ?? {},
  ...(card.files !== undefined ? { files: card.files } : {}),
});

/**
 * What the card triggers read on a pass: every factory's (`everyCardTrigger`), and when a card was filed, by its name, which orders a
 * card a trigger queues among those queued by hand.
 */
export type Triggering = { readonly triggers: readonly SelectingTrigger[]; readonly filedAt: (name: string) => string | null };

/**
 * What the card triggers do with a card the listing read, as `cardTriggered` decides: the listing's `queued` or `clash`, or nothing.
 * @param entry The card: its name, labels, workflow and factory, whether it is queued by hand, the runs it was started as, and the cards
 *   of its `after:` not released.
 * @param triggering The card triggers of every factory, and when each card was filed.
 */
function triggeredOf(
  entry: Pick<CardListing, 'name' | 'labels' | 'workflow' | 'factory' | 'queued' | 'startedAs' | 'waits'>,
  triggering: Triggering | undefined,
) {
  if (triggering === undefined || entry.queued !== undefined || entry.startedAs.length) return {};
  const matching = matchingTriggers(cardLabels(entry), triggering.triggers);
  const waiting = (entry.waits?.length ?? 0) > 0;
  const card = triggerCardOf({ factory: entry.factory, workflow: entry.workflow, queued: false, started: false, readable: true, waiting });
  const did = cardTriggered(card, matching);
  if (did.kind === 'clash') return { clash: [...did.by] } satisfies Pick<CardListing, 'clash'>;
  if (did.kind === 'none') return {};
  const at = triggering.filedAt(entry.name) ?? '';
  return { queued: { at, place: null, by: [...did.by], workflow: did.workflow } } satisfies Pick<CardListing, 'queued'>;
}

/**
 * The inbox as `nemia get cards` lists it before its runs' phases are read (`CardListing`), by file name: every entry of the folder — a
 * folder inside it by its name and a trailing `/` — each card with the runs its name is on (`startedAs`), and each entry that is not a
 * card listed with why, never hidden. A hidden file and a README are not listed: the one is an editor's, the other says what the folder
 * is for. A queued card says when, and its place in the order; and, when the tick's last try of its start is of the card as it stands
 * (`tries`, by name), that try. An entry that does not read is not queued. Each card says the repository its factory works on for its
 * workflow (`factoryRepo`), from the store's `factories` that read, by name: with none handed, none.
 * @param files The inbox folder's entries, each with its text.
 * @param runs The store's runs, each with the cards it was started from (`from`).
 * @param tries The tick's last try of each queued card's start, by card name; none where none is handed.
 * @param factories The store's factories that read, by name; none where none is handed.
 * @param triggering The card triggers of every factory and when each card was filed: a card one selects is listed queued by it, or with
 *   its clash (`cardTriggered`); none where none is handed.
 * @param waiting What the store and git say of the cards a card waits on: a card not started whose `after:` names one not released is
 *   listed with its `waits`, queued by no trigger and started by no tick; none where none is handed, and then no card waits.
 * @param claims The card claims the Run door holds, by card: a card is started while the run that holds its claim has not sent it back
 *   (`cardWork`); a card with no claim keeps every run from it, as a store from before claims reads.
 */
export function cardsListed(
  files: readonly ReadFile[],
  runs: readonly Worked[],
  tries: ReadonlyMap<string, MissedStart> = new Map(),
  factories: ReadonlyMap<string, WiredFactory> = new Map(),
  triggering: Triggering | undefined,
  waiting: Waiting | undefined,
  claims: ReadonlyMap<string, CardClaim>,
) {
  const triedOf = (name: string, text: string) => {
    const t = tries.get(name);
    return (t && t.text === text ? { tried: { at: t.at, repo: t.repo, why: t.why, refused: t.refused } } : {}) satisfies Pick<
      InboxListing,
      'tried'
    > as Pick<InboxListing, 'tried'>;
  };
  const shown = files.filter((f) => !f.file.startsWith('.') && !isReadme(f.file)).sort((a, b) => a.file.localeCompare(b.file));
  const reads = new Map(
    shown.filter((f) => f.file.endsWith('.md')).map((f) => [f.file.slice(0, -'.md'.length), f.read ?? cardOrWhy(f.file, f.text)]),
  );
  const afterOf = (name: string) => {
    const read = reads.get(name);
    return (read !== undefined && 'card' in read ? read.card.after : undefined) ?? [];
  };
  const work = workRuns(runs, claims);
  const listed = shown.map<CardListing>(({ file, text }) => {
    if (!file.endsWith('.md'))
      return unread(
        file,
        file,
        [],
        `${file}: not a card. The inbox holds one markdown file per card, <name>.md — move it out, or, for a card, name it <name>.md.`,
      );
    const name = file.slice(0, -'.md'.length);
    const startedAs = [...cardWork(name, work)];
    const sentBackRuns = sentBackBy(name, work);
    const read = reads.get(name) ?? cardOrWhy(file, text);
    if ('card' in read) {
      const { card } = read;
      const listing: CardListing = {
        name,
        file,
        ...cardKeysListed(card),
        startedAs,
        ...(sentBackRuns.length ? { sentBackBy: [...sentBackRuns] } : {}),
        factoryRepo: factoryRepoOf({ workflow: card.workflow ?? null, factory: card.factory ?? null }, factories),
        error: null,
        ...missingOf(card.factory, card.labels ?? {}, factories),
        ...(card.queued !== undefined ? { queued: { at: card.queued, place: null }, ...triedOf(name, text) } : {}),
        ...waitsOf(name, card.after, startedAs, waiting, afterOf),
      };
      const triggered = triggeredOf(listing, triggering);
      return 'queued' in triggered ? { ...listing, ...triggered, ...triedOf(name, text) } : { ...listing, ...triggered };
    }
    return unread(name, file, startedAs, read.why);
  });
  if (waiting !== undefined) statesOfWaits(listed, runs, waiting.phaseOf, claims);
  queueOrder(listed).forEach((l, i) => {
    if (l.queued) l.queued.place = i + 1;
  });
  return listed satisfies CardListing[];
}

/**
 * An entry of the inbox that does not read as a card, listed with why (`error`): its name, its file and the runs started from it.
 */
const unread = (name: string, file: string, startedAs: string[], error: string) =>
  ({
    name,
    file,
    title: null,
    workflow: null,
    repo: null,
    factory: null,
    from: [],
    after: [],
    startedAs,
    labels: {},
    factoryRepo: null,
    error,
  }) satisfies CardListing;

/**
 * The cards of a card's `after:` that have not succeeded (`cardWaitsOf`), each a `ListedWait` with no state yet: a wait on a card on a
 * cycle
 * of `after:` lines back to this card (`afterCycle`) said as the cycle. Nothing for a card started, one that names none, or where no
 * `waiting` is handed.
 */
function waitsOf(
  name: string,
  after: readonly string[] | undefined,
  startedAs: readonly string[],
  waiting: Waiting | undefined,
  afterOf: (name: string) => readonly string[],
) {
  if (waiting === undefined || !after?.length || startedAs.length) return {};
  const cycle = afterCycle(name, afterOf);
  const waits = cardWaitsOf(after, waiting.look).map<ListedWait>(({ card, release }) => {
    if (cycle !== undefined && cycle[1] === card) return { card, kind: 'cycle', cycle, stalled: true };
    if (release.kind === 'missing') return { card, kind: 'missing', ...(release.card === card ? {} : { at: release.card }), stalled: true };
    return { card, kind: 'waiting', ...(release.card === card ? {} : { at: release.card }), stalled: false };
  });
  return (waits.length ? { waits } : {}) satisfies Pick<CardListing, 'waits'>;
}

/**
 * Each wait of `listed` given the state of the card its work stands at — that card's as listed (`cardState`, off the phases of its runs
 * as `phaseOf` read them), or off the runs started from it where the inbox no longer has it, none where a phase was not read — and
 * whether only a person can release it (`waitStalled`). Writes the waits in place, as the queue's places are written.
 */
function statesOfWaits(
  listed: readonly CardListing[],
  runs: readonly Worked[],
  phaseOf: Waiting['phaseOf'],
  claims: ReadonlyMap<string, CardClaim>,
) {
  const work = workRuns(runs, claims);
  const byName = new Map(listed.map((l) => [l.name, l]));
  const stateOf = (name: string) => {
    const l = byName.get(name);
    const ids = l?.startedAs ?? [...cardWork(name, work)];
    const phases = ids.flatMap((id) => phaseOf(id) ?? []);
    if (ids.length > 0 && phases.length < ids.length) return null;
    if (l === undefined && ids.length === 0) return null;
    return cardState({ queued: l?.queued !== undefined, refused: l?.tried?.refused === true, phases });
  };
  for (const l of listed) {
    for (const w of l.waits ?? []) {
      if (w.kind === 'cycle') continue;
      const state = stateOf(w.at ?? w.card);
      if (state !== null) w.state = state;
      w.stalled = waitStalled({ kind: w.kind, state });
    }
  }
}

/**
 * The inbox as `nemia get cards` and the board list it: `cardsListed`, each entry with its `state` (`cardState`), off the phases of the
 * runs that name it, which `runs` carries as read now. Pure.
 * @param files The inbox folder's entries, each with its text.
 * @param runs The store's runs, each with the cards it was started from and its phase as read now.
 * @param tries The tick's last try of each queued card's start, by card name; none where none is handed.
 * @param factories The store's factories that read, by name; none where none is handed.
 * @param triggering The card triggers of every factory and when each card was filed; none where none is handed.
 * @param waiting What the store and git say of the cards a card waits on, each run's phase read off `runs` before its own; none where
 *   none is handed.
 * @param claims The card claims the Run door holds, by card (`cardsListed`).
 */
export function inboxListing(
  files: readonly (ReadFile & { filedAt?: string })[],
  runs: readonly CardRun[],
  tries: ReadonlyMap<string, MissedStart> = new Map(),
  factories: ReadonlyMap<string, WiredFactory> = new Map(),
  triggering: Triggering | undefined,
  waiting: Waiting | undefined,
  claims: ReadonlyMap<string, CardClaim>,
) {
  const phases = new Map(runs.map((r) => [r.id, r.phase] as const));
  const byId = new Map(runs.map((r) => [r.id, r] as const));
  const phased = waiting && { look: waiting.look, phaseOf: (id: string) => phases.get(id) ?? waiting.phaseOf(id) };
  const filed = new Map(files.map((f) => [f.file, f.filedAt ?? ''] as const));
  const stated = cardsListed(files, runs, tries, factories, triggering, phased, claims).map((l) => {
    const state: CardState = cardState({
      queued: l.queued !== undefined,
      refused: l.tried?.refused === true,
      phases: l.startedAs.flatMap((id) => phases.get(id) ?? []),
    });
    return { ...l, state, asks: cardAsks(asksRead(l.startedAs.flatMap((id) => byId.get(id) ?? []))) };
  });
  const linked = stated.map((l) => ({ name: l.name, after: l.after, inPlay: CARD_IN_PLAY[l.state] }));
  return stated.map((l, i) => {
    const place = chainOf(linked[i] as (typeof linked)[number], linked);
    const waits = l.waits === undefined || l.waits.length === 0 ? 'none' : l.waits.some((w) => w.stalled) ? 'stalled' : 'held';
    return {
      ...l,
      phase: cardPhase({ state: l.state, waits }),
      filedAt: filed.get(l.file) ?? '',
      followedBy: [...place.followedBy],
      chained: place.chained,
    };
  }) satisfies InboxListing[] as InboxListing[];
}

/**
 * The queued cards in the order the tick starts them: by when each was queued, then by name — a card a run was started from left out
 * (`startedAs`), since it is never started again, even one whose `queued:` line its start could not take off, and a card that waits on a
 * card of its `after:` not released (`waits`), which takes its place once the last of them succeeds. Pure. A card whose start was refused
 * keeps its place, and the tick passes over it (`nextQueued`).
 * @param listing The inbox's entries.
 */
export const queueOrder = <L extends Pick<CardListing, 'name' | 'queued' | 'startedAs' | 'waits'>>(listing: readonly L[]) =>
  listing
    .flatMap((l) => (l.queued && !l.startedAs.length && !l.waits?.length ? [{ l, at: l.queued.at }] : []))
    .sort((a, b) => a.at.localeCompare(b.at) || a.l.name.localeCompare(b.l.name))
    .map(({ l }) => l);

/** A factory as a card's placement reads it: its repositories, the repository its wiring names each workflow, its required label keys. */
export type WiredFactory = Pick<Factory, 'volumes' | 'workflowRepos' | 'labelValues' | 'requiredLabels'>;

/**
 * The label keys a card's factory requires that the card carries no value for (`labelsMissing`), each with the values the factory takes;
 * none for a card of the default factory, one whose factory is not among `factories`, or that misses none. Pure.
 * @param factory The factory the card names, none for the default one.
 * @param labels The card's labels.
 * @param factories The store's factories that read, by name.
 */
function missingOf(factory: string | undefined, labels: Readonly<Record<string, string>>, factories: ReadonlyMap<string, WiredFactory>) {
  const wired = factory === undefined ? undefined : factories.get(factory);
  if (wired?.requiredLabels === undefined) return {};
  const rules = Object.entries(wired.labelValues ?? {}).map(([key, values]) => ({ key, values }));
  const missing = labelsMissing(
    wired.requiredLabels,
    rules,
    Object.entries(labels).map(([key, value]) => ({ key, value })),
  );
  return missing.length ? { labelsMissing: missing.map((m) => ({ key: m.key, takes: [...m.takes] })) } : {};
}

/**
 * The repository a card's factory works on for the card's workflow (`workflowRepo`): the one its wiring names, else its only one. Null
 * for a card of the default factory, one whose factory is not among `factories` (the store's that read, by name) or names it none, and
 * one that names no workflow by its name. The card's own `repo:` is never read. Pure.
 * @param l The card: its workflow and the factory it names, null for the default one.
 * @param factories The store's factories that read, by name.
 */
function factoryRepoOf(
  l: Pick<InboxListing, 'workflow' | 'factory'> & Partial<Pick<InboxListing, 'queued'>>,
  factories: ReadonlyMap<string, WiredFactory>,
) {
  const factory = l.factory === null ? undefined : factories.get(l.factory);
  const workflow = cardWorkflowName(l.queued?.workflow ?? l.workflow);
  if (factory === undefined || workflow === undefined) return null;
  const of = workflowRepo(namedRepos(factory), factory.workflowRepos, workflow);
  return ('repo' in of ? of.repo : null) satisfies string | null;
}

/**
 * The repository the tick tries a queued card on, from a daemon in `daemonRepo`: for a card that names a factory, the one that factory's
 * wiring names for its workflow (`factoryRepoOf`), else `''`, none — the start refuses it by name, and the try is remembered on `''`, so a
 * wiring that names one later is a new try; for a card of the default factory, the daemon's (`fromDaemon`), the only start that turns
 * on where the daemon runs. The card's own `repo:` is never read.
 * @param l The card: its workflow and the factory it names, null for the default one.
 * @param daemonRepo The repository the daemon runs in.
 * @param factories The store's factories that read, by name.
 */
export function queueRepo(
  l: Pick<InboxListing, 'workflow' | 'factory'> & Partial<Pick<InboxListing, 'queued'>>,
  daemonRepo: string,
  factories: ReadonlyMap<string, WiredFactory>,
) {
  if (l.factory === null) return { repo: daemonRepo, fromDaemon: true };
  return { repo: factoryRepoOf(l, factories) ?? '', fromDaemon: false };
}

/**
 * The card the tick starts next, when a run slot is free, on a daemon in `repo`: the first in the queue's order whose start was not refused
 * as it stands — its text the same, and tried on the repository it would be tried on now (`queueRepo`, with the store's `factories` by
 * name). A card whose start failed for any other reason keeps its place, and is tried again. Pure.
 * @param listing The inbox's entries.
 * @param repo The repository the daemon runs in.
 * @param factories The store's factories that read, by name; none where none is handed.
 */
export const nextQueued = <L extends Pick<CardListing, 'name' | 'queued' | 'startedAs' | 'tried' | 'workflow' | 'factory' | 'waits'>>(
  listing: readonly L[],
  repo: string,
  factories: ReadonlyMap<string, WiredFactory> = new Map(),
) => queueOrder(listing).find((l) => !(l.tried?.refused && l.tried.repo === queueRepo(l, repo, factories).repo)) satisfies L | undefined;

/**
 * What the tick did with the queue on a pass (`startQueued` in inbox.verb.ts): started the next card as a run — and, when its `queued:`
 * line could not be taken off, why (`queueLeft`) — or tried to, and was refused, in the package's words, or failed for another reason:
 * `again` when it failed as it did on the pass before, on the same repository. `on` is the repository it was tried on, for a card that
 * names none.
 */
export type QueueStarted =
  | { card: string; run: string; ignoredRepo?: string; queueLeft?: string }
  | { card: string; refused: string; on?: string }
  | { card: string; failed: string; again: boolean; on?: string };

/**
 * An old card's own `repo:`, which no start reads: `repo:` is retired, and the card's factory places its run. Said and not refused, since
 * an old card on disk would be stranded by a refusal; a new one is refused where a card is written.
 *
 * One writer, so a person reads the same sentence wherever the card was started: `nemia start` prints it under the run, and a tick's
 * queue line carries it (`queueLine`). `InboxStarted.ignoredRepo` in inbox.verb.ts is what both are given.
 * @param repo The card's own `repo:` value.
 */
const ignoredRepoLine = (repo: string) =>
  `the card's repo: ${repo} is retired and was not read — its factory places the run (nemia edit factories/<factory>); delete the line`;

/**
 * A pass's start of a queued card, as `nemia up` and `nemia tick` log it: `started <card> as <runId>`, or why it was not started, and what
 * then. A card whose retired `repo:` was not read says so in the same line (`ignoredRepoLine`). A failure is said once by the daemon
 * that says it — `nemia up` keeps the last one it printed, rather than reading `again`, which is a fact about the store and not about this
 * terminal.
 * @param q The pass's start of the card: started, refused or failed.
 */
export function queueLine(q: QueueStarted) {
  if ('refused' in q) {
    const elsewhere = q.on ? `, or run nemia up in the repository it is about` : '';
    return `${q.card} not started${q.on ? ` on ${q.on}` : ''}: ${q.refused} — left queued as it is, and not tried again while it reads the same: edit the card, or take it back and queue it again (nemia inbox queue ${q.card} --off, then nemia inbox queue ${q.card})${elsewhere}`;
  }
  if ('failed' in q) {
    return `${q.card} not started${q.on ? ` on ${q.on}` : ''}: ${q.failed} — not a refusal: tried again on the next pass, where it keeps its place, and said again only if it fails otherwise`;
  }
  const started = q.queueLeft
    ? `started ${q.card} as ${q.run} — ${q.queueLeft}. nemia get cards lists it as started, and the tick does not start it again while ${q.run}'s record stands: take the line off with nemia inbox queue ${q.card} --off`
    : `started ${q.card} as ${q.run}`;
  return q.ignoredRepo ? `${started} (${ignoredRepoLine(q.ignoredRepo)})` : started;
}

/**
 * What `nemia get cards` says of a queued card's last try (`inboxLines`): when, on which repository — the one its factory works on for its
 * workflow said as such, none where it names none — and why; refused, how to have it tried again, and running `nemia up` elsewhere only
 * when the daemon's repository was the one; failed otherwise, that the tick tries it again. Empty for a card not tried.
 * @param l The inbox's entry, with the tick's last try of its start, if any.
 * @param unfactoredStarts Whether a card that names no factory starts on a repository (`WF_DEFAULT_FACTORY_STARTS=1`).
 */
export function triedClause(l: InboxListing, unfactoredStarts: boolean) {
  const t = l.tried;
  if (!t) return '';
  const said = t.repo !== '' && (l.factory !== null || unfactoredStarts);
  const its = t.repo === l.factoryRepo ? ", its factory's repository for its workflow" : '';
  const on = said ? ` on ${t.repo}${its}` : '';
  const why = `: ${t.why}`;
  if (!t.refused) return ` — failed at ${t.at}${on}${why} — not a refusal: the tick tries it again on every pass, where it keeps its place`;
  const elsewhere = said && l.factory === null ? ', or run nemia up in the repository it is about' : '';
  return ` — not started at ${t.at}${on}${why} Edit the card, or take it back and queue it again${elsewhere}, and the tick tries it again`;
}

/**
 * What `nemia get cards` prints, a line per entry: the card's name, the first line of its body, its workflow and repository when it names
 * them, and the runs it was started as — or, for an entry that does not read as a card, why. A queued card says its place in the queue
 * and, when the tick's last try did not start it as it stands, why: refused, it waits for a person, not for a slot; failed otherwise, the
 * tick tries it again. A card that names no factory is refused wherever a daemon runs,
 * and its try names no repository to run one in, unless `unfactoredStarts` (`WF_DEFAULT_FACTORY_STARTS=1`, the tests' switch) starts it.
 * A try on the repository the card's factory works on (`factoryRepo`) says so, and names no daemon's repository to run one in: only a try
 * on the daemon's own (`queueRepo`) does (`triedClause`). An old card's `repo:` is listed as retired.
 * @param listing The inbox's entries, each with its state.
 * @param unfactoredStarts Whether a card that names no factory starts on a repository (`WF_DEFAULT_FACTORY_STARTS=1`); false where not
 * given.
 * @param show Which labels each line shows, every one or the keys asked as columns; none where not given.
 */
export function inboxLines(listing: readonly InboxListing[], unfactoredStarts = false, show: LabelsShown = {}) {
  const width = Math.max(0, ...listing.map((l) => l.name.length));
  const inLine = listing.filter((l) => l.queued?.place).length;
  return listing.map((l) => {
    const started = l.startedAs.length ? `  started as ${l.startedAs.join(', ')}, ${phaseSaid(l.state)}` : '';
    const by = l.queued?.by?.length ? ` by ${l.queued.by.join(', ')}${l.workflow ? '' : ` on ${l.queued.workflow ?? ''}`}` : '';
    const clash = l.clash?.length ? `  waiting: triggers ${l.clash.join(', ')} clash` : '';
    const queued = `${l.queued?.place ? `  queued ${l.queued.place} of ${inLine}${by}` : ''}${clash}${waitsSaid(l)
      .map((w) => `  ${w}`)
      .join('')}`;
    const tried = triedClause(l, unfactoredStarts);
    const labelled = labelSegments(cardLabels(l), show);
    if (l.error !== null) return `${l.name.padEnd(width)}  ${l.error}${queued}${tried}${started}${labelled}`;
    return `${l.name.padEnd(width)}  ${(l.title ?? '').slice(0, 56).trimEnd()}${l.workflow ? `  workflow: ${l.workflow}` : ''}${l.repo ? `  repo: ${l.repo} (retired)` : ''}${l.gate ? `  gate: ${l.gate}` : ''}${l.model ? `  model: ${modelsText(l.model)}` : ''}${l.factory ? `  factory: ${l.factory}` : ''}${queued}${tried}${started}${labelled}`;
  });
}

/**
 * What a person reads of one wait of the card `name`: the card it waits on, at the card its work stands at and that card's state, or that
 * the store has no such card, or the cycle's route; and, where only a person can release it, what to type. Pure.
 * @param name The waiting card, by name, which the fix names.
 * @param w The wait.
 */
export function waitSaid(name: string, w: ListedWait) {
  const where =
    w.kind === 'missing'
      ? w.at === undefined
        ? '(no such card)'
        : `at ${w.at} (no such card)`
      : w.kind === 'cycle'
        ? `(a cycle: ${(w.cycle ?? []).join(' → ')})`
        : `${w.at === undefined ? '' : `at ${w.at} `}(${w.state ?? 'not read'})`;
  const ended = w.kind === 'waiting' && w.state !== 'refused';
  const resend = ended ? `nemia inbox resend ${w.at ?? w.card}, nemia release <the run of ${w.at ?? w.card}>, ` : '';
  const fix = w.stalled ? ` — needs you: ${resend}nemia edit cards/${name} to change after:, or nemia start ${name}` : '';
  return `waiting on ${w.card} ${where}${fix}`;
}

/**
 * Each wait of the entry `l`, as a person reads it (`waitSaid`); none where it waits on none.
 * @param l The entry: its name and its waits.
 */
export const waitsSaid = (l: Pick<InboxListing, 'name' | 'waits'>) => (l.waits ?? []).map((w) => waitSaid(l.name, w));

/**
 * A started card's state as `nemia get cards` says it beside its run: its run's phase, and `waiting on you` for a run that waits on a
 * person.
 * @param state The card's state.
 */
export const phaseSaid = (state: CardState) => (state === 'waiting' ? 'waiting on you' : state);

/** What `nemia get cards` shows of each card's labels: all of them (`--show-labels`), and a segment per key asked for (`-L`), in order. */
export type LabelsShown = { readonly showLabels?: boolean; readonly columns?: readonly string[] };

/** The segments `show` asks of a card's map: `  labels: a=b,…` and `  <key>: <value>` per column, `<none>` where it has none. Pure. */
const labelSegments = (map: Labels, show: LabelsShown) =>
  `${show.showLabels ? `  labels: ${labelsText(map)}` : ''}${(show.columns ?? []).map((key) => `  ${key}: ${map[key] ?? '<none>'}`).join('')}`;

/**
 * The map a selector reads of an inbox entry: its person labels, then its `workflow:` where it sets one, and its `factory:` —
 * `default` where it names none, the factory it starts in — as a run's whole map (`metadataLabels`) carries its own. Pure.
 * @param l The entry: its person labels, its workflow and its factory, null for the default one.
 */
export const cardLabels = (l: Pick<InboxListing, 'labels' | 'workflow' | 'factory'>) => ({
  ...l.labels,
  ...(l.workflow ? { workflow: l.workflow } : {}),
  factory: l.factory || DEFAULT_NAMESPACE,
});

/**
 * `given` without the keys it leaves undefined, so a key given as undefined leaves the text's own, and each value trimmed, as a card's
 * line is read: ` /home/me/app ` is the repository, and a blank one has no value.
 */
const definedOf = (given: Partial<Record<FlatKey, string | undefined>>) =>
  Object.fromEntries(Object.entries(given).flatMap(([key, value]) => (value === undefined ? [] : [[key, value.trim()]])));

/**
 * An idea's text split at its frontmatter (`splitFrontmatter`), or undefined for a text that opens a rule it never closes: such a text is
 * prose, filed whole. Any other failure is no idea's, and is thrown.
 */
function splitOrProse(from: string, text: string) {
  try {
    return splitFrontmatter(from, text);
  } catch (err) {
    if (err instanceof WorkflowError) return undefined;
    throw err;
  }
}

/** The labels and the files given beside an idea, each where given, as its card writes them over the text's own. */
const givenMaps = (labels: Labels | undefined, files: CardFiles | undefined) => ({
  ...(labels !== undefined ? { labels } : {}),
  ...(files !== undefined ? { files } : {}),
});

/**
 * The factory an idea's own frontmatter names (its `factory:` line, read as `ideaCard` reads it), or undefined where it names none or
 * does not read: what a filing compares with the namespace it is sent to, whose refusal of a text that does not read is `ideaCard`'s own.
 * @param text The idea as given: a note, or a file's text.
 */
export function ideaFactory(text: string) {
  try {
    return parseInboxCard('the idea', ideaCard('the idea', text, {}).text).factory;
  } catch {
    return undefined;
  }
}

/**
 * The file `nemia inbox add` writes for an idea, and its body — refused, naming `from`, as the card it writes would be refused
 * (`parseInboxCard`).
 *
 * `text` is the idea as given: a note, or a file's text. A file whose frontmatter is an inbox card's — a block that reads as YAML
 * (`frontmatterOrNull`) as keys each of `INBOX_KEYS` — gives its keys
 * and its body; any other text, a frontmatter that never closes included, is the body whole, as `nemia start` takes a brief that is
 * not a card. `workflow` and `factory`, when given, are written over the text's own, the keys in `INBOX_KEYS`' order. Refused
 * too: text with nothing in it, a `workflow` or `factory` given on more than one line, a `workflow:` given or in the text that is no
 * workflow's name (`cardWorkflowRefusal`), a `repo:` in the text, retired (`retiredRepoRefusal`), and a `queued:` in the text: a card is
 * queued once it is in the inbox, under its own name, and a time carried in from elsewhere would jump the queue. A body that opens with
 * a `---` rule of its own is given a frontmatter of one comment line, so the rule is not read as the card's frontmatter.
 * @param from Where the idea came from, as a refusal names it: the file given, or the note.
 * @param text The idea as given: a note, or a file's text.
 * @param givenKeys The `workflow`, `factory`, labels, files and the cards it waits on (`after`) given beside the idea, written over the
 *   text's own.
 */
export function ideaCard(
  from: string,
  text: string,
  givenKeys: { workflow?: string; factory?: string; labels?: Labels; files?: CardFiles; after?: readonly string[] },
) {
  const { labels: givenLabels, files: givenFiles, after: givenAfter, ...given } = givenKeys;
  if (!text.trim()) {
    refuse(
      { reason: 'FieldValueRequired' },
      `nemia inbox add takes the idea, and ${from} has nothing in it. Give it as text — nemia inbox add "<idea>" — or as a file: nemia inbox add ./idea.md. Nothing was filed.`,
    );
  }
  for (const [flag, value] of Object.entries(given)) {
    if (value !== undefined && /[\r\n]/.test(value))
      refuse(
        { reason: 'FieldValueInvalid', field: flag },
        `${from}: the ${flag} given, ${JSON.stringify(value)}, is more than one line, and a card's ${flag}: is one. Give the one line it names.`,
      );
  }
  let keys: CardKeys = {};
  let body = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .trim();
  const split = splitOrProse(from, text);
  const block = split?.block ?? null;
  const entries = (block === null ? null : frontmatterOrNull(block))?.entries ?? [];
  const isCardKey = (key: string) => (INBOX_KEYS as readonly string[]).includes(key);
  if (split && block !== null && entries.length && entries.every(({ key }) => isCardKey(key))) {
    const read = inboxKeys(from, entries);
    if (read.queued !== undefined) {
      refuse(
        { reason: 'FieldValueNotSupported', field: 'queued' },
        `${from}: \`queued\` is not a key a filed idea keeps: a card is queued once it is in the inbox, at the time it is queued. Delete the line and file the idea, then queue the card nemia inbox add names: nemia inbox queue <name>.`,
      );
    }
    if (read.repo !== undefined)
      refuse(
        { reason: 'FieldValueNotSupported', field: 'repo' },
        `${from}: \`repo: ${read.repo}\` — ${retiredRepoRefusal('Nothing was filed.')}`,
      );
    keys = read;
    body = split.body;
  }
  const written = {
    ...keys,
    ...definedOf(given),
    ...(givenAfter?.length ? { after: afterLine(givenAfter) } : {}),
    ...givenMaps(givenLabels, givenFiles),
  };
  const refusedWorkflow =
    written.workflow === undefined ? undefined : cardWorkflowRefusal(`${from}: workflow`, written.workflow, 'Nothing was filed.');
  if (refusedWorkflow !== undefined) refuse({ reason: 'FieldValueInvalid', field: 'workflow' }, refusedWorkflow);
  const card = cardWritten(written, body);
  parseInboxCard(from, card);
  return { text: card, body };
}

/**
 * Why a card is given no repository — `repo:` is retired: a card names its factory and its workflow, and the factory's wiring places its
 * run — with the attach that names a workflow's repository; then what was not done.
 * @param notDone What was not done, said last.
 */
export const retiredRepoRefusal = (notDone: string) =>
  `a card names its factory and its workflow, never a repository: the factory places its run, on the repository its wiring names for the workflow. Leave the repository out, and name it on the factory: nemia edit factories/<factory>. ${notDone}`;

/**
 * A card's file: its keys in `INBOX_KEYS`' order, written as YAML (`renderFrontmatter`), then its body. A body that opens with a `---`
 * rule of its own, under no key, is given a frontmatter of one YAML comment line, so the rule is not read as the card's frontmatter.
 */
function cardWritten(keys: Partial<Record<FlatKey, string | undefined>> & { labels?: Labels; files?: CardFiles }, body: string) {
  const pairs = INBOX_KEYS.flatMap<FrontmatterPair>((key) => {
    if (key === 'files') {
      const files = keys.files ?? [];
      return files.length ? [[key, Object.fromEntries(files.map((f) => [f.name, f.file]))]] : [];
    }
    if (key !== 'labels') {
      const value = keys[key];
      return value !== undefined ? [[key, value]] : [];
    }
    const labels = keys.labels ?? {};
    const sorted = Object.fromEntries(
      Object.keys(labels)
        .sort()
        .map((k) => [k, labels[k] ?? '']),
    );
    return Object.keys(sorted).length ? [[key, sorted]] : [];
  });
  const block = pairs.length ? renderFrontmatter(pairs) : body.startsWith('---') ? '# the idea below opens with a rule of its own\n' : '';
  return `${block ? `---\n${block}---\n` : ''}${body}\n`;
}

/**
 * A card's text with `queued:` set to `at` — or taken off, for `null` — and `workflow:` written over its own when given, its `repo:`,
 * `gate:` and `factory:` kept: what `nemia inbox queue` writes. The frontmatter is written again in the keys' order, its comments dropped,
 * as `nemia inbox add` writes a card, and a body that opens with a `---` rule of its own is kept from being read as the frontmatter, as
 * `ideaCard` keeps it. Pure; the text it gives reads back as a card (`parseInboxCard`), or is refused as one would be.
 * @param card The card as read.
 * @param at The time the card is queued at, an ISO time; null to take its `queued:` off.
 * @param workflow The workflow to write over the card's own; absent to keep the card's.
 */
export function queuedText(card: InboxCard, at: string | null, workflow?: string) {
  return cardText(card, { workflow: workflow ?? card.workflow, queued: at ?? undefined });
}

/**
 * A card's text with `from:` set to `runs` — or taken off, for none — every other key kept: what the card's whole write sets. Written again
 * as `queuedText` writes it; pure, and the text reads back as a card (`parseInboxCard`).
 * @param card The card as read.
 * @param runs The runs to write; none takes the line off.
 */
export const fromText = (card: InboxCard, runs: readonly string[]) => cardText(card, { from: fromLine(runs) });

/**
 * A card's text with `labels:` set to `labels`, in key order — or taken off, for none — every other key kept: what `nemia label
 * cards/<name>` writes. Written again as `queuedText` writes it; pure, and the text reads back as a card (`parseInboxCard`).
 * @param card The card as read.
 * @param labels The labels to write; none takes the line off.
 */
export const labelledText = (card: InboxCard, labels: Labels) => cardText(card, { labels });

/**
 * A card's text with `files:` set to `files`, in the order given — or taken off, for none — every other key kept: what `nemia inbox
 * attach` and `detach` write. Written again as `queuedText` writes it; pure, and the text reads back as a card (`parseInboxCard`).
 * @param card The card as read.
 * @param files The files to write; none takes the line off.
 */
export const filesText = (card: InboxCard, files: CardFiles) => cardText(card, { files });

/**
 * A card's text, its keys written over by `over` and the frontmatter written again in the keys' order, its comments dropped; a body that
 * opens with a `---` rule of its own is kept from being read as the frontmatter, as `ideaCard` keeps it. Read back before it is given.
 * @param card The card as read.
 * @param over The keys to write over the card's own; an undefined key is taken off.
 */
export function cardText(card: InboxCard, over: Partial<Record<FlatKey, string | undefined>> & { labels?: Labels; files?: CardFiles }) {
  const keys: Partial<Record<FlatKey, string | undefined>> & { labels?: Labels; files?: CardFiles } = {
    workflow: card.workflow,
    repo: card.repo,
    queued: card.queued,
    gate: card.gate,
    model: card.model && modelsText(card.model),
    factory: card.factory,
    from: fromLine(card.from),
    after: afterLine(card.after),
    ...(card.labels !== undefined ? { labels: card.labels } : {}),
    ...(card.files !== undefined ? { files: card.files } : {}),
    ...over,
  };
  const text = cardWritten(keys, card.body);
  parseInboxCard(card.file, text);
  return text;
}

/**
 * Why `nemia inbox queue` will not queue this card, in words that name the fix — or undefined, when it may. Pure. Refused: a card a run's
 * record names (`startedAs`), which is not started again (`startedRefusal`); a card already queued, with its place, and how to take it
 * back; and a card with no `workflow:` and none given — nothing would say what starts it, and `--workflow <w>` writes both.
 * @param card The card to queue.
 * @param where The card's file, which a refusal of a card started already names for filing the idea again (`startedRefusal`).
 * @param startedAs The runs a record says the card was started as.
 * @param place The card's place in the queue's order, from 1, null where it has none.
 * @param workflow The workflow given to queue it with, absent where none was.
 */
export function queueRefusal(card: InboxCard, where: string, startedAs: readonly string[], place: number | null, workflow?: string) {
  if (startedAs.length) return startedRefusal(card, where, startedAs) satisfies string | undefined as string | undefined;
  if (card.queued !== undefined) {
    return `${card.file}: already queued, at ${card.queued}${place ? `, ${place} in the queue's order` : ''}: the tick starts it when its turn comes and a run slot is free. To queue it again, take it back first: nemia inbox queue ${card.name} --off.` satisfies
      | string
      | undefined as string | undefined;
  }
  if (card.workflow === undefined && workflow === undefined) {
    return `${card.file}: no workflow — a queued card starts on its own, and nothing says what runs it. Queue it with its workflow: nemia inbox queue ${card.name} --workflow <w> writes both.` satisfies
      | string
      | undefined as string | undefined;
  }
  return undefined;
}

/**
 * The name of the inbox card `at` names — a path under the inbox `dir`, as its path from there, less a trailing `.md`, so `<dir>/<name>` is
 * the card `nemia get cards` lists as `<name>` — or null for a path outside it, and for the inbox itself: what makes `nemia start <path>`
 * start a card out of the inbox. Both paths are taken as given; the Card door resolves links first (`cardNameAt`).
 *
 * Every path under the inbox goes to the start, never to a brief: whether the card is there, and whether the name is a card's — a folder
 * inside the inbox gives one with a slash — is `startFromInbox`'s to say, by name. Taken as a brief, a card's name typed without its `.md`
 * would start a run asked to do its own path, and leave the card where it was.
 * @param at The path given.
 * @param dir The inbox's folder.
 */
export function inboxNameOf(at: string, dir: string) {
  const rel = path.relative(dir, at);
  if (!rel || path.isAbsolute(rel) || rel === '..' || rel.startsWith(`..${path.sep}`)) return null;
  return rel.endsWith('.md') ? rel.slice(0, -'.md'.length) : rel;
}

/**
 * Why a card cannot be started on no workflow: it names none by its name — none at all, or an old card's path (`oldPath`), which names no
 * workflow its factory offers — and none was given; with the workflows `offered.by` offers (its factory, or for a card of the default
 * factory the repository's `workflows/`) to name one of, and how. `where` is what `nemia start` is given for the card: its name, as the
 * start takes it on this machine and on another's.
 * @param card The card, by its file, which the refusal names.
 * @param where What `nemia start` is given for the card: its name.
 * @param offered Who offers workflows, its factory or the repository's `workflows/`, and the names of those it offers.
 * @param oldPath The old card's `workflow:` that is a path; absent where the card names no workflow at all.
 */
export function noWorkflowRefusal(
  card: Pick<InboxCard, 'file'>,
  where: string,
  offered: { by: string; workflows: readonly string[] },
  oldPath?: string,
) {
  const named =
    oldPath === undefined
      ? 'the card names none, and none was given'
      : `the card's \`workflow: ${oldPath}\` is a path, and a card names its workflow by its name; none was given`;
  const [first] = offered.workflows;
  return (
    `${card.file}: no workflow — ${named}, so nothing says what runs it. ` +
    (first !== undefined
      ? `${offered.by} offers: ${offered.workflows.join(', ')}. Name one: nemia start ${where} --workflows ${first}, or write \`workflow: ${first}\` in the card.`
      : `${offered.by} offers none. Name a workflow: nemia start ${where} --workflows <name>, or write \`workflow: <name>\` in the card.`)
  );
}

/**
 * Why a card is not started again: a run's record names it (`from`), so it was started — a card is started once, and stays in the inbox
 * as its trace. Started again, the idea would run twice.
 * @param card The card, by its file, which the refusal names.
 * @param where What `nemia inbox add` is told to file the idea again from: the card's file.
 * @param runs The runs a record says the card was started as.
 */
export function startedRefusal(card: Pick<InboxCard, 'name' | 'file'>, where: string, runs: readonly string[]) {
  return `${card.file}: this card was started as ${runs.join(', ')} — ${runs.length === 1 ? "that run's record says" : 'their records say'} so — and a card is started once. To run the idea again, file it again under a name of its own: nemia inbox add ${where}.`;
}
