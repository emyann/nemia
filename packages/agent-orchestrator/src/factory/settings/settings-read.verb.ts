/**
 * A factory's settings read whole (`factorySettings`, `GET /api/factories/<name>?include=settings`): each one it declares with the value
 * it holds and who reads it. A workflow's files keep their expressions as written and are filled when it loads, so its steps and its
 * page's machine needs are read from the factory's live workflows; an agent, a program and the factory's own words are filled where the
 * template is rendered, so who reads a setting there is read from the template's source the controller kept, by the list the render fills
 * (`filledParts`). A file that does not read is named, never passed over in silence. Writes nothing.
 */
import path from 'node:path';
import { Effect } from 'effect';
import type { FactorySettings, SettingReader } from 'objects';
import { fileReads } from '../../file-reads/file-reads.store.ts';
import type { ProposalCaller } from '../../caller/index.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { stepFiles, stepFills, workflowPageParts } from '../../folder/folder.ts';
import { workflowDirAt } from '../../folder/folder.store.ts';
import type { ProposalPlace } from '../../propose/current.verb.ts';
import { saveApprovedFor } from '../../propose/save.verb.ts';
import { tried } from '../../runtime-client.ts';
import { TemplateSource } from '../../template/door/templates.model.ts';
import { TemplateDoor } from '../../template/door/templates.store.ts';
import { declaredSettings } from '../../template/index.ts';
import { appliedOf } from '../../template/object/applied-template.verb.ts';
import { openedTree, type OpenTemplate } from '../../template/template.store.ts';
import { templateReads } from '../../template/readings.verb.ts';
import { filledParts } from '../applied/index.ts';
import { factoryOrNone } from '../door/factories.store.ts';
import { factoryObject } from '../object/factory.verb.ts';
import { declarationsOf, offeredDirs, offeredSettings } from './declared.verb.ts';
import { readersOf, type ReadingPart } from './readers.ts';

/** The parts of the workflow `workflow` in `dir` that a load fills: its page's machine needs, and each of its steps. */
const workflowParts = (workflow: string, dir: string) => {
  const files = fileReads.readdirSync(dir);
  const fileOf = (file: string) => path.posix.join('workflows', workflow, file);
  const textOf = (file: string) => fileReads.readFileSync(path.join(dir, file), 'utf8');
  const needs = () => {
    const page = workflowPageParts(files.includes('WORKFLOW.md') ? textOf('WORKFLOW.md') : '');
    if (page.error !== undefined) throw new Error(page.error);
    return page.needs;
  };
  return [
    { reader: { kind: 'workflow', name: workflow, workflow: null }, file: fileOf('WORKFLOW.md'), filled: needs },
    ...stepFiles(files).map((file) => {
      const step = path.basename(file, '.md');
      const reader = { kind: 'step', name: step, workflow } satisfies SettingReader;
      return { reader, file: fileOf(file), filled: () => stepFills(step, textOf(file)) };
    }),
  ] satisfies ReadingPart[];
};

/** The parts of the opened template `read` that a render fills, the factory's own under the name `factory`, a program's with what its
 * `settings:` names. */
const templateParts = (factory: string, read: OpenTemplate) =>
  filledParts(read).map(({ kind, name, file, spec, texts }) => ({
    reader: { kind, name: name ?? factory, workflow: null },
    file,
    filled: () => [spec, ...Object.values(texts).map((at) => read.text(at))],
    ...(kind === 'program' && Array.isArray(spec.settings) ? { names: spec.settings.map(String) } : {}),
  })) satisfies ReadingPart[];

/** The template of a factory opened, where its files are there, and what is wrong with it, by its file; none where nothing is. */
type Kept = { readonly read?: OpenTemplate; readonly unread: FactorySettings['unread'] };

/** The template the factory `name` is applied from, opened from the source the controller kept; or why it does not open; its problems are
 * named beside what it declares, never in place of it. */
const keptTemplate = (name: string) =>
  Effect.gen(function* () {
    const { source } = yield* appliedOf(name);
    const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(source));
    const reads = yield* templateReads();
    const read = openedTree(source, yield* tried(() => reads.checked(tree)));
    return { read, unread: read.problems.map((problem) => ({ file: problem.file, message: problem.message })) } satisfies Kept;
  }).pipe(Effect.catch((err) => Effect.succeed({ unread: [{ file: 'nemia.yaml', message: err.message }] } satisfies Kept as Kept)));

/**
 * The settings of the factory `name`, by name, each with who reads it, and the files that could not be read; none for the default factory,
 * which holds no setting. `NotFound` where no factory has the name.
 * @param caller Who reads, whose own save `savesApproved` is about.
 * @param name The factory's name.
 * @param place Where the factory is read: the store's root.
 */
export const factorySettings = Effect.fn('factorySettings')(
  function* (caller: ProposalCaller, name: string, place: ProposalPlace) {
    const { resourceVersion } = (yield* factoryObject(place.home, name)).metadata;
    const factory = yield* factoryOrNone(name);
    const empty = { factory: name, resourceVersion, savesApproved: false, settings: [], unread: [] } satisfies FactorySettings;
    if (factory === undefined) return empty satisfies FactorySettings;
    const dirs = yield* offeredDirs(factory, place.home);
    const kept = factory.template === undefined ? undefined : yield* keptTemplate(name);
    const read = kept?.read;
    const template =
      read === undefined
        ? undefined
        : { name: read.name, declared: declaredSettings(read.folder, read.text), offered: yield* offeredSettings(factory, place.home) };
    const { declared } = declarationsOf(factory, template, dirs);
    const { readers, unread } = yield* tried(() =>
      readersOf([
        ...[...dirs].flatMap(([workflow, dir]) => workflowParts(workflow, workflowDirAt(dir))),
        ...(read === undefined ? [] : templateParts(name, read)),
      ]),
    );
    const held = factory.settings ?? {};
    return {
      factory: name,
      resourceVersion,
      savesApproved: yield* saveApprovedFor(caller, name, 'Factory', name, place),
      settings: Object.entries(declared)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([setting, { type, description, group, oneOf, default: fallback }]) => ({
          name: setting,
          type,
          description,
          group: group ?? null,
          default: fallback ?? null,
          oneOf: oneOf ?? null,
          value: held[setting] ?? null,
          readers: readers.get(setting) ?? [],
        })),
      unread: [...unread, ...(kept?.unread ?? [])],
    } satisfies FactorySettings;
  },
  (read, _caller, _name, place) => Effect.provideService(read, StoreRoot, place.home),
);
