/**
 * The skills group's handlers (`objects`' `Api`): a namespace's skills as objects, each place read itself so a name two places hold is
 * served once, first origin wins, and `?origin=` reads each: the factory's tree (`<tree>/workflows/skills`), the repository
 * (its own skills folder, `repoSkillsDir`, then `workflows/skills`), yours (`librarySkills`) and Nemia's builtin (`BUILTIN_SKILLS`).
 * Its spec is the SKILL.md as a draft, or its body alone where it does not read as one, `status.error` saying why (`skillSpecOf`), and
 * the folder's other text files (`spec.files`, at any depth), left out where it has none.
 *
 * The store's library, in no namespace (`/api/skills`): the person's skills beside the builtins, each with the factories that use it
 * (`librarySkillUsers`) and, on the person's copy of a builtin, whether the builtin changed since (`builtinChanged`). Writes are the
 * person's, at the library alone (`writeGoes`), through `nemia apply`: made, written whole or its `preload:` alone at the
 * `metadata.resourceVersion` it was read at — its `spec.files`, where given, the whole set of the folder's other text files, so one left
 * out is removed and a file that is not text left —, a builtin one copied to the person's (`copyLibrary`, a replace of a builtin copying
 * it first), and one removed unless a factory uses it. A write sent to a namespace is refused, naming its way. `files` lists a skill's
 * files by their path in it.
 */
import path from 'node:path';
import { Effect } from 'effect';
import {
  BUILTIN_SKILLS,
  BUILTIN_WORKFLOW_SKILLS,
  builtinCopies,
  definitionJudged,
  definitionRevisionNow,
  definitionRevisionsNow,
  libraryVolumesOf,
  SkillDoor,
  type SkillDoorShape,
  skillRemoved,
  forgetInstall,
  installedOf,
  catalogsHeld,
  type CatalogHeld,
  librarySkillUsers,
  recordBuiltinCopy,
  SKILLS_INSTALL,
  SKILLS_UPDATE,
  SKILLS_WRITE,
  folderSkillsOf,
  skillCopyCommand,
  skillNamers,
  skillTable,
  skillTextRead,
  volumeSkillsOf,
  type SkillWritten,
} from 'agent-orchestrator';
import { frontmatterKey, SKILLS_FOLDER, skillDraftOf, skillNameRefusal, WorkflowError } from 'agent-orchestrator/workflow';
import { Api, API_VERSION, type DefinitionFiles, Invalid, type Skill, type SkillHeldIn, type SkillSpec, type SkillWrite } from 'objects';
import type { Served } from '../layer.ts';
import { repoLayer } from '../factory/place.ts';
import {
  librarySkills,
  listSkills,
  readAt,
  readsOf,
  repoSkillsDir,
  skillDraftFrom,
  skillSpecOf,
  skillShownAt,
  skillUsers,
  written,
  yourSkillsRead,
  type SkillRow,
} from './skills.ts';
import { queryOf } from '../factory/parts/parts.ts';
import { answered, answeredWriteIn, readerRefused } from '../objects/refused.ts';
import { wantsTable } from '../objects/table.ts';
import { filesUnder, skillFoldersIn, skillTextOf } from '../workflows/builder.ts';
import {
  addsGated,
  listed,
  originIn,
  servedNamed,
  servedOf,
  thereOf,
  namespacedWriteRefused,
  writeGoes,
  writtenAt,
  type Held,
  type Origin,
} from '../definitions/served.ts';
import { readsBounded } from '../objects/answer-bound.ts';

/** What a write sends, said by its refusals. */
const SHAPE =
  '`{ "metadata": { "name"?, "resourceVersion"? }, "spec": { "body", "title"?, "description"?, "tags"?, "examples"?, "preload"?, "files"?: [{ "path", "text" }] } }`, or `{ "metadata": { "resourceVersion" }, "preload": true | false }`';

