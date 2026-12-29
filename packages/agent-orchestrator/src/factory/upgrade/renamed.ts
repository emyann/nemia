/**
 * How an upgrade follows what an add-on's version declares it renamed, pure: whether an add-on is one the factory holds under a former name
 * (`takesOver`), where it goes among those the factory has (`addOnPlace`), what a program is called now (`programNow`) and which rename a
 * binding does not follow (`bindingBehind`), each typed by `contracts/add-on-renames.contract.ts`; the renames an upgrade follows
 * (`renamesDue`); and the base and the tree with their old names rewritten before they are merged (`sidesRenamed`), so the rename itself
 * conflicts with nothing. Not `--rename`, a person's own name for a workflow block (`applied/renames.ts`).
 */
import type {
  AddOnHeld,
  AddOnPlaceOf,
  AddOnRenames,
  BindingBehind,
  ProgramNow,
  ProgramRename,
  TakesOver,
} from '../../../contracts/add-on-renames.contract.ts';
import { frontmatterValues, withTextAt } from '../../frontmatter/frontmatter.ts';
import type { TreeFile } from './merge.ts';

/** Whether `value` is a map of keys. */
const isMap = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** An add-on a template is rendered with: its name, and what its version declares it renamed. */
export type AddOnRenamed = { readonly name: string; readonly renames: AddOnRenames };

/**
 * Whether `now` is the add-on held as `held`, renamed since.
 * @param held The add-on the factory holds.
 * @param now The add-on as a version has it.
 */
export const takesOver: TakesOver = (held, now) =>
  held.name !== now.name && now.addOns.some((one) => one.from === held.name && one.major > held.major);

/**
 * Where an add-on attached goes among those the factory has.
 * @param now The add-on attached.
 * @param held The add-ons the factory has, in order.
 */
export const addOnPlace: AddOnPlaceOf = (now, held) => {
  const former = held.find((one) => takesOver(one, now));
  const own = held.some((one) => one.name === now.name);
  if (former === undefined) return own ? { kind: 'Own' } : { kind: 'Last' };
  const twice = own || held.some((one) => one.name !== former.name && takesOver(one, now));
  return twice ? { kind: 'Taken', from: former.name } : { kind: 'Renamed', from: former.name };
};

/**
 * What a program of an add-on is called now.
 * @param program The name the factory has it under.
 * @param heldMajor The major of the add-on the factory holds.
 * @param programs The programs the add-on declares it renamed.
 * @public
 */
export const programNow: ProgramNow = (program, heldMajor, programs) =>
  programs.find((one) => one.from === program && one.major > heldMajor)?.to ?? program;

/**
 * The rename a binding does not follow yet: one whose old name it names and not the new one; null where it follows each.
 * @param named The programs the binding names.
 * @param due The renames an upgrade follows.
 */
export const bindingBehind: BindingBehind = (named, due) => due.find((one) => named.includes(one.from) && !named.includes(one.to)) ?? null;

/**
 * An add-on as a factory holds it, by the major of its version.
 * @param addOn The add-on's name and version, as a pin or a lock file gives them.
 */
export const addOnHeld = (addOn: { readonly name: string; readonly version: string }) =>
  ({ name: addOn.name, major: Number.parseInt(addOn.version, 10) || 0 }) satisfies AddOnHeld;

/**
 * The add-on of `held` that `now` is, under its name or a former one; undefined for one the factory does not have.
 * @param held The add-ons the factory has.
 * @param now The add-on rendered.
 */
export const heldBefore = (held: readonly AddOnHeld[], now: AddOnRenamed) =>
  held.find((one) => one.name === now.name) ?? held.find((one) => takesOver(one, { name: now.name, addOns: now.renames.addOns }));

/**
 * The programs renamed since the add-ons `held` that the add-ons `now` declare: what an upgrade between them follows.
 * @param held The add-ons the factory's base was assembled with.
 * @param now The add-ons of the render.
 */
export const renamesDue = (held: readonly AddOnHeld[], now: readonly AddOnRenamed[]) =>
  now.flatMap((one) => {
    const before = heldBefore(held, one);
    if (before === undefined) return [];
    return one.renames.programs.filter((program) => programNow(program.from, before.major, [program]) !== program.from);
  }) satisfies ProgramRename[];

/** A binding file of a tree: a RoleBinding's, or a ClusterRoleBinding's. */
const BINDING = /^(rolebindings\/[^/]+\/rolebinding|clusterrolebindings\/[^/]+\/clusterrolebinding)\.yaml$/;

/** The text of a file's bytes. */
const textOf = (file: TreeFile) => file.bytes.toString('utf8');

/** What a file of YAML or JSON holds; undefined where it does not read. */
function valuesOf(file: TreeFile) {
  try {
    return frontmatterValues(textOf(file));
  } catch {
    return undefined;
  }
}

/**
 * The programs of `factory` that the binding `file` names, each with its place among the subjects: a program of another factory left out,
 * but a ClusterRoleBinding's, whose every subject is pinned to its factory (`pinnedSpec`). None for a file that is no binding or does not
 * read.
 */
