/**
 * A factory written whole (`nemia apply -f factory.yaml`, `PUT /api/factories/<name>`, the Factory's `put`): the handler the api calls
 * where no command's words say it. It reads the served factory (`factoryObject`) to judge a write against what is held, which is why it
 * is a file of its own: the served object's reader reads the command table, which lists the factory's entries (`factory.verb.ts`).
 */
import { Effect, Exit, Schema } from 'effect';
import { FactorySpec } from 'objects';
import { tried } from '../runtime-client.ts';
import { Conflict, Invalid, Missing } from '../refusal/refusal.ts';
import type { Handled } from '../command/entry.verb.ts';
import type { Factory, RevisionsPolicy } from './factory.ts';
import { FactoryDoor, filedFactory, refuseName, wiringChecked } from './door/factories.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { requiredLabelsRefusal } from '../label-spelling/label-spelling.ts';
import { harnessSettingsRefusal } from '../harness-settings/harness-settings.ts';
import { costLineRefusal } from './cost-line/cost-line.ts';
import { factoryObject } from './object/factory.verb.ts';
import { offeredFolder } from './object/trigger.verb.ts';
import { workflowParametersRead } from '../folder/folder.store.ts';
import { parameterValuesRefusal } from '../folder/parameters.ts';
import { fromThrow } from '../door/door.store.ts';
import { factoryApplyRefusal } from './apply/factory-apply.ts';

/** What a factory's write takes: the factory, its spec as it is to be, and the `resourceVersion` it was read at. */
export const FactoryPutInput = Schema.Struct({
  factory: Schema.String,
  spec: FactorySpec,
  resourceVersion: Schema.optionalKey(Schema.String),
});
export type FactoryPutInput = typeof FactoryPutInput.Type;

/**
 * The refusal of a write of `spec` over the factory `name` as it is served (null when none is), read at `resourceVersion`: Missing,
 * Invalid or Conflict.
 */
function putRefusal(
  name: string,
  served: { spec: FactorySpec; metadata: { resourceVersion: string } } | null,
  spec: FactorySpec,
  resourceVersion: string | undefined,
) {
  const refusal = factoryApplyRefusal(served === null ? null : served.spec, spec);
  if (refusal !== null)
    return refusal.kind === 'Missing' ? new Missing({ message: refusal.message }) : new Invalid({ message: refusal.message });
  const wrongRequired = requiredLabelsRefusal(spec.requiredLabels ?? []);
  if (wrongRequired !== undefined) return new Invalid({ message: `requiredLabels: ${wrongRequired}. Nothing was changed.` });
  if (served !== null && resourceVersion !== undefined && resourceVersion !== served.metadata.resourceVersion)
    return new Conflict({
      message: `${name} changed since it was read at ${resourceVersion}: read it again, nemia get factories/${name} -o yaml, and write that. Nothing was written.`,
    });
  return null;
}

/**
 * Why the parameter values `parameters` (each a workflow's name and the values set for it) cannot be set on `factory`, or undefined where
 * they can: each judged against what the workflow's folder declares, found where a start finds it; a workflow it does not offer is left to
 * the model, which refuses it.
 * @param factory The factory as it is to be, its wiring applied.
 * @param parameters Each workflow and the values the factory sets for it.
 */
const parametersRefused = Effect.fnUntraced(function* (
  factory: Factory,
  parameters: ReadonlyArray<readonly [string, Readonly<Record<string, string | number | boolean>>]>,
) {
  for (const [workflow, set] of parameters) {
    if (!factory.workflows.includes(workflow)) continue;
    const found = offeredFolder(factory, workflow);
    const looked = found === undefined ? undefined : yield* Effect.exit(fromThrow(found.dir));
    const dir = looked !== undefined && Exit.isSuccess(looked) ? looked.value : undefined;
    if (dir === undefined)
      return `${factory.name} sets parameter values for ${workflow}, whose folder cannot be found where a start looks: take workflowParameters.${workflow} out with nemia edit factories/${factory.name}, or attach the workflow's folder. Nothing was changed.`;
    const { declared, error } = workflowParametersRead(dir);
    const refused = error ?? parameterValuesRefusal(factory.name, workflow, declared, set);
    if (refused !== null) return refused;
  }
  return undefined;
});