/** A skill as a place holds it: its folder, and what its SKILL.md reads as (`SkillRead`), or why it does not. */
type Row = Pick<SkillRow, 'dir' | 'entry' | 'error' | 'preload' | 'cost'> & { held?: SkillHeld };

/** Where a volume's or the home's skill is held, and its volume's skills switch: what `volumeSkillsOf` read of it. */
type SkillHeld = { heldIn: SkillHeldIn; volume: string | null; switchedOn: boolean };

/** Where a skill of `origin` with no volume is held: the factory's tree, a repository, the library or Nemia's own. */
const heldOf = (origin: Origin) =>
  ({
    heldIn: origin === 'user' ? 'library' : origin === 'builtin' ? 'builtin' : origin === 'repo' ? 'repository' : 'factory',
    volume: null,
    switchedOn: true,
  }) satisfies SkillHeld;

/**
 * The skills of the factory's tree (`<tree>/workflows/skills`), each held at `origin` — `factory` in a namespace, `builtin` for a
 * template's render — read here; none where the factory has no tree. The one reader of a tree's skills.
 * @param s The request's services, its caller and the place it is answered in.
 * @param origin The origin each skill is held at.
 */
export async function treeSkillsHeld(s: Served, origin: Origin) {
  const tree = s.factory?.tree === undefined ? undefined : path.join(s.factory.tree, 'workflows', SKILLS_FOLDER);
  const names = tree === undefined ? [] : skillFoldersIn(tree);
  const dirs = names.map((name) => path.join(tree ?? '', name));
  const reads = dirs.length ? await readsOf(s, dirs) : {};
  return dirs.map((dir, i) => ({ name: names[i] ?? '', origin, item: { dir, ...readAt(reads, dir) } }));
}

/** The skills the steps and the agents of the request's factory name; none in the default factory. */
const namesGiven = async (s: Served) =>
  s.factory === undefined ? [] : (await s.inRequest(skillNamers(s.home, s.factory.name))).flatMap(({ skills }) => skills);

/**
 * Every skill the namespace holds, at each origin: the factory's home's and its tree's (`treeSkillsHeld`), each volume's own skills and
 * those its dependencies ship (`volumeSkillsOf`, held at `repo`), then yours and Nemia's builtin as the picker lists them
 * (`listSkills`: where an agent of yours finds each name, a link or a SKILL.md that does not read listed with why). A bare name two
 * volumes hold is held once for each, as `<name>@<volume>`, the spelling a step writes for it. The default factory with a `?repo=` reads
 * that repository as its one volume. Of the skills kept in a folder of a repository, it holds those `named` with it (`<folder>:<name>`),
 * under that name.
 * @param s The request's services, its caller and the place it is answered in.
 * @param named The names whose skills named with their folder are held: those the factory's steps and agents give by default, which a
 * list shows; a page asks for its own.
 */
