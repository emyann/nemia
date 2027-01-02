/**
 * A factory written whole (`nemia apply -f factory.yaml`, `PUT /api/factories/<name>`, the Factory's `put`): the handler the api calls
 * where no command's words say it. It reads the served factory (`factoryObject`) to judge a write against what is held, which is why it
 * is a file of its own: the served object's reader reads the command table, which lists the factory's entries (`factory.verb.ts`).
 */
import { Effect, Schema } from 'effect';
import { FactorySpec } from 'objects';
import { tried } from '../runtime-client.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import type { Handled } from '../command/entry.verb.ts';
import type { Factory, RevisionsPolicy } from './factory.ts';
import { FactoryDoor, filedFactory, refuseName, wiringChecked } from './door/factories.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { requiredLabelsRefusal } from '../label-spelling/label-spelling.ts';
import { harnessSettingsRefusal } from '../harness-settings/harness-settings.ts';
import { costLineRefusal } from './cost-line/cost-line.ts';
import { factoryObject } from './object/factory.verb.ts';
import { factoryApplyRefusal, heldChanged } from './apply/factory-apply.ts';
import { TEMPLATE_KEYS, type KeySettings } from './apply/template-keys.ts';
import { objectServersJudged } from '../workflows/named-servers.verb.ts';
import { settingAsked, type SettingsHeld } from '../setting/setting.ts';
import { keySettingsOf, settingsJudged, type SettingsSent } from './settings/judged.verb.ts';
import { instructionResettled } from './upgrade/index.ts';
import { keptJudged } from '../role/kept.verb.ts';

/** What a factory's write takes: the factory, its spec as it is to be, and the `resourceVersion` it was read at. */
export const FactoryPutInput = Schema.Struct({
  factory: Schema.String,
  spec: FactorySpec,
  resourceVersion: Schema.optionalKey(Schema.String),
});
export type FactoryPutInput = typeof FactoryPutInput.Type;

/**
 * The refusal of a write of `spec` over the factory `name` as it is served (null when none is), read at `resourceVersion`: NotFound,
 * Invalid or Conflict, one of a key its template writes naming the settings `writing` that write it.
 */
function putRefusal(
  name: string,
  served: { spec: FactorySpec; metadata: { resourceVersion: string } } | null,
  spec: FactorySpec,
  resourceVersion: string | undefined,
  writing: KeySettings,
) {
  const refusal = factoryApplyRefusal(served === null ? null : served.spec, spec, writing);
  if (refusal !== null)
    return refusal.kind === 'NotFound'
      ? new NotFound({ message: refusal.message, details: { kind: 'Factory', name } })
      : new Invalid({
          message: refusal.message,
          details: {
            kind: 'Factory',
            name,
            causes: refusal.fields.map((field) => ({ reason: 'FieldValueInvalid' as const, field: `spec.${field}` })),
          },
        });
  const wrongRequired = requiredLabelsRefusal(spec.requiredLabels ?? []);
  if (wrongRequired !== undefined)
    return new Invalid({
      message: `requiredLabels: ${wrongRequired}. Nothing was changed.`,
      details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'spec.requiredLabels' }] },
    });
  if (served !== null && resourceVersion !== undefined && resourceVersion !== served.metadata.resourceVersion)
    return new Conflict({
      message: `${name} changed since it was read at ${resourceVersion}: read it again, nemia get factories/${name} -o yaml, and write that. Nothing was written.`,
      details: { kind: 'Factory', name },
    });
  return null;
}

/** The settings that write the keys the template of the factory `name` writes, read only where the write `spec` changes one `served`. */
const writingOf = Effect.fnUntraced(function* (home: string, name: string, served: FactorySpec, spec: FactorySpec) {
  const changed = heldChanged(served, spec);
  const none: KeySettings = {};
  return TEMPLATE_KEYS.some((key) => changed[key]) ? yield* keySettingsOf(home, yield* filedFactory(name, 'write')) : none;
});

/**
 * `was` given the workflows and their repositories `spec` names, each attach or detach checked by the wiring, and the servers an
 * attached one names by what the factory holds.
 */
const wired = (was: Factory, spec: FactorySpec, lines: ReadonlyArray<readonly [string, number]>) =>
  Effect.gen(function* () {
    const {
      harnessSettings: _s,
      revisions: _r,
      costLines: _c,
      labelValues: _l,
      requiredLabels: _q,
      firstWorkflow: _f,
      settings: _v,
      ...kept
    } = was;
    let next: Factory = {
      ...kept,
      ...(lines.length ? { costLines: Object.fromEntries(lines.filter(([w]) => was.workflows.includes(w))) } : {}),
    };
    const wanted = spec.workflows;
    if (wanted === undefined) return next;
    for (const workflow of was.workflows.filter((w) => !wanted.includes(w)))
      next = yield* tried(() => wiringChecked(next, { verb: 'detach', workflow }));
    for (const workflow of wanted) {
      const repo = spec.workflowRepos?.[workflow];
      if (!was.workflows.includes(workflow) || repo !== was.workflowRepos?.[workflow])
        next = yield* tried(() => wiringChecked(next, { verb: 'attach', workflow, ...(repo === undefined ? {} : { repo }) }));
    }
    const { name, workflows } = next;
    yield* objectServersJudged(name, { kind: 'Factory', metadata: { name }, verb: 'update', spec: { workflows } });
    return next;
  });

