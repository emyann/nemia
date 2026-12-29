/**
 * Who reads each setting of a factory (`readersOf`): from what of each part of it is filled with settings, the names its expressions
 * read, and from what a program says it reads as it runs, the names themselves.
 * A part whose expressions do not parse reads none that are known, and is named with why. Pure.
 */
import type { SettingReader, SettingsUnread } from 'objects';
import { expressionsIn } from '../../setting/setting.ts';

/**
 * A part of a factory that may read settings: who it is, the file it is written in, what of it is filled, read when asked, and the
 * settings it names to read as it runs.
 */
export type ReadingPart = {
  readonly reader: SettingReader;
  readonly file: string;
  readonly filled: () => unknown;
  readonly names?: readonly string[];
};

/** The names each expression in each string of `value`, at any depth, reads. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function namesWithin(value: unknown): readonly string[] {
  if (typeof value === 'string') return expressionsIn(value).map(({ name }) => name);
  if (value === null || typeof value !== 'object') return [];
  return Object.values(value).flatMap(namesWithin);
}

/**
 * The readers of each setting, by its name, each reader once and in the order of `parts`; and the files of the parts that could not be
 * read, each with why.
 * @param parts The parts of the factory that may read settings.
 */
export function readersOf(parts: readonly ReadingPart[]) {
  const readers = new Map<string, SettingReader[]>();
  const unread: SettingsUnread[] = [];
  for (const { reader, file, filled, names = [] } of parts) {
    try {
      for (const name of new Set([...namesWithin(filled()), ...names])) readers.set(name, [...(readers.get(name) ?? []), reader]);
    } catch (err) {
      unread.push({ file, message: err instanceof Error ? err.message : String(err) });
    }
  }
  return { readers: readers as ReadonlyMap<string, readonly SettingReader[]>, unread };
}