async function heldIn(s: Served, named?: readonly string[]) {
  const tree = s.factory?.tree;
  const repo = repoLayer(s);
  const volumes =
    s.factory !== undefined
      ? libraryVolumesOf(s.factory)
      : repo === undefined
        ? []
        : [{ name: path.basename(path.resolve(repo)), path: repo, readOnly: false, switchedOn: true }];
  const isWorked = (volume: { readonly path: string }) => repo !== undefined && path.resolve(volume.path) === path.resolve(repo);
  const kept = [
    ...volumeSkillsOf(tree === undefined ? undefined : path.join(tree, 'home'), volumes).filter(
      (one, at, all) => all.findIndex((other) => other.name === one.name && other.volume === one.volume) === at,
    ),
    ...folderSkillsOf(named ?? (await namesGiven(s)), [...volumes.filter(isWorked), ...volumes.filter((one) => !isWorked(one))]),
  ];
  const rootsOf = (name: string) => new Set(kept.filter((one) => one.name === name && one.volume !== null).map((one) => one.volume));
  const homed = kept.filter((one) => one.heldIn === 'home');
  const treed = (await treeSkillsHeld(s, 'factory')).filter(({ name }) => !homed.some((one) => one.name === name));
  const places = (await listSkills((dirs) => readsOf(s, dirs), repo, s.home, await s.inRequest(yourSkillsRead(repo, s.home)))).filter(
    (p) => p.from !== 'repo',
  );
  const reads = kept.length
    ? await readsOf(
        s,
        kept.map((one) => one.dir),
      )
    : {};
  const ofVolumes = kept.map((one) => ({
    name: one.heldIn !== 'home' && rootsOf(one.name).size > 1 ? `${one.name}@${one.volume}` : one.name,
    origin: one.heldIn === 'home' ? ('factory' as const) : ('repo' as const),
    item: { dir: one.dir, ...readAt(reads, one.dir), held: { heldIn: one.heldIn, volume: one.volume, switchedOn: one.switchedOn } },
  }));
  return [
    ...ofVolumes.filter(({ item }) => item.held.heldIn === 'home'),
    ...treed,
    ...ofVolumes.filter(({ item }) => item.held.heldIn !== 'home'),
    ...places.flatMap((place) => place.skills.map((row) => ({ name: row.name, origin: place.from, item: row }))),
  ] satisfies Held<Row>[] as Held<Row>[];
}

/**
 * A SKILL.md as the object's spec and why it does not read (`unread`): its draft, or its body alone and the package's words
 * (`skillSpecOf`); nothing read through a link refused, whose refusal the row says; and an empty body where the file cannot be read, with
 * the disk's words. The file's text is its `source`, null where it was not read.
 */
function specOf({ dir, error }: Row, name: string) {
  type Said = { spec: SkillSpec; unread: string | null; source: string | null };
  const read = skillTextOf(dir, error !== null);
  if ('unread' in read) return { spec: { body: '' }, unread: read.unread, source: null } satisfies Said;
  return { ...skillSpecOf(path.join(dir, 'SKILL.md'), name, read.text), source: read.text } satisfies Said;
}

/** The `installed` key of the status of the skill in `dir`, where the library's lock pins it; none for any other skill. */
const installedStatus = (home: string, dir: string, catalogs: readonly CatalogHeld[]) => {
  const installed = path.dirname(dir) === librarySkills(home) ? installedOf(home, path.basename(dir), catalogs) : undefined;
  return installed === undefined ? {} : { installed };
};

/**
 * The objects of the skills `served`, read now: in `namespace` where one is given, each at its revision there; with none for a template's
 * documents.
 * @param s The request's services, its caller and the place it is answered in.
 * @param served The skills to answer, each with its origin and what shadows it.
 * @param namespace The namespace the objects are in, which each revision is read in; none for a template's documents.
 */
