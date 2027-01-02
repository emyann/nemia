/**
 * A factory's template rendered with its settings: the files of a tree, or why there are none (`renderedAt`), and the digest of what a base
 * held when its status was written (`recordedDigest`). Every render goes through here, so one is kept by all it was made from
 * (`templateReads`) and made again only where a file, an add-on's pin or a setting changed.
 */
import { Cause, Effect } from 'effect';
import { tried } from '../../runtime-client.ts';
import { settingsWriting, type KeySettings } from '../apply/template-keys.ts';
import type { FactoryAddOn, TemplateAt } from '../factory.ts';
import { problemLine, type OpenTemplate } from '../../template/template.store.ts';
import { templateReads, type TemplateReads } from '../../template/readings.verb.ts';
import { assembledFrom, treesKey, treesRead } from './add-ons.verb.ts';
import { loadRefusals } from './loads.ts';
import type { Unrendered } from './pins.ts';
import { LOCK_FILE, lockedDigestIn, lockText, settingsFollowed, type SettingsGaveWay } from './packages.ts';
import { acceptedInto } from './accepted-wiring.store.ts';
import {
  addOnRenamesIn,
  declaredSettings,
  listensUnheld,
  upgradeDeclaredIn,
  type FactorySpec,
  type TemplateSetting,
} from '../../template/index.ts';
import { templateDigestOf, treeWiringOf, type Entry, type Status } from './applied.store.ts';
import { stepFiles } from '../../folder/folder.ts';
import { homeFilesRefused } from '../home/home.ts';
import { BUILTIN_STEPS, BUILTIN_WORKFLOW_NAMES } from '../../folder/folder.store.ts';
import { overlaid, renderFactory, resolveSettings, settingWords, type Settings } from './index.ts';
import type { SettingsDeclared } from '../../setting/setting.ts';
import type { AddOnRenamed } from '../upgrade/index.ts';

/**
 * A template rendered with a factory's settings: its name (its tree's, which the lint holds equal to its manifest's), its version, the
 * settings it rendered with, the files of a tree, each with its bytes, the template's own files as the door read them (`source`, each at
 * `<name>/<path>`), the settings held that neither it nor `offered` declares, dropped (none where nothing was held), every setting it and
 * its add-ons declare (`declared`) and those the workflows offered beside it do (`offered`, as asked), the agent its wiring hires into
 * each `<workflow>/<step>`, the closeout fields its version says it removes (`spec.upgrade.removedOutputs`), and what each of its add-ons
 * says it renamed (`spec.upgrade.renames`), with the settings held that gave way to others (`gaveWay`), and the settings that write the
 * factory's own keys (`settingsWriting`).
 */
export type RenderedAt = {
  name: string;
  version: string;
  digest: string;
  params: Readonly<Settings>;
  entries: readonly Entry[];
  source: readonly Entry[];
  dropped: readonly string[];
  declared: Readonly<Record<string, TemplateSetting>>;
  offered: Readonly<SettingsDeclared>;
  hires: Readonly<Record<string, string>>;
  removedOutputs: readonly string[];
  renames: readonly AddOnRenamed[];
  gaveWay: SettingsGaveWay;
  keySettings: KeySettings;
};

/**
 * What a template is rendered with: the `--set` words, each `<key>=<value>`; a factory's own settings they go over, where it is given
 * (`held`), and the add-ons it has (`was`), from which a setting that gave way is followed; the add-ons assembled with it; and the
 * settings the workflows the factory offers beside the template's own declare (`offeredSettings`), which it may hold too.
 */
type RenderWith = {
  readonly sets: readonly string[];
  readonly held?: Settings;
  readonly was?: readonly FactoryAddOn[] | undefined;
  readonly addOns?: readonly FactoryAddOn[] | undefined;
  readonly offered: SettingsDeclared;
};

/**
 * The `--set` words that give `params`, each `<key>=<value>`.
 * @param params The factory's settings, by name.
 */
export const setsOf = (params: Settings) => Object.entries(params).map(([key, value]) => `${key}=${String(value)}`) satisfies string[];

/**
 * The template `template`: at its `source`, a folder or an archive by its whole path or the name of a builtin template
 * (`templatePlace`), or, taken from a catalog, in its repository at its commit (`templateRead`), read
 * through the Template door and rendered with `sets`, each `<key>=<value>`, over `held` where it is given — a factory's own settings,
 * those the template or a workflow of `offered` declares kept and the others dropped (`overlaid`) — its files read off its tree; or why
 * it is not: its problems (`nemia template lint`), a setting refused (`resolveSettings`) and what the render refuses (`renderFactory`),
 * every one a line, with the template's version where it was read. With `addOns`, or for a template taken from a catalog, the template
 * and they are assembled first (`assembledFrom`), and the files hold the lock file that says so, and a workflow of the result that does not
 * load is a problem too (`loadRefusals`), as is, of every template, a program that listens to a workflow or a step the whole has not
 * (`unheardOf`). The files are read each time; what was made of them is kept by all it was made from
 * (`templateReads`), and handed to many readers, so none writes it. Nothing is written. Refused as `templatePlace` refuses a name, and as
 * the door refuses a read.
 */
