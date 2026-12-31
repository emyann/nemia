/**
 * `nemia frontmatter rewrite [<folder>...] [--check]`: every markdown file under the folders given — or, given none, the store's own:
 * `$WF_ROOT/workflows/`, `inbox/`, and each factory's `tree/` and `applied/` — whose frontmatter is still in the former line form,
 * rewritten as YAML with every value byte for byte (`rewriteFormer`), and every step or agent file that still writes a fence key at the top
 * level with the key moved into its harness's block (`fenceMoved`), each through a file beside it renamed onto it. `.git` and
 * `node_modules` are not walked, nor a link.
 *
 * It says each file rewritten, each file refused with its refusal (which names the line), and each line of a file in YAML whose plain
 * value goes on past ` #` (`commentTails`): YAML reads that tail as a comment where the former reader read it as the value, and only the
 * author knows which was meant, so it is listed and never rewritten.
 *
 * `--check` writes nothing, and exits 1 where a rewrite is due, as a formatter's `--check` does; a file refused exits 2, the refusal's
 * code, with or without it. Either way the lines are the error's words, on stderr.
 */
import { READS_DISK } from 'objects';
import { StoreRoot } from '../config/root.store.ts';
import { factoriesAt, nemiaWrites } from '../audit/ledger.store.ts';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { tried } from '../runtime-client.ts';
import type { Args, Spec } from '../command/command.ts';
import type { Command } from '../command/entry.verb.ts';
import { isRefusal, NotFound } from '../refusal/refusal.ts';
import { AGENTS_FOLDER, SKILLS_FOLDER, splitFrontmatter, WorkflowError } from '../step/step.ts';
import { fenceMoved, frontmatterKey } from '../former/former.ts';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { commentTails, rewriteFormer } from './frontmatter.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import { inboxDir } from '../store-files/paths.store.ts';
import { inboxFileText, inboxFileThere, inboxFileWritten, inboxMarkdown } from '../store-files/run-files.store.ts';
import { markdownIn } from './markdown.store.ts';

/**
 * A folder a rewrite covers, and how its files are listed, looked for, read and written, each file by its whole path: an ordinary folder's
 * by `fs` (`folderOf`), the inbox's by the store's files layer (`inboxOf`).
 */
type Place = {
  readonly folder: string;
  readonly files: () => readonly string[];
  readonly there: (file: string) => boolean;
  readonly text: (file: string) => string;
  readonly written: (file: string, text: string) => void;
};

/**
 * What a walk found: the files rewritten (or due, under `--check`), those refused with why, each ` #` tail as `file:line`, and each fence
 * key left at the top level because the file's harness is not known (`fenceMoved`'s `kept`), as `file: key`.
 */
export type Rewritten = {
  readonly check: boolean;
  readonly rewritten: readonly string[];
  readonly refused: readonly { readonly file: string; readonly why: string }[];
  readonly tails: readonly string[];
  readonly kept?: readonly { readonly file: string; readonly key: string }[];
};

/**
 * An ordinary folder, a person's or a factory's: a file is written whole (`writeWhole`) at its own mode, so a read-only file is never
 * writable in between.
 * @param folder The folder.
 */
export const folderOf = (folder: string) =>
  ({
    folder,
    files: () => markdownIn(folder),
    there: (file) => fs.existsSync(file),
    text: (file) => fs.readFileSync(file, 'utf8'),
    written: (file, text) => writeWhole(file, text, { mode: fs.statSync(file).mode & 0o777 }),
  }) satisfies Place;

/** The inbox of the store `home`, whose files the store's files layer opens, each by its path from the inbox. */
const inboxOf = (home: string) => {
  const from = (file: string) => path.relative(inboxDir(home), file);
  return {
    folder: inboxDir(home),
    files: () => inboxMarkdown(home),
    there: (file) => inboxFileThere(home, from(file)),
    text: (file) => inboxFileText(home, from(file)),
    written: (file, text) => inboxFileWritten(home, from(file), text),
  } satisfies Place;
};

/** Whether a folder is there, a link to one followed. */
const isFolder = (dir: string) => fs.existsSync(dir) && fs.statSync(dir).isDirectory();