export async function skillObjectsOf(s: Served, served: ReturnType<typeof servedOf<Row>>, namespace?: string) {
  const read = served.filter(({ item }) => item.error === null);
  const indexedAs = (name: string, dir: string) => (name.includes(':') ? name : path.basename(dir));
  const revisions = await s.inRequest(definitionRevisionsNow());
  const catalogs = await s.inRequest(catalogsHeld);
  const shown = new Map(
    await Promise.all(
      read.map(
        async ({ name, item: { dir } }) =>
          [dir, await skillShownAt(s, dir, revisions.of('Skill', namespace, indexedAs(name, dir)), namespace)] as const,
      ),
    ),
  );
  const repo = repoLayer(s);
  return s.inRequest(
    Effect.forEach(served, ({ name, origin, shadowedBy, item: row }) =>
      Effect.gen(function* () {
        const { dir, entry, error, preload, cost } = row;
        const version = shown.get(dir)?.version ?? '';
        const files = shown.get(dir)?.files ?? [];
        const { spec: read, unread, source } = specOf(row, name);
        const spec: SkillSpec = files.length > 0 ? { ...read, files } : read;
        const bare = name.split('@')[0] ?? name;
        const usedBy = yield* skillUsers(dir, bare, repo, s.home, s.factory?.tree);
        const held = row.held ?? heldOf(origin);
        const installed = installedStatus(s.home, dir, catalogs);
        const copyHint =
          origin === 'user'
            ? repo === undefined
              ? null
              : skillCopyCommand(dir, repoSkillsDir(repo))
            : origin === 'repo'
              ? skillCopyCommand(dir, librarySkills(s.home))
              : null;
        return {
          apiVersion: API_VERSION,
          kind: 'Skill' as const,
          metadata: {
            name,
            ...(namespace !== undefined && { namespace }),
            creationTimestamp: writtenAt(path.join(dir, 'SKILL.md')),
            resourceVersion: version,
          },
          spec,
          status: {
            origin,
            ...(shadowedBy !== null && { shadowedBy }),
            dir,
            source,
            entry,
            error: error ?? unread,
            preload,
            cost,
            usedBy,
            found: 'found' in row ? ((row as SkillRow).found ?? null) : null,
            copyHint,
            heldIn: held.heldIn,
            volume: held.volume,
            ...installed,
          },
        } satisfies Skill;
      }),
    ),
  );
}

/**
 * Where the namespace finds each skill it could list as a row, by bare name: its home's, its tree's, each volume's, then the library's
 * and Nemia's own (`heldIn`), the first place holding a name winning. Not gated by the factory's list: a library skill is found whether
 * added or not, which a row's put is judged by.
 * @param s The request's services, its caller and the place it is answered in.
 * @param named The names the factory's steps and agents give, whose skills named with their folder are found too.
 */
export async function skillsFoundIn(s: Served, named: readonly string[]) {
  const found = new Map<string, SkillHeld>();
  for (const { name, origin, item } of await heldIn(s, named)) {
    const bare = name.split('@')[0] ?? name;
    if (!found.has(bare)) found.set(bare, item.held ?? heldOf(origin));
  }
  return found;
}

const listPath = (namespace: string) => `GET /api/namespaces/${namespace}/skills`;

/** The namespace the library is read in: the default factory with no repository, whose skills are the person's and the builtins. */
const LIBRARY = 'default';

/**
 * The paths of the files under the skill `name` that `namespace` serves, from the origin asked.
 * @param s The request's services.
 * @param namespace The namespace the request names.
 * @param name The skill's name.
 * @param origin The `?origin=` asked, or undefined for the one the name resolves to.
 */
const pathsOf = async (s: Served, namespace: string, name: string, origin: string | undefined) =>
  filesUnder(
    servedNamed(addsGated(s.home, namespace, 'skills', await heldIn(s, [name])), name, originIn(s, origin), listPath(namespace), 'Skill')
      .item.dir,
  );

/** The library's list, as a refusal names it. */
const LIBRARY_PATH = 'GET /api/skills';

/** The skills the library holds: the person's and the builtins, at each origin. */
const libraryHeld = async (s: Served) =>
  (await heldIn(s, [])).filter((h) => h.origin === 'user' || h.origin === 'builtin') satisfies Held<Row>[];

/**
 * The library's objects of the skills `served`, in no namespace, each with the factories that use it and, on the person's copy of a
 * builtin, whether the builtin changed since the copy (`builtinCopies`).
 */
async function libraryObjectsOf(s: Served, served: ReturnType<typeof servedOf<Row>>) {
  const copies = builtinCopies(s.home);
  const objects = await skillObjectsOf(s, served);
  const users = await s.inRequest(librarySkillUsers(s.home));
  return Promise.all(
    objects.map(async (one) => {
      const name = one.metadata.name;
      const copiedAt = one.status.origin === 'user' ? copies[name] : undefined;
      const builtinNow = copiedAt === undefined ? undefined : await builtinVersion(s, name);
      return {
        ...one,
        status: {
          ...one.status,
          factories: users.get(name) ?? [],
          ...(copiedAt !== undefined && builtinNow !== undefined && { builtinChanged: builtinNow !== copiedAt }),
        },
      };
    }),
  );
}

