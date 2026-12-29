/**
 * What the declaration of a template version (`spec.upgrade`) adds to an upgrade onto it: the add-ons it picks, the settings it removes
 * (`declaredFor`), and, where it counts on the machine's wall, what a machine that cannot make one lacks (`unwalledNow`).
 */
import { Effect } from 'effect';
import type { Wall } from 'objects';
import { EngineService, tried } from '../../runtime-client.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { TemplateSource } from '../../template/door/templates.model.ts';
import { TemplateDoor } from '../../template/door/templates.store.ts';
import { templateReads } from '../../template/readings.verb.ts';
import { upgradeDeclaredIn } from '../../template/index.ts';
import { wallOf } from '../../wall/read.verb.ts';
import type { Status } from '../applied/applied.store.ts';
import { templateRead } from '../applied/from-catalog.verb.ts';
import type { Factory, FactoryTemplate, TemplateAt } from '../factory.ts';
import { builtinGone, successorOf } from '../applied/successor.verb.ts';
import { addOnHeld, mergeBaseOf } from './index.ts';
import { crossesMajor, upgradeHolds, upgradePicks } from './picked.ts';

/** What the machine lacks to make the wall the version counts on, and the commands that mend it. */
export type Unwalled = Pick<Wall, 'message' | 'fixes'>;

/**
 * The entries of `spec.upgrade` of the template `at` names, the keys it declares removed and whether it counts on the machine's wall:
 * what an upgrade that crosses into its major reads, and a switch onto it for the wall alone.
 * @param at The template asked: its source and its pin.
 */
export const declaredAt = Effect.fn('declaredAt')(function* (at: TemplateAt) {
  const place = yield* templateRead(at);
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  const reads = yield* templateReads();
  return { name: tree.name, ...(yield* tried(() => upgradeDeclaredIn(reads.checked(tree).folder))) };
});

/**
 * What the declaration of the template version an upgrade crosses into adds to it: none for a switch, which the target's name against the
 * status's decides before any render; else the add-ons it
 * picks on the settings the factory held (`upgradePicks`) with the words each was picked by, the names of every entry that holds (what
 * `--detach` may name before the factory has it), the settings it declares removed, and whether it counts on the wall. An add-on the
 * factory has under a former name, or that a declaration names by one (`successorOf`), is one it has. None where the
 * upgrade does not cross into a higher major, which reads no declaration.
 * @param at The template asked: its source and its pin.
 * @param asked The factory, the versions it goes between, its status, and the add-ons the person detaches.
 */
export const declaredFor = Effect.fn('declaredFor')(function* (
  at: TemplateAt,
  asked: {
    factory: Factory & { template: FactoryTemplate };
    from: string | undefined;
    to: string;
    status: Status | undefined;
    detach: readonly string[];
  },
) {
  const { factory, status } = asked;
  if (!crossesMajor(asked.from, asked.to)) return NO_DECLARATION;
  const { name: templateName, listed, removed, countsOnWall } = yield* declaredAt(at);
  if (status?.template !== undefined && mergeBaseOf(status.template, templateName) === 'none') return NO_DECLARATION;
  const entries = listed.map(({ entry }) => entry);
  const held = Object.entries(status?.params ?? factory.settings ?? {}).flatMap(([key, value]) =>
    typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? [{ key, value }] : [],
  );
  const addOns = factory.template.addOns ?? [];
  const now = yield* Effect.forEach(addOns, (one) =>
    successorOf(
      addOnHeld(one),
      entries.map((entry) => entry.name),
    ),
  );
  const former = yield* Effect.filter(entries, ({ name }) =>
    Effect.gen(function* () {
      if (!(yield* builtinGone(name))) return false;
      const called = addOns.map((one) => one.name);
      return (yield* successorOf({ name, major: 0 }, called)) !== undefined;
    }),
  );
  const had = [...[...addOns, ...former].map((one) => one.name), ...now.flatMap((one) => one?.name ?? [])];
  const holding = entries.filter((one) => upgradeHolds(one, held));
  const picks = upgradePicks(entries, held, had, asked.detach).map((name) => {
    const when = holding
      .find((one) => one.name === name)
      ?.whenSetting.map((one) => `${one.key}=${String(one.value)}`)
      .join(', ');
    return { name, when: when ?? '' };
  });
  return { picks, holding: holding.map((one) => one.name), removed, countsOnWall } satisfies Declared;
});

/**
 * What a declaration adds to an upgrade: the add-ons it picks and the words each was picked by, those that hold, what it removes, and
 * whether it counts on the machine's wall.
 */
type Declared = {
  picks: readonly { name: string; when: string }[];
  holding: readonly string[];
  removed: readonly string[];
  countsOnWall: boolean;
};

/** The declaration of an upgrade that reads none. */
const NO_DECLARATION = { picks: [], holding: [], removed: [], countsOnWall: false } satisfies Declared;

/**
 * What an upgrade onto a version that counts on the wall, or a switch onto one whatever the two versions, warns of: what the
 * machine lacks to make one, whether or not a person allowed bare; undefined where it walls its sessions.
 */
export const unwalledNow = Effect.fnUntraced(function* () {
  const { state, message, fixes } = yield* wallOf(yield* EngineService, yield* StoreRoot);
  return state === 'missing' ? ({ message, fixes } satisfies Unwalled) : undefined;
});
