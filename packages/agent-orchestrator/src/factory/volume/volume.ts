/**
 * A factory's volume as a person spells it, and why one cannot be: `nemia apply -f volume.yaml -n <factory>` reads `spec.path` and
 * `spec.readOnly` as the short syntax of docker compose does (`volumeOf`), and refuses a volume no run should mount
 * (`volumeRefusal`); and what a step is filed of a run's volumes (`volumeMounts`). Pure: the command (`volume.verb.ts`) looks at the disk
 * and hands in what it saw.
 */
import path from 'node:path';
import { factoryVolumes, workedOn, type Factory, type Volume } from '../factory.ts';
import { cloneFolder, cloneTarget } from '../clones/clones.ts';
import type { Mount } from '../../record/record.ts';
import { writesNothing, type Fenced } from '../../workflow/index.ts';
import { isRemoteHarness } from '../../harness/harness.ts';
import type { VolumeNameAmong } from '../../../contracts/volume-name.contract.ts';
import type { VolumeSwitched } from '../../../contracts/volume-switch.contract.ts';
import type { DependencyPathsRefusal, PathStays } from '../../../contracts/dependency-skills.contract.ts';

/** How a volume is spelled, for a refusal that names both. */
const SPELLED = '<path|url>:ro to read it, <path|url>:rw to work on it';

/**
 * The volume `spelled` names, resolved from `cwd`: `<path|url>:ro` read-only, `<path|url>:rw` writable, the mark split off the last colon
 * so a path or an scp-like URL (`git@host:o/r.git:rw`) may hold one; a git URL is the folder its clone is kept in under the store `home`
 * (`cloneTarget`, `cloneFolder`), with the URL its `origin`; or why it names none, a string: no mark, a mark that is neither, no path, or a
 * URL `cloneTarget` refuses. The mark is required, as the runtime's mount is marked: a volume left unmarked would be writable, compose's
 * default, without anyone having said so.
 * @param spelled The volume as a person typed it, `<path|url>:ro` or `<path|url>:rw`.
 * @param cwd The folder a relative path is resolved from.
 * @param home The store's root, under whose `clones/` a URL's clone is kept.
 */
export function volumeOf(spelled: string, cwd: string, home: string) {
  const at = spelled.lastIndexOf(':');
  const mark = at < 0 ? undefined : spelled.slice(at + 1);
  const given = at < 0 ? spelled : spelled.slice(0, at);
  const readOnly = mark === 'ro' ? true : mark === 'rw' ? false : undefined;
  if (readOnly === undefined)
    return `${spelled} says no mode: a volume is marked read-only or writable, as compose marks one — ${SPELLED}. Nothing was changed.`;
  if (!given.trim()) return `${spelled} names no folder: give its path before the mark — ${SPELLED}. Nothing was changed.`;
  const target = cloneTarget(given);
  if (target.kind === 'refused') return target.message;
  if (target.kind === 'path') return { path: path.resolve(cwd, given), readOnly };
  return { path: cloneFolder(home, target.folder), readOnly, origin: given };
}