/** The name the Skill door is asked for a skill by, a branded string the package makes of a folder's name. */
type SkillNamed = Parameters<SkillDoorShape['skills']['there']>[0];

/**
 * The folder of Nemia's builtin skills that holds `name`: its own (`BUILTIN_SKILLS`), else the skills of its builtin workflows
 * (`BUILTIN_WORKFLOW_SKILLS`); its own where neither does, which a read then refuses as it refuses a name Nemia builds in none of.
 */
const builtinFolderOf = (name: string) =>
  [BUILTIN_SKILLS, BUILTIN_WORKFLOW_SKILLS].find((folder) => skillFoldersIn(folder).includes(name)) ?? BUILTIN_SKILLS;

/** The digest of Nemia's builtin skill `name` now, read through the Skill door, or undefined where Nemia builds in none. */
const builtinVersion = async (s: Served, name: string) => {
  const folder = builtinFolderOf(name);
  if (!skillFoldersIn(folder).includes(name)) return undefined;
  const there = await s.inRequest(Effect.flatMap(SkillDoor, (door) => door.skills.there(name as SkillNamed, folder)));
  return there.kind === 'held' ? there.version : undefined;
};

/** The library's skill `name` (from `asked`, where one is), read now. */
async function libraryAt(s: Served, name: string, asked?: Origin) {
  const [one] = await libraryObjectsOf(s, [servedNamed(await libraryHeld(s), name, asked, LIBRARY_PATH, 'Skill')]);
  if (one === undefined) throw new Error(`${name} was served and then not read.`);
  return one satisfies Skill as Skill;
}

/** The builtin skill `name` copied to the person's, its digest at the copy recorded in the lock so a later change of it is flagged. */
async function copied(s: Served, name: string) {
  const version = await builtinVersion(s, name);
  await s.inRequest(SKILLS_WRITE.handler({ from: 'user', copy: name, builtin: builtinFolderOf(name) }));
  if (version !== undefined) recordBuiltinCopy(s.home, name, version);
}

/** The skill `name` the namespace serves (from `asked`, where one is), read now. */
async function skillAt(s: Served, namespace: string, name: string, asked?: Origin) {
  const [one] = await skillObjectsOf(
    s,
    [servedNamed(addsGated(s.home, namespace, 'skills', await heldIn(s, [name])), name, asked, listPath(namespace), 'Skill')],
    namespace,
  );
  if (one === undefined) throw new Error(`${name} was served and then not read.`);
  return one satisfies Skill as Skill;
}

/**
 * A spec as the change the package writes, named `name`: its draft, refused as `skillDraftFrom` refuses it, and its `files` where given,
 * which the package judges.
 */
const draftOf = (spec: SkillSpec, name: string, route: string) => {
  const { files, ...lines } = spec;
  const draft = skillDraftFrom({ ...lines, name }, route, SHAPE);
  if ('reason' in draft) throw readerRefused(draft);
  return { ...draft, ...(files !== undefined && { files }) };
};

const READ_ROUTE = 'POST /api/skills/read';

/**
 * A skill's files read into its spec, as a GET of the same files written to yours answers it, writing nothing: the first file its
 * SKILL.md, read by the package's reader (`skillDraftOf`), named by its `name:`, else by `name`; the files after it the folder's other
 * text files (`spec.files`), left out where none is sent. Refused `Invalid`, naming the file, for a SKILL.md that does not read, and for
 * one that names no skill where `name` is not sent.
 */
