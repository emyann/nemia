/**
 * The add-on that took the name of one a factory holds, or a person typed (`takesOver`), found by reading the add-ons kept where it was:
 * the builtin ones (`successorOf`), or those a catalog lists (`successorAmong`). It is named to a person, and never taken unasked.
 */
import path from 'node:path';
import { Effect } from 'effect';
import type { AddOnHeld } from '../../../contracts/add-on-renames.contract.ts';
import { isRefusal } from '../../refusal/refusal.ts';
import { TemplateSource } from '../../template/door/templates.model.ts';
import { templateNameRefusal } from '../../template/door/templates.ts';
import { BuiltinTemplates, builtinTemplatesIn, TemplateDoor } from '../../template/door/templates.store.ts';
import { addOnRenamesIn, isAddOn } from '../../template/index.ts';
import { templateReads } from '../../template/readings.verb.ts';
import { takesOver } from '../upgrade/index.ts';

/**
 * The first add-on of the folders `places` that declares it was `held`, by its name and version; undefined where none does. One that
 * does not read or pass its check is passed over.
 * @param held The add-on by its former name, and the major it was held at.
 * @param places The folders to read, in order.
 */
export const successorAmong = Effect.fn('successorAmong')(function* (held: AddOnHeld, places: readonly string[]) {
  const door = (yield* TemplateDoor).templates;
  const reads = yield* templateReads();
  for (const place of places) {
    const tree = yield* door.read(TemplateSource.read(place)).pipe(Effect.catchIf(isRefusal, () => Effect.succeed(undefined)));
    if (tree === undefined) continue;
    const { folder, problems, version } = reads.checked(tree);
    if (problems.length || !isAddOn(folder) || typeof version !== 'string') continue;
    if (takesOver(held, { name: tree.name, addOns: addOnRenamesIn(folder).addOns })) return { name: tree.name, version };
  }
  return undefined;
});

/**
 * The builtin add-on that declares it was `held`, by its name, source and version; undefined where none does.
 * @param held The add-on by its former name, and the major it was held at.
 * @param among The names of the builtin add-ons to look in; every one where undefined.
 */
export const successorOf = Effect.fn('successorOf')(function* (held: AddOnHeld, among?: readonly string[]) {
  const folder = path.join(yield* BuiltinTemplates, 'add-ons');
  const names = builtinTemplatesIn(folder).filter((name) => among === undefined || among.includes(name));
  const found = yield* successorAmong(
    held,
    names.map((name) => path.join(folder, name)),
  );
  return found === undefined ? undefined : { ...found, source: found.name };
});

/**
 * Whether `source` names a builtin add-on that is no longer there.
 * @param source The add-on's source, as a factory records it or a person typed it.
 */
export const builtinGone = Effect.fn('builtinGone')(function* (source: string) {
  if (templateNameRefusal(source) !== null) return false;
  return !builtinTemplatesIn(path.join(yield* BuiltinTemplates, 'add-ons')).includes(source);
});
