/**
 * The keys of a factory's Secrets its programs name (`env:` of `programs/<name>/program.yaml`): the one reading of it, which the line a
 * person approves, the awaited list, a removal's answer and the wait of a program all take, so none can name another set. Pure.
 */
import { Option, Schema } from 'effect';
import type { SecretUse } from '../../contracts/secret-awaited.contract.ts';
import { secretRefWritten, secretsNamed } from './reference.ts';

/**
 * Each key of a Secret the programs name, by the program's name, then the variable's.
 * @param programs The programs a factory declares, by name; undefined for none.
 */
export const programUses = (programs: Readonly<Record<string, { readonly env?: unknown }>> | undefined) =>
  Object.entries(programs ?? {})
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .flatMap(([program, { env }]) =>
      secretsNamed(env, secretRefWritten).map(
        ({ name, key, as }) => ({ name, key, by: { kind: 'Program', name: program, as } }) satisfies SecretUse,
      ),
    );

/** A program's spec as text, of which its variables alone are read. */
const SpecText = Schema.fromJsonString(Schema.Struct({ env: Schema.optionalKey(Schema.Unknown) }));

/** What the spec `text` names, nothing where it does not read. */
const specRead = (text: string) => Option.getOrElse(Schema.decodeUnknownOption(SpecText)(text), () => ({}));

/**
 * A line for each key of a Secret the programs name (`programUseLine`), as a person approves it.
 * @param programs Each program's spec as text, in JSON, by its name; one that does not read names none.
 */
export const programLines = (programs: ReadonlyMap<string, string>) =>
  programUses(Object.fromEntries([...programs].map(([name, spec]) => [name, specRead(spec)]))).map(programUseLine);

/**
 * A use a program makes of a key, as a person approves it: `program <name>: secret <name>/<key> as <VARIABLE>`.
 * @param use The use.
 */
const programUseLine = (use: SecretUse) => `program ${use.by.name}: secret ${use.name}/${use.key} as ${use.by.as}`;