function skillReadOf({ name, files }: DefinitionFiles) {
  const [file, ...others] = files;
  if (file === undefined)
    throw new Invalid({
      message: `${READ_ROUTE} reads a skill's SKILL.md: send it first in \`files\`.`,
      details: { causes: [{ reason: 'FieldValueRequired', field: 'payload.files' }] },
    });
  const unread = (err: unknown): never => {
    if (!(err instanceof WorkflowError)) throw err;
    throw new Invalid({
      message: `${READ_ROUTE}: ${file.path} does not read: ${err.message}`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'payload.files' }] },
    });
  };
  let skill: string | undefined;
  try {
    skill = frontmatterKey(file.text, 'name') ?? name;
  } catch (err) {
    return unread(err);
  }
  if (skill === undefined)
    throw new Invalid({
      message: `${READ_ROUTE}: ${file.path} says no name:, and none was sent: write its name: line, or send \`name\`.`,
      details: { causes: [{ reason: 'FieldValueRequired', field: 'payload.name' }] },
    });
  const wrong = skillNameRefusal(skill);
  if (wrong !== undefined)
    throw new Invalid({
      message: `${READ_ROUTE}: ${file.path}: ${wrong}`,
      details: { kind: 'Skill', name: skill, causes: [{ reason: 'FieldValueInvalid', field: 'payload.name' }] },
    });
  let read: ReturnType<typeof skillDraftOf>;
  try {
    read = skillDraftOf(file.path, skill, file.text);
  } catch (err) {
    return unread(err);
  }
  const { name: _name, ...spec } = read;
  const rest = [...others].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { metadata: { name: skill }, spec: rest.length > 0 ? { ...spec, files: rest } : spec };
}

/**
 * The library's skill `name` as a dry write would leave it, worked out from the text it answered: the object a read after it would
 * serve, its files the ones sent, or else those of the folder it is judged against.
 * @param s The request's services.
 * @param name The skill's name.
 * @param wrote What the dry write answered: where it would write, and the SKILL.md as it would be.
 * @param held The folder the skill is held in now, none for a skill made.
 * @param sent The other text files the write sends, none where it sends none.
 * @param copying Whether the write copies a builtin first, which the copy would record as unchanged.
 */
async function libraryPreviewed(
  s: Served,
  name: string,
  wrote: SkillWritten,
  held: string | undefined,
  sent: SkillSpec['files'],
  copying: boolean,
) {
  const file = path.join(wrote.dir, 'SKILL.md');
  const read = skillTextRead(name, file, wrote.text);
  const { spec: base, unread } = skillSpecOf(file, name, wrote.text);
  const files = sent ?? (held === undefined ? [] : (await skillShownAt(s, held)).files);
  const repo = repoLayer(s);
  return {
    apiVersion: API_VERSION,
    kind: 'Skill' as const,
    metadata: { name, creationTimestamp: new Date().toISOString(), resourceVersion: wrote.version },
    spec: files.length > 0 ? { ...base, files } : base,
    status: {
      origin: 'user' as const,
      dir: wrote.dir,
      source: wrote.text,
      entry: read.entry,
      error: read.error ?? unread,
      preload: read.preload,
      cost: read.cost,
      usedBy: await s.inRequest(skillUsers(wrote.dir, name, repo, s.home, s.factory?.tree)),
      found: null,
      copyHint: repo === undefined ? null : skillCopyCommand(wrote.dir, repoSkillsDir(repo)),
      heldIn: 'library' as const,
      volume: null,
      ...installedStatus(s.home, wrote.dir, await s.inRequest(catalogsHeld)),
      factories: (await s.inRequest(librarySkillUsers(s.home))).get(name) ?? [],
      ...(await builtinChangedOf(s, name, copying)),
    },
  } satisfies Skill;
}

/**
 * The `builtinChanged` key of a skill of yours that was copied from a builtin: whether the builtin changed since the copy, as the library's
 * reading says it; none for a skill never copied. A copy made by the write itself is of the builtin as it is now.
 * @param s The request's services.
 * @param name The skill's name.
 * @param copying Whether the write makes the copy.
 */