/** `was` given the workflows and their repositories `spec` names, each attach or detach checked by the wiring. */
const wired = (was: Factory, spec: FactorySpec, lines: ReadonlyArray<readonly [string, number]>) =>
  Effect.gen(function* () {
    const {
      harnessSettings: _s,
      revisions: _r,
      costLines: _c,
      workflowParameters: _p,
      labelValues: _l,
      requiredLabels: _q,
      radius: _d,
      firstWorkflow: _f,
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
    return next;
  });

/**
 * A factory written whole (`PUT /api/factories/<name>`): its workflows and the repository each works on, its harness settings,
 * revisions policy, cost lines, workflow parameter values (each judged against what the workflow declares), label values, radius and first
 * workflow, in one write of its record, at the `resourceVersion` it was read
 * at. Refused before anything is written: `Missing` for a name no factory has (`factoryApplyRefusal`), `Invalid` for a change of its
 * hires, volumes or template, or a part the wiring or the settings refuse, `Conflict` for a record that moved since it was read.
 */
export const FACTORY_PUT: Handled<{ file: string; was: RevisionsPolicy | null }, FactoryPutInput> = {
  input: FactoryPutInput,
  handler: ({ factory: name, spec, resourceVersion }) =>
    Effect.gen(function* () {
      yield* tried(() => refuseName(name, 'write'));
      const home = yield* StoreRoot;
      const served = yield* factoryObject(home, name).pipe(
        Effect.catch((e) => (e instanceof Missing ? Effect.succeed(null) : Effect.fail(e))),
      );
      const refusal = putRefusal(name, served, spec, resourceVersion);
      if (refusal !== null) return yield* Effect.fail(refusal);
      const door = yield* FactoryDoor;
      const was = yield* filedFactory(name, 'write');
      const lines = Object.entries(spec.costLines ?? {});
      const base = yield* wired(was, spec, lines);
      for (const [workflow, usd] of lines) {
        const refused = costLineRefusal(base, workflow, usd);
        if (refused !== undefined) return yield* Effect.fail(new Invalid({ message: refused }));
      }
      const parameters = Object.entries(spec.workflowParameters ?? {}).filter(([, set]) => Object.keys(set).length > 0);
      const unfit = yield* parametersRefused(base, parameters);
      if (unfit !== undefined) return yield* Effect.fail(new Invalid({ message: unfit }));
      const harnessSettings = spec.harnessSettings;
      const refusedSettings = harnessSettings === undefined ? undefined : harnessSettingsRefusal(harnessSettings, name);
      if (refusedSettings) return yield* Effect.fail(new Invalid({ message: `${refusedSettings}. Nothing was changed.` }));
      const next: Factory = {
        ...base,
        ...(lines.length ? { costLines: Object.fromEntries(lines) } : {}),
        ...(parameters.length ? { workflowParameters: Object.fromEntries(parameters) } : {}),
        ...(harnessSettings === undefined || Object.keys(harnessSettings).length === 0 ? {} : { harnessSettings }),
        ...(spec.revisions === undefined ? {} : { revisions: spec.revisions }),
        ...(spec.labelValues === undefined ? {} : { labelValues: spec.labelValues }),
        ...(spec.requiredLabels === undefined || spec.requiredLabels.length === 0 ? {} : { requiredLabels: spec.requiredLabels }),
        ...(spec.radius === undefined ? {} : { radius: spec.radius }),
        ...(spec.firstWorkflow === undefined ? {} : { firstWorkflow: spec.firstWorkflow }),
      };
      const file = yield* door.factories.rewrite(next);
      return { file, was: was.revisions ?? null };
    }),
};
