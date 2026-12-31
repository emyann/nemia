/**
 * The factory model: a factory, its name, and a hire of an agent into a workflow's step, as Schemas at the context's door. The Factory
 * door (`factories.store.ts`) checks every factory written through it by `Factory`, its invariants among it; a read is not decoded
 * through it, so a stored name stays readable (decision Q22).
 */
import { Schema } from 'effect';
import { ConditionReason, DEFAULT_NAMESPACE, EnvValue, ProgramDuty, ProgramListen } from 'objects';
import { brandedId, type Id } from '../model/brand.model.ts';
import type { ErModel } from '../model/er.model.ts';
import { StepName, WorkflowName } from '../record/record.model.ts';
import { AgentName } from '../agents/agents.model.ts';
import { TemplateSource } from '../template/door/templates.model.ts';
import { factoryNameRefusal, REVISIONS_POLICIES } from './factory.ts';
import { HarnessSettings } from '../harness-settings/harness-settings.model.ts';
import type {
  CardTrigger as CardTriggerAsRead,
  Factory as FactoryAsRead,
  Schedule as ScheduleAsRead,
  Volume as VolumeAsRead,
} from './factory.ts';
import type { SettingsAsRead } from '../harness-settings/harness-settings.ts';

/** A factory's name: its file's in the store, minus `.json`, a lowercase slug (`factoryNameRefusal`, over `FACTORY_NAME`). */
export const FactoryName = brandedId('FactoryName', factoryNameRefusal);
export type FactoryName = Id<'FactoryName'>;

/**
 * A folder or repository of the person's machine a factory reaches (`Volume`): its path, and whether steps only read it, the runtime's
 * `Mount` field and Kubernetes' `volumeMounts.readOnly`, compose's long-form read_only; a writable one is a repository the factory works
 * on. Marked always. Its `name`, the one it is served and linked under, where its file stores one (`volumesNamed` names one it does not),
 * and its `origin`, the git URL it was cloned from, where it was given by one.
 */
const Volume = Schema.Struct({
  path: Schema.String,
  readOnly: Schema.Boolean,
  name: Schema.optional(Schema.String),
  origin: Schema.optional(Schema.String),
  claudeMd: Schema.optional(Schema.Boolean),
  skills: Schema.optional(Schema.Boolean),
  dependencySkills: Schema.optional(Schema.Array(Schema.String)),
}).annotate({ identifier: 'Volume' });
type Volume = typeof Volume.Type;

/** A schedule of a workflow a factory has attached (`Schedule`). */
const Schedule = Schema.Struct({
  cron: Schema.String,
  brief: Schema.String,
  repo: Schema.optional(Schema.String),
  tz: Schema.optional(Schema.String),
  since: Schema.String,
});

/** A card trigger of a factory (`CardTrigger`): its selector, the workflow it targets, and when it was set. */
const CardTrigger = Schema.Struct({
  selector: Schema.String,
  target: Schema.Struct({ kind: Schema.Literal('Workflow'), name: Schema.String }),
  since: Schema.String,
});

/**
 * The template a factory was applied from (`nemia factory add --template`), as its file records it under `template`: the template's
 * source, the
 * version its file wants, where a catalog's template is pinned (`from`, read rather than its source), the add-ons that extend it, each
 * pinned, and the settings given with `--set`. Its source is read by name alone
 * (Q22), as the file wrote it: a
 * template's whole path, or the name of a builtin template, which `templatePlace` resolves to its folder on each read.
 */
const AppliedTemplate = Schema.Struct({
  source: TemplateSource.OnRead,
  version: Schema.String,
  from: Schema.optionalKey(Schema.Struct({ repository: Schema.String, path: Schema.String, commit: Schema.String })),
  addOns: Schema.optional(
    Schema.Array(
      Schema.Struct({
        name: Schema.String,
        source: TemplateSource.OnRead,
        version: Schema.String,
        digest: Schema.String,
        from: Schema.optionalKey(Schema.Struct({ repository: Schema.String, path: Schema.String, commit: Schema.String })),
      }),
    ),
  ),
}).annotate({ identifier: 'AppliedTemplate' });
/** @public */
export type AppliedTemplate = typeof AppliedTemplate.Type;

/** The workflow a hire's key `<workflow>/<step>` names. */
const workflowOf = (step: string) => step.slice(0, step.indexOf('/'));