async function builtinChangedOf(s: Served, name: string, copying: boolean) {
  const now = await builtinVersion(s, name);
  const copiedAt = copying ? now : builtinCopies(s.home)[name];
  return copiedAt === undefined || now === undefined ? {} : { builtinChanged: now !== copiedAt };
}

/**
 * The builtin skill `name` judged for a write over it at `read`, and copied to the person's library first: under `dryRun` only its copy is
 * judged, nothing copied and no digest recorded.
 * @param s The request's services.
 * @param name The skill's name.
 * @param read The `resourceVersion` the write was sent at.
 * @param dryRun Whether to judge only.
 * @returns The version the write is made at: the one sent under `dryRun`, the copy's revision otherwise.
 */
async function builtinReplaced(s: Served, name: string, read: string, dryRun: boolean) {
  await s.inRequest(definitionJudged('Skill', undefined, name, read, 'write'));
  if (dryRun) {
    await s.inRequest(SKILLS_WRITE.handler({ from: 'user', copy: name, builtin: builtinFolderOf(name), dryRun }));
    return read;
  }
  await copied(s, name);
  return String(await s.inRequest(definitionRevisionNow('Skill', undefined, name)));
}

/**
 * The library's skill `name` written over from `payload`, a builtin copied to the user library first, read back. Under `dryRun` every
 * check is made and nothing is written, a builtin not copied nor its digest recorded: the answer is the skill as it would read.
 */
async function libraryReplaced(s: Served, name: string, payload: SkillWrite, dryRun: boolean) {
  const route = `PUT /api/skills/${name}`;
  const there = thereOf(await libraryHeld(s), name);
  if (there === 'none') {
    if (!('spec' in payload))
      throw new Invalid({
        message: `${route} makes a skill from its spec: ${SHAPE}.`,
        details: { kind: 'Skill', name, causes: [{ reason: 'FieldValueRequired', field: 'payload.spec' }] },
      });
    writeGoes({ kind: 'Skill', name }, 'library', 'create', there);
    const made = draftOf(payload.spec, name, route);
    const wrote = await written(s, made, { version: null, dryRun });
    return dryRun ? libraryPreviewed(s, name, wrote, undefined, made.files, false) : libraryAt(s, name, 'user');
  }
  writeGoes({ kind: 'Skill', name }, 'library', 'replace', there);
  const read = payload.metadata.resourceVersion;
  if (read === undefined)
    throw new Invalid({
      message: `${route} takes the resourceVersion the Skill was read at, so a skill changed since is not written over.`,
      details: { kind: 'Skill', name, causes: [{ reason: 'FieldValueRequired', field: 'payload.metadata.resourceVersion' }] },
    });
  if (payload.metadata.name !== undefined && payload.metadata.name !== name)
    throw new Invalid({
      message: `${route}: a skill's name is its folder, and every agent that gives it names it: write a new skill under the new name, and give it in their place.`,
      details: { kind: 'Skill', name, causes: [{ reason: 'FieldValueInvalid', field: 'payload.metadata.name' }] },
    });
  const builtin = there === 'builtin';
  const version = builtin ? await builtinReplaced(s, name, read, dryRun) : read;
  const change = 'spec' in payload ? draftOf(payload.spec, name, route) : { name, preload: payload.preload };
  const wrote = await written(s, change, { version, name, dryRun, ...(builtin && dryRun && { base: builtinFolderOf(name) }) });
  if (!dryRun) return libraryAt(s, name, 'user');
  const held = path.join(builtin ? builtinFolderOf(name) : librarySkills(s.home), name);
  return libraryPreviewed(s, name, wrote, held, 'files' in change ? change.files : undefined, builtin);
}

