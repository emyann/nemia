/**
 * The template a factory applied, read at the version it applied: the template's own files the factory controller keeps beside the
 * factory's base (`applied-source/<template>/`, `appliedSourceDir`), read as a builtin template is (`templateAt`), and the base's
 * render as a template's render is (`appliedTemplateTree`). Nothing is written. `NotFound` where the factory is none, is made from no
 * template, has no base yet, or has no kept source, naming the line that lets the controller keep it; `Conflict` where the kept source
 * is at another version than the base.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { TemplateFiles } from 'objects';
import { StoreRoot } from '../../config/root.store.ts';
import { FactoryName } from '../../factory/factory.model.ts';
import { FactoryDoor, factoryOrNone } from '../../factory/door/factories.store.ts';
import { appliedDir, appliedSourceDir, entriesIn, treeWiringOf } from '../../factory/applied/applied.store.ts';
import { FACTORY_RULES_FILE } from '../../factory/rules/rules.ts';
import { atRevisions, objectsListed, type ObjectQuery } from '../../object/listed.verb.ts';
import { Conflict, NotFound } from '../../refusal/refusal.ts';
import { programObjectsOf, templateAt, type TemplateTreeRendered } from './template.verb.ts';

/**
 * What a read of the factory `name`'s template needs of the disk: its kept source, its base, and what the base was applied as.
 * @param name The factory's name.
 */
export const appliedOf = Effect.fn('appliedOf')(function* (name: string) {
  const home = yield* StoreRoot;
  const factory = yield* factoryOrNone(name);
  const fix = `GET /api/factories lists the factories`;
  if (factory === undefined)
    return yield* Effect.fail(new NotFound({ message: `There is no factory named ${name}: ${fix}.`, details: { kind: 'Factory', name } }));
  if (factory.template === undefined)
    return yield* Effect.fail(
      new NotFound({
        message: `The factory ${name} was not made from a template, so it has none applied: nemia factory adopt ${name} --template <template> takes it over.`,
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueRequired', field: 'template' }] },
      }),
    );
  const status = yield* (yield* FactoryDoor).status.read(FactoryName.read(name));
  const base = appliedDir(home, name);
  if (typeof status?.version !== 'string' || status.digest === null || status.digest === undefined || !entriesIn(base).length)
    return yield* Effect.fail(
      new NotFound({
        message: `The factory ${name} has no base yet: its template is applied on the next pass of the controller; ask again then.`,
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueNotFound', field: 'template.base' }] },
      }),
    );
  const kept = appliedSourceDir(home, name);
  const named = status.template ?? (fs.existsSync(kept) ? fs.readdirSync(kept)[0] : undefined);
  const source = named === undefined ? undefined : path.join(kept, named);
  if (named === undefined || source === undefined || !fs.existsSync(source))
    return yield* Effect.fail(
      new NotFound({
        message: `The template of ${name}, applied at ${status.version}, is not kept, since the template Nemia reads is at another version: nemia factory upgrade ${name} --to <the version the template is at now>, and the next pass keeps it.`,
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueNotFound', field: 'template.source' }] },
      }),
    );
  return { home, name, template: named, version: status.version, digest: status.digest, params: status.params, source, base };
});

/**
 * What a read of the factory `name`'s template needs of the disk (`appliedOf`) and the `Template` its kept source reads as; `Conflict`
 * where the kept source is at another version than the base, so no read serves one version as the other.
 * @param name The factory's name.
 */
const appliedChecked = Effect.fn('appliedChecked')(function* (name: string) {
  const applied = yield* appliedOf(name);
  const object = yield* templateAt(applied.template, applied.source, yield* atRevisions('Template', applied.home));
  if (object.spec.version !== applied.version)
    return yield* Effect.fail(
      new Conflict({
        message: `The source kept for ${name} is at ${object.spec.version ?? 'no version'}, and its base at ${applied.version}: the next pass of the controller, or nemia factory upgrade ${name} --to <version>, puts them back in step.`,
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'template.version' }] },
      }),
    );
  return { applied, object };
});

/**
 * The template the factory `name` applied as a `Template`, read from the source the controller kept at the version it applied.
 * `NotFound` as `appliedOf` says, `Conflict` where the kept source is at another version than the base.
 * @param name The factory's name.
 */
export const appliedTemplateObject = Effect.fn('appliedTemplateObject')(function* (name: string) {
  return (yield* appliedChecked(name)).object;
});

/**
 * The base of the factory `name` as a template's render, placed as the render of a builtin template is: its wiring, its folder, its
 * digest, and the settings it was rendered with.
 * @param name The factory's name.
 */
export const appliedTemplateTree = Effect.fn('appliedTemplateTree')(function* (name: string) {
  const { applied } = yield* appliedChecked(name);
  const wiring = treeWiringOf(entriesIn(applied.base));
  if (!('wiring' in wiring))
    return yield* Effect.fail(
      new NotFound({
        message: `The base of ${name} holds no wiring that reads: nemia factory upgrade ${name} --to <version> renders it again.`,
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'template.base' }] },
      }),
    );
  return {
    name: applied.template,
    source: applied.source,
    digest: applied.digest,
    dir: applied.base,
    workflows: [...wiring.wiring.workflows],
    hires: { ...wiring.wiring.hires },
    programs: { ...wiring.wiring.programs },
    settings: applied.params,
  } satisfies TemplateTreeRendered & { settings: typeof applied.params };
});

/**
 * A page of the programs the factory `name`'s applied template declares, as a `ProgramList`.
 * @param name The factory's name.
 * @param query The list's query: its limit, its continue token and its label selectors.
 */
export const appliedTemplatePrograms = Effect.fn('appliedTemplatePrograms')(function* (name: string, query: ObjectQuery) {
  return yield* objectsListed('Program', programObjectsOf(yield* appliedTemplateTree(name)), query, 'program');
});

/**
 * The program `program` of the factory `name`'s applied template; `NotFound` where it declares none of that name.
 * @param name The factory's name.
 * @param program The program's name.
 */
export const appliedTemplateProgram = Effect.fn('appliedTemplateProgram')(function* (name: string, program: string) {
  const found = programObjectsOf(yield* appliedTemplateTree(name)).find((one) => one.metadata.name === program);
  if (found === undefined)
    return yield* Effect.fail(
      new NotFound({
        message: `The template of ${name} declares no program named ${program}: GET /api/factories/${name}/template/programs lists them.`,
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueNotFound', field: `template.programs[${program}]` }] },
      }),
    );
  return found;
});

/**
 * Every file of the template the factory `name` applied, at the version it applied, in base64, and the text of the rules its base holds.
 * @param name The factory's name.
 */
export const appliedTemplateFiles = Effect.fn('appliedTemplateFiles')(function* (name: string) {
  const { applied } = yield* appliedChecked(name);
  const rules = entriesIn(applied.base).find((entry) => entry.path === FACTORY_RULES_FILE);
  return {
    name: applied.template,
    version: applied.version,
    files: entriesIn(applied.source).map((entry) => ({
      path: entry.path,
      mode: entry.mode ?? 0o644,
      content: entry.bytes.toString('base64'),
    })),
    ...(rules === undefined ? {} : { rules: rules.bytes.toString('utf8') }),
  } satisfies TemplateFiles;
});
