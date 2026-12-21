/**
 * What a template declares of its settings, read through the Template door (`declaredAt`), and the `--set` words a factory's first
 * writable volume gives them (`originSetsAt`), which `factory add --template`, an applied Volume and a factory's commands read alike. A
 * verb beneath them, which imports none: it reads the template's stores, which no store file of the factory's may.
 */
import { Effect } from 'effect';
import { tried } from '../../runtime-client.ts';
import type { Volume } from '../factory.ts';
import { originHostOf, originParams } from '../volume/origin-params.ts';
import { openedTree, packageSkillNames } from '../../template/template.store.ts';
import { TemplateSource } from '../../template/door/templates.model.ts';
import { TemplateDoor, templatePlace } from '../../template/door/templates.store.ts';
import { declaredSettings } from '../../template/index.ts';
import type { StartingOrigin } from '../../template/starting.ts';

/**
 * The settings the template at `source` declares, its manifest's and its workflows' pages', by name, read through the Template door as
 * `renderedAt` reads it; none where it
 * does not open without a problem, whose render then says why.
 * @param source The template, a folder or an archive by its whole path or a builtin template's name.
 */
export const declaredAt = Effect.fn('declaredAt')(function* (source: string) {
  const place = yield* templatePlace(source);
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  const read = yield* tried(() => openedTree(place, tree, packageSkillNames()));
  if (read.problems.length) return {};
  return declaredSettings(read.folder, read.text);
});

/**
 * The `--set` words the first writable one of `volumes` gives the template at `source` (`originParams`), before any a person gives.
 * @param source The template the factory is made from.
 * @param volumes The volumes the factory is given, in order.
 */
export const originSetsAt = Effect.fn('originSetsAt')(function* (source: string, volumes: readonly Volume[]) {
  if (volumes.every((v) => v.readOnly)) return [];
  const declared = yield* declaredAt(source).pipe(Effect.orElseSucceed(() => ({})));
  return originParams(declared, { firstWritable: true, ...firstOriginOf(volumes) });
});

/**
 * The origin a factory with `volumes` is made on: the host its first writable volume was cloned from, absent where it has none, or
 * that volume was given by its path. What a `whenOrigin` setting and a starting add-on's condition read alike.
 * @param volumes The volumes the factory is given, in order.
 */
export const firstOriginOf = (volumes: readonly Volume[]) => {
  const host = originHostOf(volumes.find((v) => !v.readOnly)?.origin);
  return (host === undefined ? {} : { originHost: host }) satisfies StartingOrigin;
};