export const renderedAt = Effect.fn('renderedAt')(function* (template: TemplateAt, asked: RenderWith) {
  const { addOns = [], sets, held, was, offered } = asked;
  const { source, from, accepts } = template;
  const reads = yield* templateReads();
  const trees = yield* treesRead(template, addOns);
  const read = treesKey(trees);
  const key = read && [source, from, accepts, ...read, sets, held, was, offered];
  return yield* reads.rendered(key, renderMade(template, asked, addOns, trees, reads));
});

/** The render of the trees `trees` read of `template` and `addOns`, made (`renderedAt`), the thread given up between its stages. */
const renderMade = Effect.fnUntraced(function* (
  template: TemplateAt,
  asked: RenderWith,
  addOns: readonly FactoryAddOn[],
  trees: Effect.Success<ReturnType<typeof treesRead>>,
  reads: TemplateReads,
) {
  const read = yield* assembledFrom(template, addOns, trees, reads);
  if ('problems' in read) return read satisfies RenderedAt | Unrendered;
  yield* Effect.yieldNow;
  const renames = yield* tried(() =>
    trees.pins.flatMap(({ pin, tree }) =>
      tree === undefined ? [] : [{ name: pin.name, renames: addOnRenamesIn(reads.checked(tree).folder) }],
    ),
  );
  const { settings: held, gaveWay } = settingsFollowed(asked.held ?? {}, asked.was, renames);
  const followed = { ...asked, ...(asked.held === undefined ? {} : { held }) };
  const rendered = yield* tried(() => renderOpened(read.opened, read.digest, followed));
  if ('problems' in rendered) return rendered satisfies RenderedAt | Unrendered;
  const unheard = unheardOf(rendered.entries);
  if (unheard.length) return refusedWhole(rendered, unheard) satisfies RenderedAt | Unrendered;
  if (!addOns.length && template.from === undefined) return acceptedInto(rendered, template.accepts) satisfies RenderedAt | Unrendered;
  yield* Effect.yieldNow;
  const problems = loadRefusals(rendered.entries, rendered.hires, rendered.params);
  if (problems.length) return refusedWhole(rendered, problems) satisfies RenderedAt | Unrendered;
  const { source, from } = template;
  const lock = lockText(
    { name: rendered.name, source, version: rendered.version, digest: read.digest, ...(from === undefined ? {} : { from }) },
    addOns,
  );
  const entries = [...rendered.entries, { path: LOCK_FILE, bytes: Buffer.from(lock) }];
  return acceptedInto({ ...rendered, entries, renames, gaveWay }, template.accepts) satisfies RenderedAt | Unrendered;
});

/**
 * The digest of what `base` held when the status `last` was written, judged by the packages as they are now: the template at `source`
 * rendered with the settings and the add-ons `last` recorded, one nothing declares any longer left out. Where they no longer render, an
 * add-on's old version gone from its place, the base's own digest where its lock file names the template `now` was rendered from, so the
 * template did not change under it; else none.
 * @param template The template's source, as the factory records it, and its pin where a catalog's.
 * @param last The status, by the settings and the add-ons it recorded.
 * @param base The files of the base.
 * @param now The factory as it is to be, rendered.
 */
export const recordedDigest = Effect.fn('recordedDigest')(function* (
  template: TemplateAt,
  last: Pick<Status, 'params' | 'addOns' | 'accepts'>,
  base: readonly Entry[],
  now: RenderedAt,
) {
  const at = { source: template.source, from: template.from, accepts: last.accepts } satisfies TemplateAt;
  const read = yield* renderedOrNot(renderedAt(at, { sets: [], held: last.params, addOns: last.addOns, offered: now.offered }));
  if (!('problems' in read)) return templateDigestOf(read.entries);
  const locked = lockedDigestIn(base.find((entry) => entry.path === LOCK_FILE)?.bytes.toString('utf8'));
  return locked === now.digest ? templateDigestOf(base) : undefined;
});

/** The render `rendered` refused for what it is whole, `problems`, a line each. */
const refusedWhole = ({ version, name, declared, offered, keySettings }: RenderedAt, problems: string[]) =>
  ({ problems, version, name, settings: { declared, offered }, keySettings }) satisfies Unrendered;

/**
 * `read` as a write gives it to a factory: refused where it would add to the factory's home a file nobody owns (`homeFilesRefused`). A file
 * the factory holds already is no refusal: it is shown on its `HomeOwned` condition.
 * @param read The template rendered, or why it is not.
 * @param held Every path the factory holds already, in its tree and its base; none for a factory made.
 */