/**
 * A factory as its store reads it (`Factory`): its volumes, none or several, its hires by `<workflow>/<step>`, its schedules by workflow.
 * Its invariants are the door's: it names only the harness settings a factory may set (`harnessSettingsRefusal`), names no volume twice,
 * and it hires and schedules only into a workflow it offers, and sets a
 * cost line only for one (`costLines`, dollars above zero) — a hire, a schedule or a line of one it has not attached is refused, and a
 * workflow it still hires into, schedules or sets a line for is not
 * detached (`wiringRefusal`, `wiring.ts`, whose contract proves those refusals); this struct's own checks refuse a factory the door
 * writes that breaks them. Its `generation`, the count of changes to its spec, is the door's to count (`generationWritten`), never a
 * caller's.
 */
export const Factory = Schema.Struct({
  name: FactoryName.OnRead,
  volumes: Schema.Array(Volume),
  workflows: Schema.Array(WorkflowName.OnRead),
  hires: Schema.Record(Schema.String, AgentName.OnRead),
  schedules: Schema.Record(WorkflowName.OnRead, Schedule),
  instruction: Schema.optional(Schema.Union([Schema.Struct({ path: Schema.String }), Schema.Struct({ store: Schema.Literal(true) })])),
  revisions: Schema.optional(Schema.Literals(REVISIONS_POLICIES)),
  template: Schema.optional(AppliedTemplate),
  settings: Schema.optional(Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Number, Schema.Boolean]))),
  tree: Schema.optional(Schema.String),
  harnessSettings: Schema.optional(HarnessSettings),
  costLines: Schema.optional(Schema.Record(WorkflowName.OnRead, Schema.Finite.check(Schema.isGreaterThan(0)))),
  /**
   * The repository each workflow works on, by its folder name (`workflowRepo`). Checked for its shape alone, on purpose: a key for a
   * workflow it no longer offers (an upgrade of its template dropped it) names nothing anyone starts, and refusing it would leave the
   * factory unreadable; a name no repository has is refused at the attach (`wiringRefusal`) and at a start.
   */
  workflowRepos: Schema.optional(Schema.Record(WorkflowName.OnRead, Schema.String)),
  triggers: Schema.optional(Schema.Record(Schema.String, CardTrigger)),
  labelValues: Schema.optional(Schema.Record(Schema.String, Schema.Array(Schema.String))),
  requiredLabels: Schema.optional(Schema.Array(Schema.String)),
  programs: Schema.optional(
    Schema.Record(
      Schema.String,
      Schema.Struct({
        run: Schema.String,
        writes: Schema.Array(Schema.String),
        env: Schema.optionalKey(Schema.Record(Schema.String, EnvValue)),
        shared: Schema.optionalKey(Schema.Boolean),
        states: Schema.optionalKey(Schema.Record(Schema.String, Schema.Array(Schema.toType(ConditionReason)))),
        listens: Schema.optionalKey(Schema.Array(ProgramListen)),
        duties: Schema.optionalKey(Schema.Array(ProgramDuty)),
      }),
    ),
  ),
  radius: Schema.optional(
    Schema.Struct({
      agentFacing: Schema.Array(Schema.String),
      checkAffecting: Schema.Array(Schema.String),
      lessons: Schema.Array(Schema.String),
    }),
  ),
  firstWorkflow: Schema.optional(Schema.String),
  generation: Schema.optional(Schema.Number),
})
  .check(
    Schema.makeFilter((factory) => {
      const offered: ReadonlyArray<string> = factory.workflows;
      const unoffered = [...Object.keys(factory.hires).map(workflowOf), ...Object.keys(factory.schedules)].find(
        (workflow) => !offered.includes(workflow),
      );
      return (
        unoffered === undefined || `it hires into or schedules ${unoffered}, which it does not offer: nemia edit factories/<factory> it`
      );
    }),
    Schema.makeFilter((factory) => {
      const offered: ReadonlyArray<string> = factory.workflows;
      const unoffered = Object.keys(factory.costLines ?? {}).find((workflow) => !offered.includes(workflow));
      return (
        unoffered === undefined ||
        `it sets a cost line for ${unoffered}, which it does not offer: nemia edit factories/${factory.name}, or nemia edit factories/${factory.name}`
      );
    }),
    Schema.makeFilter((factory) => {
      const offered: ReadonlyArray<string> = factory.workflows;
      const triggers = Object.entries(factory.triggers ?? {});
      const unoffered = triggers.find(([, t]) => !offered.includes(t.target.name));
      if (unoffered !== undefined)
        return `its trigger ${unoffered[0]} targets ${unoffered[1].target.name}, which it does not offer: nemia edit factories/${factory.name}, or nemia delete triggers/${unoffered[0]} -n ${factory.name}`;
      const taken = triggers.find(([name]) => Object.hasOwn(factory.schedules, name));
      return (
        taken === undefined ||
        `its trigger ${taken[0]} is named as the workflow it schedules: nemia delete triggers/${taken[0]} -n ${factory.name}, and name it otherwise`
      );
    }),
    Schema.makeFilter((factory) => {
      const at = factory.volumes.map((v) => v.path);
      const twice = at.find((v, i) => at.indexOf(v) !== i);
      return (
        twice === undefined || `it names the volume ${twice} twice: nemia delete volumes/${twice} -n ${factory.name}, then add it once`
      );
    }),
  )
  .annotate({ identifier: 'Factory' });