export const skillsHandlers = readsBounded(Api, 'skills', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      Effect.flatMap(wantsTable, (table) =>
        answeredWriteIn(namespace, async (s) => {
          const { origin, ...page } = query;
          const list = listed(
            'Skill',
            await skillObjectsOf(s, servedOf(addsGated(s.home, namespace, 'skills', await heldIn(s)), originIn(s, origin)), namespace),
            queryOf(page),
          );
          return table ? skillTable(list) : list;
        }),
      ),
    )
    .handle('get', ({ params: { namespace, name }, query }) =>
      answeredWriteIn(namespace, (s) => skillAt(s, namespace, name, originIn(s, query.origin))),
    )
    .handle('create', ({ params: { namespace }, payload }) =>
      answeredWriteIn(namespace, async (s) => {
        const name = payload.metadata.name ?? '';
        namespacedWriteRefused({ kind: 'Skill', name }, namespace, 'create', thereOf(await heldIn(s), name));
      }),
    )
    .handle('replace', ({ params: { namespace, name } }) =>
      answeredWriteIn(namespace, async (s) => {
        namespacedWriteRefused({ kind: 'Skill', name }, namespace, 'replace', thereOf(await heldIn(s), name));
      }),
    )
    .handle('listLibrary', ({ query }) =>
      Effect.flatMap(wantsTable, (table) =>
        answeredWriteIn(LIBRARY, async (s) => {
          const { origin, ...page } = query;
          const list = listed('Skill', await libraryObjectsOf(s, servedOf(await libraryHeld(s), originIn(s, origin))), queryOf(page));
          return table ? skillTable(list) : list;
        }),
      ),
    )
    .handle('getLibrary', ({ params: { name }, query }) => answeredWriteIn(LIBRARY, (s) => libraryAt(s, name, originIn(s, query.origin))))
    .handle('replaceLibrary', ({ params: { name }, payload, query }) =>
      answeredWriteIn(LIBRARY, (s) => libraryReplaced(s, name, payload, query.dryRun === 'All')),
    )
    .handle('deleteLibrary', ({ params: { name }, query }) =>
      answeredWriteIn(LIBRARY, async (s) => {
        const held = await libraryHeld(s);
        const users = (await s.inRequest(librarySkillUsers(s.home))).get(name) ?? [];
        writeGoes({ kind: 'Skill', name }, 'library', 'remove', thereOf(held, name), users);
        const gone = await libraryAt(s, name, 'user');
        await s.inRequest(skillRemoved(librarySkills(s.home), name, query.resourceVersion));
        forgetInstall(s.home, name);
        return gone;
      }),
    )
    .handle('copyLibrary', ({ params: { name } }) =>
      answeredWriteIn(LIBRARY, async (s) => {
        writeGoes({ kind: 'Skill', name }, 'library', 'act', thereOf(await libraryHeld(s), name));
        await copied(s, name);
        return libraryAt(s, name, 'user');
      }),
    )
    .handle('install', ({ payload }) =>
      answeredWriteIn(LIBRARY, async (s) => {
        const answer = await s.inRequest(SKILLS_INSTALL.handler(payload));
        if ('installed' in answer) return answer;
        return libraryAt(s, answer.name, 'user');
      }),
    )
    .handle('update', ({ params: { name }, payload }) =>
      answeredWriteIn(LIBRARY, (s) => s.inRequest(SKILLS_UPDATE.handler({ name, ...payload }))),
    )
    .handle('filesLibrary', ({ params: { name }, query }) =>
      answeredWriteIn(LIBRARY, async (s) => ({
        paths: filesUnder(servedNamed(await libraryHeld(s), name, originIn(s, query.origin), LIBRARY_PATH, 'Skill').item.dir),
      })),
    )
    .handle('read', ({ payload }) => answered(async () => skillReadOf(payload)))
    .handle('files', ({ params: { namespace, name }, query }) =>
      answeredWriteIn(namespace, async (s) => ({ paths: await pathsOf(s, namespace, name, query.origin) })),
    ),
);