/** What writing `written` over the settings `held` asks: each setting it adds, changes or leaves out (`settingAsked`). */
const settingsChanged = (held: SettingsHeld, written: SettingsHeld) => {
  const own = (settings: SettingsHeld, key: string) => (Object.hasOwn(settings, key) ? settings[key] : undefined);
  const names = new Set([...Object.keys(held), ...Object.keys(written)]);
  return Object.fromEntries(
    [...names].flatMap((key) => {
      const asked = settingAsked(own(held, key), own(written, key));
      return asked.kind === 'asked' ? [[key, asked.value] as const] : [];
    }),
  ) satisfies SettingsSent;
};

/**
 * The settings `next` changes of those `held`, judged over the factory wired as `next` is; nothing is judged where it changes none. A
 * change that gives the factory another instruction, which its template writes from a setting, is refused to who does not hold
 * `factory-instruction`.
 */
const changesJudged = Effect.fnUntraced(function* (home: string, held: SettingsHeld, next: Factory) {
  const asked = settingsChanged(held, next.settings ?? {});
  if (Object.keys(asked).length === 0) return;
  const object = { kind: 'Factory', name: next.name } as const;
  const { before, after } = yield* settingsJudged(home, { ...next, settings: held }, asked, { ...object, path: 'spec.settings' });
  if (after === undefined || !instructionResettled(before?.entries, after.entries)) return;
  yield* keptJudged('factory-instruction', next.name, {
    object,
    field: 'spec.settings',
    does: "changing a setting the factory's instruction is written from",
    notDone: 'Nothing was written.',
  });
});

/**
 * A factory written whole (`PUT /api/factories/<name>`): its workflows and the repository each works on, its harness settings,
 * revisions policy, cost lines and settings, and, made from no template, its label values, required labels and first workflow, in one
 * write of its record, at the `resourceVersion` it was read at. The settings it adds, changes or leaves out are judged as a proposal's
 * are (`settingsJudged`), over the factory wired as it will be; one it leaves as it is never is; and a change that rewrites the
 * instruction asks for `factory-instruction`. Refused before anything is written: `NotFound` for a name no factory has
 * (`factoryApplyRefusal`), `Invalid` for a change of its hires, volumes or template, of a key its template writes (`TEMPLATE_KEYS`),
 * which the write would not save, or a part the wiring or the settings refuse, `Conflict` for a record that moved since it was read.
 */
export const FACTORY_PUT: Handled<{ file: string; was: RevisionsPolicy | null }, FactoryPutInput> = {
  input: FactoryPutInput,
  handler: ({ factory: name, spec, resourceVersion }) =>
    Effect.gen(function* () {
      yield* tried(() => refuseName(name, 'write'));
      const home = yield* StoreRoot;
      const served = yield* factoryObject(home, name).pipe(
        Effect.catch((e) => (e instanceof NotFound ? Effect.succeed(null) : Effect.fail(e))),
      );
      const refusal = putRefusal(
        name,
        served,
        spec,
        resourceVersion,
        served === null ? {} : yield* writingOf(home, name, served.spec, spec),
      );
      if (refusal !== null) return yield* Effect.fail(refusal);
      const door = yield* FactoryDoor;
      const was = yield* filedFactory(name, 'write');
      const lines = Object.entries(spec.costLines ?? {});
      const base = yield* wired(was, spec, lines);
      for (const [workflow, usd] of lines) {
        const refused = costLineRefusal(base, workflow, usd);
        if (refused !== undefined)
          return yield* Effect.fail(
            new Invalid({
              message: refused,
              details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'spec.costLines' }] },
            }),
          );
      }
      const harnessSettings = spec.harnessSettings;
      const refusedSettings = harnessSettings === undefined ? undefined : harnessSettingsRefusal(harnessSettings, name);
      if (refusedSettings)
        return yield* Effect.fail(
          new Invalid({
            message: `${refusedSettings}. Nothing was changed.`,
            details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'spec.harnessSettings' }] },
          }),
        );
      const next: Factory = {
        ...base,
        ...(lines.length ? { costLines: Object.fromEntries(lines) } : {}),
        ...(harnessSettings === undefined || Object.keys(harnessSettings).length === 0 ? {} : { harnessSettings }),
        ...(spec.revisions === undefined ? {} : { revisions: spec.revisions }),
        ...(spec.labelValues === undefined ? {} : { labelValues: spec.labelValues }),
        ...(spec.requiredLabels === undefined || spec.requiredLabels.length === 0 ? {} : { requiredLabels: spec.requiredLabels }),
        ...(spec.firstWorkflow === undefined ? {} : { firstWorkflow: spec.firstWorkflow }),
        ...(spec.settings === undefined || Object.keys(spec.settings).length === 0 ? {} : { settings: spec.settings }),
      };
      yield* changesJudged(home, was.settings ?? {}, next);
      const file = yield* door.factories.rewrite(next);
      return { file, was: was.revisions ?? null };
    }),
};