/** Whether `inner` is `outer` or a folder under it. */
const within = (inner: string, outer: string) => {
  const rel = path.relative(outer, inner);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

/**
 * Why `volume` cannot be a volume of `factory`, or undefined: a path that is no directory (`isDirectory` looks), but a clone, made after
 * this judgement; a writable one inside another writable volume of the factory or holding one, which a run works on in a worktree of its
 * own and mounts read-only (a volume of its own path is replaced, and taken); and a read-only one at or inside the store `storeRoot`,
 * whose runs, cards and worktrees no step reads around its doors, but a clone the store keeps for it. A writable one is a repository a run
 * works on in a worktree, as a
 * factory's repositories always were, so the store, which keeps the clones, refuses none; a read-only one inside a repository it works
 * on, or holding the store, a person's home say, is taken. Whether a writable one is a git repository is the place's to say, at the
 * verb.
 * @param factory The factory: its name, said in a refusal, and its volumes.
 * @param volume The volume to mount: its path, whether it is read-only, and the URL it is cloned from, where it is one.
 * @param storeRoot The store's root.
 * @param isDirectory Whether a path is a folder of this machine, as the caller looked.
 */
export function volumeRefusal(
  factory: Pick<Factory, 'name' | 'volumes'>,
  volume: Volume,
  storeRoot: string,
  isDirectory: (at: string) => boolean,
) {
  const at = path.resolve(volume.path);
  const store = path.resolve(storeRoot);
  const clone = volume.origin !== undefined;
  if (!clone && !isDirectory(at))
    return `${at} is no directory: a volume is a folder of this machine, or a git URL Nemia clones. Give the path to one. Nothing was changed.`;
  const reached = workedOn(factory).find((r) => r !== at && (within(at, r) || within(r, at)));
  if (!volume.readOnly && reached !== undefined)
    return `${at} ${within(at, reached) ? 'is inside' : 'holds'} ${reached}, a repository the factory ${factory.name} works on, and a run works in one of them alone, in a worktree of its own: give it read-only — ${at}:ro — or take the other off first (nemia delete volumes/${reached} -n ${factory.name}). Nothing was changed.`;
  if (volume.readOnly && !clone && within(at, store))
    return `${at} is inside Nemia's store, ${store}, whose runs, cards and worktrees a step reaches only through its verbs: mount a folder outside it. Nothing was changed.`;
  return undefined;
}

/**
 * `factory`'s volumes with `volume` among them, replacing one of its path in its place, or last for a new one, so the order its writable
 * ones were given in stays (`workedOn`), and what that one was marked (`was`), null for a new one: each with its name, the one it is named
 * on read for one its file stores none of (`volumesNamed`), and the new one's taken among them (`volumeNameAt`), so the file stores every
 * name and none moves.
 * A switch the added volume does not give (`claudeMd`, `skills`, `dependencySkills`) is the one of its path kept.
 * @param factory The factory: its volumes as its file holds them.
 * @param volume The volume added: its path, whether it is read-only, its origin where it is a clone, and the switches given.
 */
export function withVolume(factory: Pick<Factory, 'volumes'>, volume: Volume) {
  const at = path.resolve(volume.path);
  const volumes = volumesNamed(factory.volumes);
  const before = volumes.find((v) => path.resolve(v.path) === at);
  const was = before?.readOnly ?? null;
  const claudeMd = volume.claudeMd ?? before?.claudeMd;
  const skills = volume.skills ?? before?.skills;
  const dependencySkills = volume.dependencySkills ?? before?.dependencySkills;
  const named = {
    ...volume,
    path: at,
    name: volumeNameAt(factory.volumes, at),
    ...(claudeMd === undefined ? {} : { claudeMd }),
    ...(skills === undefined ? {} : { skills }),
    ...(dependencySkills === undefined ? {} : { dependencySkills }),
  };
  const kept = was === null ? [...volumes, named] : volumes.map((v) => (path.resolve(v.path) === at ? named : v));
  return { volumes: kept.filter((v, i) => kept.findIndex((w) => path.resolve(w.path) === path.resolve(v.path)) === i), was };
}

/**
 * The volumes `step` is filed with, of those its run mounts (`volumes`): each read-only as it was marked, and a writable one writable only
 * where the step's fence writes (`writesNothing`), since a volume widens where a step's writes reach, never what it may do. None for a
 * step on a remote agent, filed no local field. `writable:` never names one: it names a repository of the factory, by its folder's name.
 * Each keeps its switches (`claudeMd`, `skills`) for the filing, which reads them and hands the runtime the path and the mode alone.
 * @param step The step filed: its harness and its fence.
 * @param volumes The volumes its run mounts, or undefined where it mounts none.
 */
export const volumeMounts = (step: Fenced, volumes: readonly Mount[] | undefined) => {
  if (!volumes?.length || isRemoteHarness(step.harness)) return [];
  const unwriting = writesNothing(step);
  return volumes.map((v) => ({
    path: v.path,
    readOnly: v.readOnly || unwriting,
    ...(v.claudeMd === true ? { claudeMd: true as const } : {}),
    ...(v.skills === false ? { skills: false as const } : {}),
  }));
};

/**
 * The name a volume's folder gives it (`volumeNameAmong`'s `base`): the basename of its path as a slug, lowercase letters, digits and
 * dashes, each run of anything else one dash, none at either end; `volume` where nothing of it is left, the root's say.
 * @param at The volume's path.
 */
export const volumeBase = (at: string) =>
  path
    .basename(path.resolve(at))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'volume';

/**
 * `volumes`, each with its name: the one its file stores, kept so a link to it stays, and for each with none, in path order, the first
 * its folder gives it that no volume before it holds (`volumeNameAmong`, among the stored names and those named before it). Answered
 * in the order given.
 * @param volumes The volumes, each with the name its file stores, where it stores one.
 */
export function volumesNamed(volumes: readonly Volume[]) {
  const taken = volumes.flatMap((v) => (v.name === undefined ? [] : [v.name]));
  const given = new Map<string, string>();
  for (const v of [...volumes].filter((v) => v.name === undefined).sort((a, b) => a.path.localeCompare(b.path))) {
    const name = volumeNameAmong(volumeBase(v.path), taken);
    taken.push(name);
    given.set(v.path, name);
  }
  return volumes.map((v) => ({ ...v, name: v.name ?? given.get(v.path) ?? volumeBase(v.path) }));
}

/**
 * The volumes of `factory` as `factoryVolumes` gives them, each with its name: the one its file stores for the first of its path, else
 * the one `volumesNamed` gives it; and its origin, where the first of its path is a clone.
 * @param factory The factory: its volumes as its file holds them.
 */
export function factoryVolumesNamed(factory: Pick<Factory, 'volumes'>) {
  const stored = new Map<string, Volume>();
  for (const v of factory.volumes) {
    const at = path.resolve(v.path);
    if (!stored.has(at)) stored.set(at, v);
  }
  return volumesNamed(
    factoryVolumes(factory).map((v) => {
      const first = stored.get(v.path);
      return {
        ...v,
        ...(first?.name === undefined ? {} : { name: first.name }),
        ...(first?.origin === undefined ? {} : { origin: first.origin }),
        ...(first?.claudeMd === undefined ? {} : { claudeMd: first.claudeMd }),
        ...(first?.skills === undefined ? {} : { skills: first.skills }),
        ...(first?.dependencySkills === undefined ? {} : { dependencySkills: first.dependencySkills }),
      };
    }),
  );
}

/**
 * The volumes of `factory` as a skills lookup reads them (`Places.volumes`): each with its name, its folder and the dependency skill paths
 * it declares; none for no factory.
 * @param factory The factory, by its volumes, or undefined where a run is in none.
 */
export const placedVolumes = (factory: Pick<Factory, 'volumes'> | undefined) =>
  factory === undefined
    ? undefined
    : factoryVolumesNamed(factory).map(({ name, path: at, dependencySkills }) => ({
        name,
        path: at,
        ...(dependencySkills === undefined ? {} : { dependencySkills }),
      }));

/**
 * The volumes of `factory` as its skills library reads them (`volumeSkillsOf`): each with its name, folder, whether it is read-only, its
 * skills switch (absent is on) and its dependency skill paths.
 * @param factory The factory, by its volumes.
 */
export const libraryVolumesOf = (factory: Pick<Factory, 'volumes'>) =>
  factoryVolumesNamed(factory).map(({ name, path: at, readOnly, skills, dependencySkills }) => ({
    name,
    path: at,
    readOnly,
    switchedOn: skills !== false,
    ...(dependencySkills === undefined ? {} : { dependencySkills }),
  }));

/**
 * The name a volume of `path` is stored under at `nemia apply -f volume.yaml -n <factory>`, among `volumes`, the factory's
 * others: its own where one of
 * that path is named already (a second add replaces it, and a link to it stays), else the first its folder gives it that none of them
 * holds, as each is named on read (`volumesNamed`), so none of theirs moves.
 * @param volumes The factory's other volumes, each with the name its file stores, where it stores one.
 * @param at The added volume's path, resolved.
 */
function volumeNameAt(volumes: readonly Volume[], at: string) {
  const named = volumesNamed(volumes);
  const same = named.find((v) => v.path === at);
  if (same !== undefined) return same.name;
  return volumeNameAmong(
    volumeBase(at),
    named.map((v) => v.name),
  );
}

/**
 * The name of a volume with none stored, its folder's `base`, among the names other volumes of its factory hold (`taken`): `base` where
 * none holds it, else the first of `<base>-2`, `<base>-3`, … that none holds. One is free by the count of `taken`'s names, so the loop
 * ends.
 * @param base The name the volume's folder gives it (`volumeBase`).
 * @param taken The names the factory's other volumes hold.
 * @public
 */
export const volumeNameAmong: VolumeNameAmong = (base, taken) => {
  if (!taken.includes(base)) return base;
  for (let n = 2n; ; n++) {
    const name = base + '-' + `${n}`;
    if (!taken.includes(name)) return name;
  }
};

/**
 * What `nemia apply -f volume.yaml -n <factory>` writes of the volume named `name` among `volumes`, as they are named on read
 * (`factoryVolumesNamed`):
 * that volume with each switch `switches` gives set and the other kept (`switched`), or why nothing is written — neither switch given
 * (`unasked`), or no volume of that name (`missing`).
 * @param volumes The factory's volumes, each with its name.
 * @param name The volume's name, as the person gave it.
 * @param switches The switches given, each absent where it is not.
 */
export const volumeSwitched: VolumeSwitched = (volumes, name, switches) => {
  if (switches.claudeMd === undefined && switches.skills === undefined && switches.dependencySkills === undefined)
    return { kind: 'unasked' };
  const was = volumes.find((v) => v.name === name);
  if (was === undefined) return { kind: 'missing' };
  const claudeMd = switches.claudeMd ?? was.claudeMd;
  const skills = switches.skills ?? was.skills;
  const dependencySkills = switches.dependencySkills ?? was.dependencySkills;
  return {
    kind: 'switched',
    volume: {
      name: was.name,
      path: was.path,
      readOnly: was.readOnly,
      ...(was.origin === undefined ? {} : { origin: was.origin }),
      ...(claudeMd === undefined ? {} : { claudeMd }),
      ...(skills === undefined ? {} : { skills }),
      ...(dependencySkills === undefined ? {} : { dependencySkills }),
    },
  };
};

/**
 * Whether the declared path `p` is one a walk may read: relative, written with `/`, and none of its names empty, `.`, `..` or holding
 * `**`.
 * @param p One declared path.
 */
export const pathStays: PathStays = (p) =>
  !p.startsWith('/') &&
  !p.includes('\\') &&
  !p.includes('**') &&
  p !== '' &&
  p !== '.' &&
  p !== '..' &&
  !p.startsWith('./') &&
  !p.startsWith('../') &&
  !p.endsWith('/') &&
  !p.endsWith('/.') &&
  !p.endsWith('/..') &&
  !p.includes('//') &&
  !p.includes('/./') &&
  !p.includes('/../');

/**
 * Whether `paths` gives one path twice.
 * @param paths The declared paths.
 */
const givenTwice = (paths: readonly string[]) => paths.some((p, i) => paths.slice(i + 1).includes(p));

/**
 * Why the paths a volume declares its dependencies' skills under are not ones a walk may read, or undefined where they are: each from
 * the volume's folder, written with `/`, never absolute, with an empty, `.`, `..` or `**` name, or a backslash (`pathStays`); and
 * none given twice (`givenTwice`). Pure: the walk under them is the skills store's.
 * @param paths The declared paths.
 */
export const dependencyPathsRefusal: DependencyPathsRefusal = (paths) => {
  const bad = paths.find((p) => !pathStays(p));
  if (bad !== undefined)
    return `the dependency skills path ${JSON.stringify(bad)} could leave the volume or walk it whole (absolute, with an empty, \`.\`, \`..\` or \`**\` name, or a backslash): write each as a path from the volume's folder, with /, \`*\` within one name: node_modules/*/skills/*.`;
  return givenTwice(paths) ? 'a dependency skills path is given twice: give each once.' : undefined;
};

/**
 * A volume with its name: the one its file stores, or the one `volumesNamed` gives it on read.
 * @public
 */
export type NamedVolume = Volume & { readonly name: string };
