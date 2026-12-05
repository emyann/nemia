/**
 * What an install reads and writes of folders, beneath `install.verb.ts`: the files of a folder with their digests
 * (`filesOf`), the digest of
 * a whole skill folder (`installDigest`), the skill folders a fetched repository holds (`skillFoldersIn`), and one of them staged to be
 * copied into the library (`stagedSkill`), its license beside its SKILL.md. A file's digest is its content's, with `+x` where it is
 * executable; a link is its target's, never what it points at.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { splitFrontmatter } from '../step/step.ts';
import { frontmatterOrNull } from '../frontmatter/frontmatter.ts';
import { installedSkills } from '../library/library.store.ts';
import { yourSkillsDir } from '../yours/yours.ts';
import type { SkillFolder } from './install.ts';

/** The most levels of folders a repository is searched for skills. */
const DEEPEST = 6;

/** Folders no skill is looked for in. */
const SKIPPED = new Set(['.git', 'node_modules']);

/** A file name that holds a license. */
const LICENSE_FILE = /^(licen[cs]e|copying)(\.[a-z]+)?$/i;

/** The sha-256 of `text`, in hex. */
const sha = (text: string | Buffer) => createHash('sha256').update(text).digest('hex');

/**
 * The files of the folder `dir`, at any depth, by their path in it with `/`, each with its digest: its content's, `+x` after it where it is
 * executable, or its target's where it is a link.
 * @param dir The folder.
 */
export function filesOf(dir: string) {
  const files: Record<string, string> = {};
  for (const rel of fs.readdirSync(dir, { recursive: true }) as string[]) {
    const at = path.join(dir, rel);
    const stat = fs.lstatSync(at);
    if (stat.isSymbolicLink()) files[rel.split(path.sep).join('/')] = sha(`link:${fs.readlinkSync(at)}`);
    else if (stat.isFile()) files[rel.split(path.sep).join('/')] = sha(fs.readFileSync(at)) + (stat.mode & 0o111 ? '+x' : '');
  }
  return files;
}

/**
 * The digest of a whole skill folder, from its files' (`filesOf`): it changes with a byte, a path or the executable bit, and not with the
 * order the files are listed in.
 * @param files The folder's files by path, each with its digest.
 */
export const installDigest = (files: Readonly<Record<string, string>>) =>
  sha(
    Object.keys(files)
      .sort()
      .map((file) => `${file}\0${files[file]}\n`)
      .join(''),
  );

/** The string `key` of the frontmatter of the SKILL.md `file`, or null where it has none or the file does not read. */
function keyOf(file: string, key: string) {
  try {
    const { block } = splitFrontmatter(file, fs.readFileSync(file, 'utf8'));
    const value = block === null ? undefined : frontmatterOrNull(block)?.entries.find((entry) => entry.key === key)?.value;
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Each folder of the fetched repository `root` that holds a SKILL.md, by its path from `root` (`''` for `root` itself) and the name its
 * SKILL.md gives, else its folder's name; sorted by path.
 * @param root The folder the repository's tree was written into.
 */
export function skillFoldersIn(root: string) {
  const found: SkillFolder[] = [];
  const walk = (rel: string, depth: number) => {
    const dir = path.join(root, rel);
    const file = path.join(dir, 'SKILL.md');
    if (fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) found.push({ path: rel, name: keyOf(file, 'name') ?? path.basename(dir) });
    if (depth >= DEEPEST) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }))
      if (entry.isDirectory() && !SKIPPED.has(entry.name)) walk(rel === '' ? entry.name : `${rel}/${entry.name}`, depth + 1);
  };
  walk('', 0);
  return found.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** What a staged skill is: its folder, its files and their digest, and its license. */
export type StagedSkill = {
  readonly dir: string;
  readonly files: Record<string, string>;
  readonly digest: string;
  readonly license: { readonly name: string | null; readonly file: string | null };
};

/** The name of the file in `dir` that holds a license, or null. */
const licenseIn = (dir: string) =>
  fs.readdirSync(dir).find((name) => LICENSE_FILE.test(name) && fs.statSync(path.join(dir, name)).isFile()) ?? null;

/**
 * The skill `folder` of the fetched repository `root` copied, whole, into `stage/<name>`: with its license beside its SKILL.md, the
 * repository's own where the skill's folder holds none, so the notice travels with the copy. Its files and their digest are read from the
 * copy, which is what the library then holds.
 * @param root The folder the repository's tree was written into.
 * @param folder The skill's folder in it.
 * @param name The name the skill is installed under.
 * @param stage The folder the copy is made in.
 */
export function stagedSkill(root: string, folder: SkillFolder, name: string, stage: string) {
  const dir = path.join(stage, name);
  fs.mkdirSync(stage, { recursive: true });
  fs.cpSync(path.join(root, folder.path), dir, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (from) => path.basename(from) !== '.git',
  });
  let file = licenseIn(dir);
  if (file === null) {
    const upstream = licenseIn(root);
    if (upstream !== null) {
      fs.copyFileSync(path.join(root, upstream), path.join(dir, upstream));
      file = upstream;
    }
  }
  const files = filesOf(dir);
  return {
    dir,
    files,
    digest: installDigest(files),
    license: { name: keyOf(path.join(dir, 'SKILL.md'), 'license'), file },
  } satisfies StagedSkill;
}

/**
 * What the lock pins of the library's skill `name`, as the board shows it, and whether the folder in the library differs from what was
 * installed; undefined for a skill the lock does not name.
 * @param home The store's root.
 * @param name The skill's name.
 */
export function installedOf(home: string, name: string) {
  const pin = installedSkills(home)[name];
  if (pin === undefined) return undefined;
  const dir = path.join(yourSkillsDir(home), name);
  const edited = !fs.lstatSync(path.join(dir, 'SKILL.md'), { throwIfNoEntry: false }) || installDigest(filesOf(dir)) !== pin.computedHash;
  return {
    source: pin.source,
    sourceType: pin.sourceType,
    url: pin.sourceUrl,
    ref: pin.ref,
    commit: pin.commit,
    path: pin.skillPath,
    license: pin.license,
    digest: pin.computedHash,
    edited,
  };
}