/**
 * The places a rewrite covers given none, under the store `home`: its workflows and inbox, and each factory's tree and applied base, as
 * `factory/applied/applied.store.ts` lays them out (`treeDir`, `appliedDir`). Only the folders there, and the inbox, which holds no file
 * where it is not.
 * @param home The store's home folder.
 */
export function storePlaces(home: string) {
  const factories = path.join(home, 'factories');
  const named = fs.existsSync(factories)
    ? fs
        .readdirSync(factories, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort()
    : [];
  const kept = named.flatMap((name) => ['tree', 'applied'].map((sub) => path.join(factories, name, sub)));
  const places: Place[] = [
    ...[path.join(home, 'workflows')].filter(isFolder).map(folderOf),
    inboxOf(home),
    ...kept.filter(isFolder).map(folderOf),
  ];
  return places;
}

/** The lines of `text`'s frontmatter, already YAML, that YAML ends at ` #`, as `file:line`; none for a frontmatter that does not read. */
function tailsOf(file: string, text: string) {
  try {
    const { block } = splitFrontmatter(file, text);
    return block === null ? [] : commentTails(block).map((line) => `${file}:${line}`);
  } catch (err) {
    if (isRefusal(err)) return [];
    throw err;
  }
}

/** The places of the folders `args` names, each refused (`NotFound`) where it is no folder; the store's own where it names none. */
function placesOf(args: Args, home: string) {
  const given = Array.isArray(args.folders) ? (args.folders as readonly string[]) : [];
  if (!given.length) return storePlaces(home);
  return given.map((folder) => {
    const dir = path.resolve(folder);
    if (!isFolder(dir))
      throw new NotFound({
        message: `nemia frontmatter rewrite: ${dir} is no folder. Name a folder of markdown files, or none for the store's own: nemia frontmatter rewrite [<folder>...]. Nothing was rewritten.`,
        details: { causes: [{ reason: 'FieldValueNotFound', field: 'folder' }] },
      });
    return folderOf(dir) satisfies Place;
  });
}

/**
 * Whether `file` may be a step or an agent, whose top-level fence keys move into its harness's block: no skill, no README or
 * WORKFLOW.md, nothing under a
 * `skills/` folder, whose frontmatter is the harness's own.
 */
const fenced = (file: string) =>
  !['SKILL.md', 'README.md', 'WORKFLOW.md'].includes(path.basename(file)) && !file.split(path.sep).includes(SKILLS_FOLDER);

/**
 * The harness `file` runs on, for the block its fence moves into: its own `harness:` line, else the agent its `agent:` line names, read
 * beside its folder (`agents/<name>.md`), whose harness is its own line's or the default; an agent's own file with no line runs on the
 * default. Undefined where nothing here says: a step with no `agent:` line, which a factory may hire onto any agent, or one whose agent
 * lives in another place. The agent is looked for and read through `place`, the file's own.
 */
function harnessOfFile(place: Place, file: string, text: string) {
  const own = frontmatterKey(text, 'harness');
  if (own !== undefined) return own;
  if (path.basename(path.dirname(file)) === AGENTS_FOLDER) return DEFAULT_HARNESS;
  const agent = frontmatterKey(text, 'agent');
  const at = agent === undefined ? undefined : path.join(path.dirname(file), '..', AGENTS_FOLDER, `${agent}.md`);
  if (at === undefined || !place.there(at)) return undefined;
  return frontmatterKey(place.text(at), 'harness') ?? DEFAULT_HARNESS;
}

/** Every markdown file of `places`, in their order, with its place: the first's, where two hold it. */
function filesOf(places: readonly Place[]) {
  const files = new Map<string, Place>();
  for (const place of places) for (const file of place.files()) if (!files.has(file)) files.set(file, place);
  return files;
}

/**
 * Each markdown file of `places` rewritten where its frontmatter is former — or only found, under `check` — and read for tails. Every
 * file is listed before one is written.
 * @param places The places whose markdown files are read.
 * @param check Whether only to find the files to rewrite, writing none.
 */
export function rewritePlaces(places: readonly Place[], check: boolean) {
  const rewritten: string[] = [];
  const refused: { file: string; why: string }[] = [];
  const tails: string[] = [];
  const kept: { file: string; key: string }[] = [];
  for (const [file, place] of filesOf(places)) {
    const text = place.text(file);
    try {
      const yaml = rewriteFormer(file, text);
      const moved = fenced(file)
        ? fenceMoved(file, yaml.text, harnessOfFile(place, file, yaml.text))
        : { text: yaml.text, changed: false, kept: [] };
      kept.push(...moved.kept.map((key) => ({ file, key })));
      const written = moved.text;
      const changed = yaml.changed || moved.changed;
      if (changed) {
        if (!check) place.written(file, written);
        rewritten.push(file);
      }
      tails.push(...tailsOf(file, changed ? written : text));
    } catch (err) {
      if (!(err instanceof WorkflowError)) throw err;
      refused.push({ file, why: err.message });
    }
  }
  return { check, rewritten, refused, tails, kept };
}

/**
 * What `nemia frontmatter rewrite` says of a walk: each file rewritten or due, each refused, each tail, each fence key kept, and none of
 * them where none.
 */
export function rewrittenLines({ check, rewritten, refused, tails, kept = [] }: Rewritten) {
  const lines = [
    ...rewritten.map((file) => `${check ? 'due' : 'rewritten'}: ${file}`),
    ...refused.map(({ why }) => `refused: ${why}`),
    ...tails.map(
      (at) =>
        `comment: ${at} — YAML reads what follows " #" as a comment, where the former reader kept it in the value: quote the value to keep it, or leave it`,
    ),
    ...kept.map(
      ({ file, key }) =>
        `kept: ${file} — \`${key}:\` stays at the top level, where it is still read: the file names no \`harness:\` and no agent beside it, so which harness's block takes it is not known here. Add \`harness: <id>\` and rewrite again, or move it by hand into the block of the harness that runs it, \`<harness>: { fence: … }\``,
    ),
  ];
  if (check && rewritten.length) lines.push('a rewrite is due: nemia frontmatter rewrite, with the same folders, writes it');
  return lines.length ? lines : ['every frontmatter is YAML already: nothing to rewrite'];
}

/** The walk's end as the CLI's exit: a refused file as its refusal (2), a rewrite due under `--check` as 1, else what it found. */
const ended = (found: Rewritten) => {
  if (found.refused.length)
    return Effect.fail(new WorkflowError([{ reason: 'FieldValueInvalid', message: rewrittenLines(found).join('\n') }]));
  if (found.check && found.rewritten.length) return Effect.die(Object.assign(new Error(rewrittenLines(found).join('\n')), { exitCode: 1 }));
  return Effect.succeed(found);
};

const USAGE = '[<folder>...] [--check]';

const SPEC: Spec = {
  positionals: [{ key: 'folders', takes: 'many', kind: 'name' }],
  flags: [{ flag: '--check', kind: 'switch', key: 'check' }],
  unknown: (arg) => `nemia frontmatter rewrite does not take ${arg}. It takes folders and --check: nemia frontmatter rewrite ${USAGE}.`,
};

/** `nemia frontmatter rewrite`: the former line form of every frontmatter under the folders given, or the store's, rewritten as YAML. */
export const FRONTMATTER_REWRITE: Command<Rewritten> = {
  name: 'frontmatter rewrite',
  usage: USAGE,
  help: [
    "rewrite as YAML each markdown file's frontmatter still in the former",
    "line form, under the folders given or the store's own. --check: write",
    'nothing, and exit 1 where a rewrite is due',
  ],
  spec: SPEC,
  writes: true,
  class: 'ask',
  asksAlways: true,
  port: READS_DISK,
  only: { side: 'cli', why: 'it rewrites files on the machine nemia runs on, folders a person names among them' },
  handler: (args) =>
    Effect.gen(function* () {
      const home = yield* StoreRoot;
      const places = yield* tried(() => placesOf(args, home));
      const check = args.check === true;
      const factories = check
        ? []
        : factoriesAt(
            home,
            places.map((place) => place.folder),
          );
      const rewrite = tried(() => rewritePlaces(places, check));
      const found = yield* factories.reduce((act, factory) => nemiaWrites(home, factory, act), rewrite);
      return yield* ended(found);
    }),
  print: (found) => rewrittenLines(found),
};
