/**
 * What a template declares of its settings, read through the Template door (`declaredAt`), and the `--set` words a factory's first
 * writable volume gives them (`originSetsAt`), which `factory add --template`, an applied Volume and a factory's commands read alike. A
 * verb beneath them, which imports none: it reads the template's stores, which no store file of the factory's may.
 */
import { Effect } from 'effect';
import { tried } from '../../runtime-client.ts';
import type { TemplateAt, Volume } from '../factory.ts';
import { templateRead } from './from-catalog.verb.ts';
import { originHostOf, originParams } from '../volume/origin-params.ts';
import { openedTree } from '../../template/template.store.ts';
import { templateReads } from '../../template/readings.verb.ts';
import { TemplateSource } from '../../template/door/templates.model.ts';
import { TemplateDoor } from '../../template/door/templates.store.ts';
import { declaredSettings, startingAddOnsIn } from '../../template/index.ts';
import type { StartingOrigin } from '../../template/index.ts';

/**
 * The settings the template at `template` declares, its manifest's and its workflows' pages', by name, read through the Template door as
 * `renderedAt` reads it; none where it
 * does not open without a problem, whose render then says why.
 * @param template The template: its source, a path or a builtin's name, and, taken from a catalog, its pin.
 */
export const declaredAt = Effect.fn('declaredAt')(function* (template: TemplateAt) {
  const place = yield* templateRead(template);
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  const reads = yield* templateReads();
  const read = openedTree(place, yield* tried(() => reads.checked(tree)));
  if (read.problems.length) return {};
  return declaredSettings(read.folder, read.text);
});

/**
 * The add-ons the template at `template` starts a factory with (`spec.addOns`), in order, read as `declaredAt` reads; none where it
 * does not open without a problem.
 * @param template The template: its source, a path or a builtin's name, and, taken from a catalog, its pin.
 */
export const startingAt = Effect.fn('startingAt')(function* (template: TemplateAt) {
  const place = yield* templateRead(template);
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  const reads = yield* templateReads();
  const read = openedTree(place, yield* tried(() => reads.checked(tree)));
  return read.problems.length ? [] : startingAddOnsIn(read.folder).map(({ entry }) => entry);
});

/**
 * The `--set` words the first writable one of `volumes` gives the template at `template` (`originParams`), before any a person gives.
 * @param template The template the factory is made from.
 * @param volumes The volumes the factory is given, in order.
 */
export const originSetsAt = Effect.fn('originSetsAt')(function* (template: TemplateAt, volumes: readonly Volume[]) {
  if (volumes.every((v) => v.readOnly)) return [];
  const declared = yield* declaredAt(template).pipe(Effect.orElseSucceed(() => ({})));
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
