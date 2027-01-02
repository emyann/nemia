/**
 * A change of a factory's settings judged (`settingsJudged`), whoever asks it: a proposal as it is made and again before it is written,
 * and a write of the whole factory. Each name asked is one its template or a workflow it offers declares, its value of the declared type
 * and listed where the setting lists any (`settingChange`), or a held one taken off; the template renders with the settings as they will
 * be; and every workflow the factory offers that loads with the settings it holds loads with them too. Writes nothing.
 */
import { Effect } from 'effect';
import { settingsMerged, type StatusDetails } from 'objects';
import type { SettingValue } from '../../../contracts/setting-value.contract.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { workflowDirAt } from '../../folder/folder.store.ts';
import { Invalid } from '../../refusal/refusal.ts';
import { listedWords, settingChange, type SettingsDeclared, type SettingsHeld } from '../../setting/setting.ts';
import { WorkflowDoor } from '../../workflows/workflows.store.ts';
import { factoryDraftIn } from '../../workflows/workflows.verb.ts';
import { renderedAt, renderedOrNot, type RenderedAt } from '../applied/rendered.verb.ts';
import type { Unrendered } from '../applied/pins.ts';
import type { KeySettings } from '../apply/template-keys.ts';
import { workedOn, type Factory } from '../factory.ts';
import { instructionResettled } from '../upgrade/index.ts';
import { declarationsOf, offeredDirs, offeredSettings, type Declarations } from './declared.verb.ts';

/** The settings a change names: each its value, or null to take the held one off. */
export type SettingsSent = Readonly<Record<string, SettingValue | null>>;

/** Where a refusal points: the kind of the object written, its name where it has one, and the path of its settings. */
export type SettingsAt = Pick<StatusDetails, 'kind' | 'name'> & { readonly path: string };

/** The refusal of a change of the settings of the factory `name`, at the setting `key` where one is at fault. */
const refused = (
  { path, ...object }: SettingsAt,
  name: string,
  message: string,
  key?: string,
  reason: 'FieldValueNotFound' | 'FieldValueInvalid' | 'FieldValueNotSupported' | 'FieldValueRequired' = 'FieldValueInvalid',
) =>
  new Invalid({
    message: `Factory ${name}: ${message}`,
    details: { ...object, causes: [{ reason, field: key === undefined ? path : `${path}.${key}` }] },
  });

/** Each setting `asked` of `factory` judged by its declaration (`settingChange`), the first refused naming its fix. */
const eachJudged = (factory: Factory, { declared, undeclared }: Declarations, asked: SettingsSent, at: SettingsAt) => {
  const { name, settings: held = {} } = factory;
  for (const [key, value] of Object.entries(asked)) {
    const own = Object.hasOwn(declared, key) ? declared[key] : undefined;
    const change = settingChange(own, value, Object.hasOwn(held, key));
    if (change.kind !== 'refused') continue;
    if (change.reason === 'undeclared')
      return Effect.fail(refused(at, name, `${key} is no setting of it: ${undeclared(key)}.`, key, 'FieldValueNotFound'));
    if (change.reason === 'mistyped')
      return Effect.fail(
        refused(
          at,
          name,
          `${key} is declared as a ${own?.type}, and ${JSON.stringify(value)} is a ${typeof value}: give a ${own?.type}.`,
          key,
        ),
      );
    if (change.reason === 'unlisted')
      return Effect.fail(
        refused(
          at,
          name,
          `${key} takes ${listedWords(own?.oneOf ?? [])}, and ${JSON.stringify(value)} is none of them: give one of those.`,
          key,
          'FieldValueNotSupported',
        ),
      );
    return Effect.fail(
      refused(
        at,
        name,
        `${key} has no default, so its value cannot be taken off: give it a ${own?.type}, or declare a default for it first.`,
        key,
        'FieldValueRequired',
      ),
    );
  }
  return Effect.void;
};

/**
 * The template `template` rendered over the settings `held`, one that neither it nor what is `offered` beside it declares left out, or why
 * it does not render.
 */
const renderWith = (template: NonNullable<Factory['template']>, held: SettingsHeld, offered: SettingsDeclared) =>
  renderedOrNot(renderedAt(template, { sets: [], held, addOns: template.addOns, offered }));

