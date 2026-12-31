/**
 * The packages of the local MCP servers on this machine, one folder a package at a version under the store's tools folder
 * (`<home>/tools/mcp/npm/<hash>`): what the disk holds of one, its programs, the folder beside it an install writes (`.installing`) and the
 * install last filed for it (`.task`). Placing one is a rename, so a package in place is a whole one. The one place that knows the
 * folder; the keeper (`keep.verb.ts`) is its one writer. The lockfile npm writes stays in the folder, and says which dependencies it chose.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Option, Schema } from 'effect';
import type { ServerPackageDisk } from '../../../contracts/server-install.contract.ts';
import { toolsDir } from '../../config/root.store.ts';
import { writeWhole } from '../../whole-file/whole-file.store.ts';
import { packageProgram } from './install.ts';
import type { LocalServer, ServerPackage } from './local.ts';

/** What ends the name of the folder an install writes, and of the file that names the install. */
const STAGED = '.installing';
const TASKED = '.task';

/** What the id of every install's task begins with. */
export const INSTALL_PREFIX = 'server-install.';

/** The cache an install keeps while it runs, inside the one folder it may write: gone once the package is placed. */
const CACHE = '.cache';

const packagesDir = (home: string) => path.join(toolsDir(home), 'mcp', 'npm');

/**
 * A package's name on the disk and in its installs' ids: the start of the digest of its name at its version.
 * @param pkg The package a record names.
 */
export const packageHash = (pkg: ServerPackage) =>
  createHash('sha256').update(`${pkg.identifier}@${pkg.version}`).digest('hex').slice(0, 24);

/**
 * The folder a package is kept in once installed.
 * @param home The store's root.
 * @param hash The package's name on the disk (`packageHash`).
 */
export const packageFolder = (home: string, hash: string) => path.join(packagesDir(home), hash);

/**
 * The id of an install's task: the package's name on the disk and when it was filed.
 * @param hash The package's name on the disk (`packageHash`).
 * @param at When the install is filed, in milliseconds.
 */
export const installId = (hash: string, at: number) => `${INSTALL_PREFIX}${hash}.${at}`;

/**
 * The package and the filing time an install's id says (`installId`), or undefined for any other id.
 * @param id A task's id.
 */
export const installOf = (id: string) => {
  const [, hash, at] = /^server-install\.([0-9a-f]{24})\.(\d{1,15})$/.exec(id) ?? [];
  return hash === undefined || at === undefined ? undefined : { hash, at: Number(at) };
};

const stagingFolder = (home: string, hash: string) => `${packageFolder(home, hash)}${STAGED}`;
const taskFile = (home: string, hash: string) => `${packageFolder(home, hash)}${TASKED}`;

/**
 * What the disk holds of a package.
 * @param home The store's root.
 * @param hash The package's name on the disk.
 */
export const packageDisk = (home: string, hash: string) => {
  if (fs.existsSync(packageFolder(home, hash))) return 'installed' satisfies ServerPackageDisk as ServerPackageDisk;
  return (fs.existsSync(stagingFolder(home, hash)) ? 'staged' : 'none') satisfies ServerPackageDisk as ServerPackageDisk;
};

/**
 * Every package the disk holds anything of, by its name there.
 * @param home The store's root.
 */
export const packagesHeld = (home: string) => {
  try {
    const names = fs.readdirSync(packagesDir(home)).map((name) => path.basename(path.basename(name, STAGED), TASKED));
    return [...new Set(names)];
  } catch {
    return [];
  }
};

/** The install last filed for a package: its task in the engine, and how many were filed since the package was last in place. */
const InstallFiled = Schema.fromJsonString(Schema.Struct({ task: Schema.String, tries: Schema.Number }));

/**
 * The install last filed for a package, or undefined where none was, or its file does not read: another is then filed.
 * @param home The store's root.
 * @param hash The package's name on the disk.
 */
export const installFiled = (home: string, hash: string) => {
  try {
    return Option.getOrUndefined(Schema.decodeUnknownOption(InstallFiled)(fs.readFileSync(taskFile(home, hash), 'utf8')));
  } catch {
    return undefined;
  }
};

/**
 * The folder of an install made empty but for a manifest of its own, so npm installs there and looks in no folder above, and the install
 * written down before it is filed: one that was never filed reads as none.
 * @param home The store's root.
 * @param hash The package's name on the disk.
 * @param filed The install about to be filed.
 */
export const packageStaged = (home: string, hash: string, filed: typeof InstallFiled.Type) => {
  const folder = stagingFolder(home, hash);
  const cache = path.join(folder, CACHE);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(cache, { recursive: true });
  fs.writeFileSync(path.join(folder, 'package.json'), '{ "private": true }\n');
  writeWhole(taskFile(home, hash), `${JSON.stringify(filed)}\n`);
  return { folder, cache };
};

/**
 * A finished install put in place, whole, by one rename.
 * @param home The store's root.
 * @param hash The package's name on the disk.
 */
export const packagePlaced = (home: string, hash: string) => {
  fs.rmSync(path.join(stagingFolder(home, hash), CACHE), { recursive: true, force: true });
  fs.renameSync(stagingFolder(home, hash), packageFolder(home, hash));
  fs.rmSync(taskFile(home, hash), { force: true });
};

/**
 * All the disk holds of a package removed.
 * @param home The store's root.
 * @param hash The package's name on the disk.
 */
export const packageRemoved = (home: string, hash: string) => {
  for (const at of [packageFolder(home, hash), stagingFolder(home, hash), taskFile(home, hash)])
    fs.rmSync(at, { recursive: true, force: true });
};

/** What a package's own manifest says of its programs: one, named as the package, or each by its name. */
const Manifest = Schema.fromJsonString(
  Schema.Struct({ bin: Schema.optionalKey(Schema.Union([Schema.String, Schema.Record(Schema.String, Schema.String)])) }),
);

/** The programs of the package `identifier` installed in `folder`: their names, whether all start one file, and its name with no scope. */
const programsIn = (folder: string, identifier: string) => {
  const unscoped = identifier.slice(identifier.indexOf('/') + 1);
  let bin: string | Readonly<Record<string, string>> | undefined;
  try {
    const text = fs.readFileSync(path.join(folder, 'node_modules', identifier, 'package.json'), 'utf8');
    bin = Option.getOrUndefined(Schema.decodeUnknownOption(Manifest)(text))?.bin;
  } catch {
    bin = undefined;
  }
  const by = typeof bin === 'string' ? { [unscoped]: bin } : (bin ?? {});
  return { programs: Object.keys(by), aliases: new Set(Object.values(by).map((at) => path.normalize(at))).size === 1, unscoped };
};

/**
 * The program an installed local server starts, by its path, or why there is none, as a sentence.
 * @param home The store's root.
 * @param server The server as its record holds it.
 */
export const serverProgram = (home: string, server: LocalServer) => {
  const folder = packageFolder(home, packageHash(server.package));
  const { identifier, version } = server.package;
  const named = programsIn(folder, identifier);
  const chosen = packageProgram({ ...named, asked: server.command ?? null });
  if ('program' in chosen) return { folder, program: path.join(folder, 'node_modules', '.bin', chosen.program) };
  const listed = named.programs.join(', ');
  const words = {
    NoProgram: 'has no program to start: record another package',
    NotThere: `has no program ${server.command}: its programs are ${listed}`,
    Several: `has several programs and none of its own name: give "command", one of ${listed}`,
  } as const;
  return { folder, refused: `${identifier}@${version} ${words[chosen.refused]}.` };
};