function programsBound(factory: string, file: TreeFile) {
  if (!BINDING.test(file.path)) return [];
  const doc = valuesOf(file);
  const subjects: unknown = isMap(doc) && isMap(doc.spec) ? doc.spec.subjects : undefined;
  if (!Array.isArray(subjects)) return [];
  return subjects.flatMap((subject: unknown, at) => {
    if (!isMap(subject) || subject.kind !== 'Program' || typeof subject.name !== 'string') return [];
    const own = file.path.startsWith('cluster') || subject.namespace === undefined || subject.namespace === factory;
    return own ? [{ at, name: subject.name }] : [];
  });
}

/** The binding `file` with each program it names under its new name, once; the same file where it names none renamed. */
function bindingRenamed(factory: string, file: TreeFile, due: readonly ProgramRename[]) {
  const bound = programsBound(factory, file).map((one) => ({ ...one, now: programNow(one.name, 0, due) }));
  const moved = bound.filter((one) => one.now !== one.name);
  if (!moved.length) return file;
  const has = new Set(bound.filter((one) => one.now === one.name).map((one) => one.name));
  const kept: typeof moved = [];
  const dropped: typeof moved = [];
  for (const one of moved) {
    (has.has(one.now) ? dropped : kept).push(one);
    has.add(one.now);
  }
  const at = (one: { readonly at: number }) => ['spec', 'subjects', one.at];
  const text = withTextAt(
    textOf(file),
    kept.map((one) => [[...at(one), 'name'], one.now]),
    dropped.map(at),
  );
  return { ...file, bytes: Buffer.from(text) };
}

/** The programs the wiring `file` (`factory.json`) holds, with the rest of it; undefined where it does not read. */
function wiringOf(file: TreeFile) {
  const wiring = valuesOf(file);
  return isMap(wiring) && isMap(wiring.programs) ? { wiring, programs: wiring.programs } : undefined;
}

/**
 * The renames of `due` that the wiring takes, one answer for every side `files` of the merge: none for programs that became one, whose
 * merge is the render's, nor where a side holds both names, its new one being a program of the person's own, which the merge then says.
 */
function wiringDue(files: readonly TreeFile[], due: readonly ProgramRename[]) {
  const sides = files.flatMap((file) => {
    const held = file.path === 'factory.json' ? wiringOf(file) : undefined;
    return held === undefined ? [] : [held.programs];
  });
  return due.filter(
    (one) =>
      due.every((other) => other === one || other.to !== one.to) &&
      !sides.some((programs) => Object.hasOwn(programs, one.from) && Object.hasOwn(programs, one.to)),
  );
}

/** The wiring `file` with each program of `alone` under its new name, in its place; the same file where it holds none. */
function wiringRenamed(file: TreeFile, alone: readonly ProgramRename[]) {
  const held = wiringOf(file);
  if (held === undefined) return file;
  const { wiring, programs } = held;
  if (!alone.some((one) => Object.hasOwn(programs, one.from))) return file;
  const renamed = Object.fromEntries(Object.entries(programs).map(([name, spec]) => [programNow(name, 0, alone), spec]));
  return { ...file, bytes: Buffer.from(`${JSON.stringify({ ...wiring, programs: renamed }, null, 2)}\n`) };
}

/**
 * The base and the tree of an upgrade with the programs renamed under their new names, before the three-way merge: in each binding's
 * subjects and among the programs of `factory.json`. Which renames
 * apply is decided once for both, and only the names change in a file, so what is left between them is the person's own edits.
 * A file that names no old name, or does not read, is handed back as it is.
 * @param factory The factory's name, whose programs the bindings name.
 * @param base The files of the base.
 * @param ours The files of the factory's tree.
 * @param due The renames the upgrade follows (`renamesDue`).
 */
export function sidesRenamed<F extends TreeFile>(factory: string, base: readonly F[], ours: readonly F[], due: readonly ProgramRename[]) {
  const alone = wiringDue([...base, ...ours], due);
  const side = (files: readonly F[]) =>
    due.length
      ? files.map((file) => ({
          ...file,
          ...(file.path === 'factory.json' ? wiringRenamed(file, alone) : bindingRenamed(factory, file, due)),
        }))
      : files;
  const now = side(ours);
  return { base: side(base), ours: now, rewrites: ours.flatMap((file, i) => (now[i]?.bytes === file.bytes ? [] : [file.path])) };
}

/**
 * Each binding of the tree `files` that names a program the factory has not, a line each: what no run would find until it was refused. A
 * line says the file and the program alone, so one broken before an upgrade reads the same after it (`mergeBreaks`).
 * @param factory The factory's name.
 * @param files The files of the tree.
 * @param programs The names of the programs the tree holds.
 */
export const unheldPrograms = (factory: string, files: readonly TreeFile[], programs: readonly string[]) =>
  files.flatMap((file) =>
    programsBound(factory, file)
      .filter(({ name }) => !programs.includes(name))
      .map(({ name }) => `${file.path} names the program ${name}, which the factory has not: name one it has, or remove the subject.`),
  );
