/**
 * A factory's permission rules read from disk: the `settings.json` in the settings folder (`REPOSITORY_HOLDER`) of its home
 * and of each volume. Each rule comes with where it is held and its file, and each file with which sessions read it
 * (`rulesReadBy`). Only `settings.json`, which a run's worktree and its frozen home carry, never `settings.local.json`.
 */
import path from 'node:path';
import { Schema } from 'effect';
import type { PermissionEffect, RulesHeldIn, RulesReadBy } from 'objects';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { REPOSITORY_HOLDER } from '../skills/read.store.ts';
import { rulesOfSettings, rulesReadBy } from './rules.ts';

/** A volume of the factory as its rules are read: its name, its folder and whether it is shared read-only. */
export type RulesVolume = { readonly name: string; readonly path: string; readonly readOnly: boolean };

/** One settings file read: where it is held, the volume, its path, which sessions read it, and why it did not read. */
export type RulesSource = {
  readonly heldIn: RulesHeldIn;
  readonly volume: string | null;
  readonly file: string;
  readonly readBy: RulesReadBy;
  readonly error: string | null;
};

/** One rule of a settings file, with where its file is held. */
export type FactoryRule = {
  readonly rule: string;
  readonly effect: PermissionEffect;
  readonly heldIn: RulesHeldIn;
  readonly volume: string | null;
  readonly file: string;
};

/** The settings file at `file`, read: its rules, or why it did not read; none where there is no such file. */
function readSettings(file: string, heldIn: RulesHeldIn, volume: string | null) {
  let text: string;
  try {
    text = fileReads.readFileSync(file, 'utf8');
  } catch (error) {
    if (typeof error === 'object' && error !== null && Reflect.get(error, 'code') === 'ENOENT') return undefined;
    return {
      source: {
        heldIn,
        volume,
        file,
        readBy: rulesReadBy(heldIn),
        error: `${file} cannot be read (${String(error)}). Check its permissions.`,
      },
      rules: [],
    };
  }
  let parsed: unknown;
  try {
    parsed = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown))(text);
  } catch {
    return {
      source: { heldIn, volume, file, readBy: rulesReadBy(heldIn), error: `${file} is not JSON. Fix the file, or remove it.` },
      rules: [],
    };
  }
  const read = rulesOfSettings(parsed, file);
  return {
    source: { heldIn, volume, file, readBy: rulesReadBy(heldIn), error: read.error } satisfies RulesSource,
    rules: read.rules.map((one) => ({ ...one, heldIn, volume, file })) satisfies FactoryRule[],
  };
}

/**
 * The rules of the settings files of a factory's home, then of each volume by name: a file that is not there gives no source, one that
 * does not read a source with its error.
 * @param home The factory's home folder, or undefined where it has none.
 * @param volumes The factory's volumes.
 */
export function factoryRulesOf(home: string | undefined, volumes: readonly RulesVolume[]) {
  const reads = [
    ...(home === undefined ? [] : [readSettings(path.join(path.resolve(home), REPOSITORY_HOLDER, 'settings.json'), 'home', null)]),
    ...[...volumes]
      .sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0))
      .map((v) =>
        readSettings(path.join(path.resolve(v.path), REPOSITORY_HOLDER, 'settings.json'), v.readOnly ? 'shared' : 'repository', v.name),
      ),
  ].flatMap((one) => (one === undefined ? [] : [one]));
  return { sources: reads.map((r) => r.source) satisfies RulesSource[], rules: reads.flatMap((r) => r.rules) satisfies FactoryRule[] };
}