/** What the template read as `read` declares, whether or not it renders; undefined where it does not read at `version`. */
const declaredBy = (read: RenderedAt | Unrendered, version: string) => {
  if (read.version !== version || read.name === undefined) return undefined;
  const settings = 'problems' in read ? read.settings : read;
  return settings && { name: read.name, declared: settings.declared, offered: settings.offered };
};

/**
 * The settings that write the keys `factory`'s template writes, by the key: none where it has no template, or where the template does not
 * read at the version the factory is applied at, so that its settings are known only once it is upgraded.
 * @param home The store's root folder.
 * @param factory The factory, as filed.
 */
export const keySettingsOf = Effect.fn('keySettingsOf')(function* (home: string, factory: Factory) {
  const { template } = factory;
  const none: KeySettings = {};
  if (template === undefined) return none;
  const read = yield* renderWith(template, factory.settings ?? {}, yield* offeredSettings(factory, home));
  return read.version === template.version ? (read.keySettings ?? none) : none;
});

/**
 * Whether the change `asked` of the settings of `factory` changes its instruction, which its template may write from a setting
 * (`instructionResettled`); false where it has no template or would not render, a change its write refuses.
 * @param home The store's root folder.
 * @param factory The factory with the settings it holds now.
 * @param asked The settings the change names, each with its value or null.
 */
export const settingsInstruct = Effect.fn('settingsInstruct')(
  function* (home: string, factory: Factory, asked: SettingsSent) {
    const { template, settings: held = {} } = factory;
    if (template === undefined) return false;
    const offered = yield* offeredSettings(factory, home);
    const now = yield* renderWith(template, held, offered);
    const after = yield* renderWith(template, settingsMerged(held, asked), offered);
    return !('problems' in after) && instructionResettled('problems' in now ? undefined : now.entries, after.entries);
  },
  (judged, home) => Effect.provideService(judged, StoreRoot, home),
);

/**
 * The change `asked` of the settings of `factory`, judged: the settings it holds and those it will, each name asked set or taken off and
 * every other kept; the folder of each workflow it offers; and its template rendered before and after, undefined where it has none or it
 * does not render. Refused `Invalid`, its cause the setting at fault: a name the factory neither holds nor declares, a value of another
 * type, one the setting does not list, a value taken off a declared setting with no default, settings the template does not render with,
 * and settings a workflow that loads now would not load with.
 * @param home The store's root folder.
 * @param factory The factory with the settings it holds now, wired as it will be once written.
 * @param asked The settings the change names, each with its value or null.
 * @param at Where a refusal points.
 */
export const settingsJudged = Effect.fn('settingsJudged')(
  function* (home: string, factory: Factory, asked: SettingsSent, at: SettingsAt) {
    const { name, template } = factory;
    const held: SettingsHeld = factory.settings ?? {};
    const keys = Object.keys(asked);
    const only = keys.length === 1 ? keys[0] : undefined;
    const dirs = yield* offeredDirs(factory, home);

    const offered = yield* offeredSettings(factory, home);
    const now = template === undefined ? undefined : yield* renderWith(template, held, offered);
    const read = template === undefined || now === undefined ? undefined : declaredBy(now, template.version);
    yield* eachJudged(factory, declarationsOf(factory, read, dirs), asked, at);
    const settings: SettingsHeld = settingsMerged(held, asked);

    const after = template === undefined || read === undefined ? undefined : yield* renderWith(template, settings, offered);
    if (after !== undefined && 'problems' in after)
      return yield* Effect.fail(
        refused(at, name, `its template does not render with the settings asked, so give others:\n${after.problems.join('\n')}`, only),
      );

    const { workflows } = yield* WorkflowDoor;
    for (const [workflow, dir] of dirs) {
      const { places, fills } = factoryDraftIn(home, factory, workflow, workedOn(factory)[0]);
      const loads = (values: SettingsHeld) => Effect.result(workflows.read(workflowDirAt(dir), places, { ...fills, settings: values }));
      const then = yield* loads(settings);
      if (then._tag === 'Failure' && (yield* loads(held))._tag === 'Success')
        return yield* Effect.fail(
          refused(
            at,
            name,
            `the workflow ${workflow} would not load with the settings asked, so give others: ${then.failure.message}`,
            only,
          ),
        );
    }
    const before = read === undefined || now === undefined || 'problems' in now ? undefined : now;
    return { settings, held, dirs, before, after };
  },
  (judged, home) => Effect.provideService(judged, StoreRoot, home),
);