export const homeJudged = (read: RenderedAt | Unrendered, held: readonly string[]) => {
  if ('problems' in read) return read;
  const problems = homeFilesRefused(
    read.entries.map((entry) => entry.path),
    held,
  );
  return (problems.length ? refusedWhole(read, problems) : read) satisfies RenderedAt | Unrendered as RenderedAt | Unrendered;
};

/**
 * Why the programs of the tree `files` listen to a workflow or a step its factory has not, a line each (`listensUnheld`): its workflows
 * are those its wiring lists, and their steps the tree's and the builtin workflows'. None where its wiring does not read.
 * @param files The files of a tree or a render.
 */
export function unheardOf(files: readonly Entry[]) {
  const read = treeWiringOf(files);
  if (!('wiring' in read)) return [];
  const steps = files.flatMap(({ path: at }) => {
    const [, workflow, file] = /^workflows\/([^/]+)\/([^/]+)$/.exec(at) ?? [];
    return workflow === undefined || file === undefined
      ? []
      : stepFiles([file]).map((step) => ({ workflow, name: step.slice(0, -'.md'.length) }));
  });
  return listensUnheld(read.wiring.programs ?? {}, read.wiring.workflows, [...steps, ...BUILTIN_STEPS]);
}

/** The template opened as `read`, rendered with what is asked, or why it is not (`renderedAt`). */
function renderOpened(read: OpenTemplate, digest: string, { sets: given, held, offered }: RenderWith) {
  if (read.problems.length)
    return { problems: read.problems.map(problemLine), name: read.name } satisfies RenderedAt | Unrendered as RenderedAt | Unrendered;
  const spec = (read.folder.documents.get('nemia.yaml') as { spec: FactorySpec }).spec;
  const declared = declaredSettings(read.folder, read.text);
  const { sets, dropped } = held === undefined ? { sets: given, dropped: [] } : overlaid(declared, held, given, offered);
  const { settings: params, refusals } = resolveSettings(declared, sets, offered, upgradeDeclaredIn(read.folder).removed);
  const keySettings = settingsWriting(spec);
  const unrendered = { version: spec.version, name: read.name, settings: { declared, offered }, keySettings };
  if (refusals.length)
    return { problems: refusals.map(settingWords), ...unrendered, settingsRefused: refusals } satisfies RenderedAt | Unrendered as
      | RenderedAt
      | Unrendered;
  const rendered = renderFactory(read, params, BUILTIN_WORKFLOW_NAMES);
  if (rendered.refusals.length)
    return { problems: rendered.refusals, ...unrendered } satisfies RenderedAt | Unrendered as RenderedAt | Unrendered;
  const entries: Entry[] = [
    ...rendered.files.map((file) => ({ path: file.path, bytes: Buffer.from(file.text) })),
    ...rendered.copies.map((copy) => {
      const from = read.file(copy.from);
      return { path: copy.path, bytes: Buffer.from(from.bytes), mode: from.mode };
    }),
  ];
  const source: Entry[] = read.files.map((file) => ({
    path: `${read.name}/${file.path}`,
    bytes: Buffer.from(file.bytes),
    mode: file.mode,
  }));
  const { hires } = rendered.wiring;
  const removedOutputs = spec.upgrade?.removedOutputs ?? [];
  const settings = { params, dropped, declared, offered };
  return {
    name: read.name,
    version: spec.version,
    digest,
    ...settings,
    entries,
    source,
    hires,
    removedOutputs,
    renames: [],
    gaveWay: [],
    keySettings,
  } satisfies RenderedAt | Unrendered as RenderedAt | Unrendered;
}

/**
 * Why the workflows of the template `read` do not load, or its programs listen to a workflow or a step it has not, each setting at its
 * default, a line each (`loadRefusals`, `unheardOf`): none where they do, and
 * none where a setting has no default, since no value is known to fill it with. What `nemia template lint` says past the files alone.
 * @param read The template opened, which passes its check.
 */
export function unloadedWorkflows(read: OpenTemplate) {
  const { settings, refusals } = resolveSettings(declaredSettings(read.folder, read.text), [], {});
  if (refusals.length) return [];
  const rendered = renderOpened(read, '', { sets: setsOf(settings), offered: {} });
  return 'problems' in rendered
    ? rendered.problems
    : [...loadRefusals(rendered.entries, rendered.hires, rendered.params), ...unheardOf(rendered.entries)];
}

/**
 * `render` as an answer that cannot fail: what it rendered, or, for whatever stopped it, its words as the one problem.
 * @param render The render to run, which may fail or die.
 */
export const renderedOrNot = <R>(render: Effect.Effect<RenderedAt | Unrendered, unknown, R>) =>
  render.pipe(Effect.catchCause((cause) => Effect.succeed({ problems: [messageOf(Cause.squash(cause))] }))) satisfies Effect.Effect<
    RenderedAt | Unrendered,
    never,
    R
  > as Effect.Effect<RenderedAt | Unrendered, never, R>;

/** The words of what was thrown or failed. */
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));