export type Factory = typeof Factory.Type;

/**
 * The default factory as the door answers it (`DefaultFactory`): the one that holds every run and card naming no factory. It is no file,
 * so it has no repository, workflow, hire or schedule of its own; its `kind` is what tells it from a filed `Factory`, which has none. The
 * door refuses every write of it (`Conflict`).
 */
export const DefaultFactory = Schema.Struct({
  kind: Schema.Literal('default'),
  name: Schema.Literal(DEFAULT_NAMESPACE),
}).annotate({ identifier: 'DefaultFactory' });
export type DefaultFactory = typeof DefaultFactory.Type;

/** The default factory's one record, as the door serves it. */
export const DEFAULT_FACTORY_RECORD: DefaultFactory = { kind: 'default', name: DEFAULT_NAMESPACE };

/**
 * What the door reads under a factory's name: a filed factory as its store reads it (`factory.ts`'s `Factory`, the model's before its
 * names are checked, a read being not decoded), or the default (`DefaultFactory`), told apart by `kind`.
 */
export type FactoryRecord = FactoryAsRead | DefaultFactory;

/**
 * Whether `record` is the default factory's.
 * @param record What the door read under a factory's name.
 */
export const isDefaultFactory = (record: FactoryRecord): record is DefaultFactory => 'kind' in record && record.kind === 'default';

/**
 * Whether `A` and `B` are each assignable to the other and name the same keys, so an optional field one alone adds is no match either:
 * what holds a hand type to its Schema's.
 */
type Same<A, B> = [A, keyof A] extends [B, keyof B] ? ([B, keyof B] extends [A, keyof A] ? true : false) : false;

/**
 * The hand types of `factory.ts`, which its pure readers take, held to these Schemas' encoded sides — a field added to one alone does not
 * compile: a factory as its store reads it (its harness settings as its file holds them, judged at the door's write, not on read), a
 * volume and a schedule.
 * @public
 */
export const factoryHeld: Same<FactoryAsRead, Omit<typeof Factory.Encoded, 'harnessSettings'> & { harnessSettings?: SettingsAsRead }> =
  true;
/** @public */
export const volumeHeld: Same<VolumeAsRead, typeof Volume.Encoded> = true;
/** @public */
export const scheduleHeld: Same<ScheduleAsRead, typeof Schedule.Encoded> = true;
/** @public */
export const triggerHeld: Same<CardTriggerAsRead, typeof CardTrigger.Encoded> = true;

/**
 * A factory's hire of an agent into one step of a workflow (`nemia apply -f hire.yaml -n <factory>`): a key `<workflow>/<step>`
 * of its hires, split.
 */
export const Hire = Schema.Struct({
  factory: FactoryName.OnRead,
  workflow: WorkflowName.OnRead,
  step: StepName.OnRead,
  agent: AgentName.OnRead,
}).annotate({ identifier: 'Hire' });
export type Hire = typeof Hire.Type;

/** The factory context's part of the orchestrator's diagram. */
export const factoryModel = { entities: [Factory, AppliedTemplate, Hire, Volume], ids: { FactoryName: 'Factory' } } satisfies ErModel;
