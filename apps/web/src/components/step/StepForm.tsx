import { useState, type ReactNode } from 'react';
import { EnvFields } from '../factory/EnvFields';
import { envDraftOf, envTyped, type EnvDraft } from '@/lib/serverDraft';
import type { KeyField, KeyForm } from '../../lib/api/builder.ts';
import type { StepLayers } from '../../lib/api/layers.ts';
import type { WorkflowStepSpec } from '../../lib/api/library.ts';
import {
  contextText,
  listOf,
  listUnsetWords,
  offeredAs,
  removeStep,
  setBeside,
  setBody,
  setKey,
  setView,
  tokensOf,
  viewBoxOf,
  type DraftStep,
  type ViewsBase,
} from '../../lib/builder';
import { Button, Checkbox, Select, SelectItem } from 'ui/ds';
import { Markdown } from 'ui/parts';
import { AmountField } from 'ui/parts';
import { Form, FormField, FormFields } from '@/components/look';
import { SampleBox } from '../closeout/SampleBox';
import { ViewWithPreview } from '../closeout/ViewWithPreview';
import { useFormPreviews, type FormPreviews } from '@/lib/useViewPreview';
import { ViewCatalogList } from '../closeout/ViewCatalogList';
import type { DraftCheck, ViewKey } from '@/lib/viewCheck';
import { AgentLayers, PolicyLayer } from './StepLayers';
import { SkillPicker } from '../agent/SkillPicker';

/** A change to the whole draft, made in one step so a key and what comes with it land together. */
export type DraftUpdate = (change: (steps: DraftStep[]) => DraftStep[]) => void;

/** The option of a `schema` field that opens the box a schema is pasted into: no schema's file, which ends in .json. */
const PASTE = '(paste)';

/** The key of a select's option that sets nothing: no name a key takes, which has no parentheses. */
const UNSET = '(unset)';

/**
 * What the fields of a step's files read beside the draft: the folder as listed, its schemas, the last check of the whole draft, and the
 * drawings of its views.
 */
type StepFiles = { base: ViewsBase; schemas: readonly string[]; check: DraftCheck | null; previews: FormPreviews };

/**
 * A step's form on the builder: what it is told, then a field per key the api's form has (`KeyForm`), in the package's order, each with
 * the package's line of what it means — drawn by kind, so a key the package adds is drawn once the api says how it is set. Every change is
 * made to the draft at once, so the form has no action of its own: the builder's Save sends it. Nothing is judged here that the package
 * judges on save, and a refusal of the last save for this step is shown above its fields.
 *
 * A step with an agent (`agent:`) is edited as its file is written, and read by layer: its agent, then what the agent brings
 * (`AgentLayers`, from the listing's `layers`), then the step's policy (`PolicyLayer`) — its own note and the keys its file sets as its
 * policy (`policyKeys`) — then the rest of its keys. A key the agent gives it shows the agent's value in place of none — set, it is the
 * step's own; unset, the agent's again. Its agent's file and your custom instructions are not edited here.
 *
 * `base` is the folder as listed, whose files the views' boxes show, and `check` the api's dry run of the draft, whose refusals of a view
 * are drawn under its box, and whose clean answer holds the fields each view is drawn from beside it; null while none is asked.
 */
export function StepForm({
  step,
  steps,
  form,
  schemas,
  base,
  check,
  refused,
  layers,
  update,
  onRemoved,
}: {
  step: DraftStep;
  steps: readonly DraftStep[];
  form: KeyForm;
  schemas: readonly string[];
  base: ViewsBase;
  check: DraftCheck | null;
  refused: string | null;
  layers: StepLayers | null;
  update: DraftUpdate;
  onRemoved: () => void;
}) {
  const others = steps.filter((s) => s.name !== step.name).map((s) => s.name);
  const agent = step.own ? (step.spec.agent ?? '') : null;
  const textOf = (key: ViewKey) => viewBoxOf(steps, step.name, key, base).text;
  const previews = useFormPreviews({ name: step.name, check, texts: { view: textOf('view'), gateView: textOf('gateView') } });
  const input = (field: KeyField) => (
    <KeyInput
      key={`${step.name}:${field.key}`}
      field={field}
      step={step}
      others={others}
      form={form}
      files={{ base, schemas, check, previews }}
      steps={steps}
      update={update}
    />
  );
  const note = (
    <FormField
      label={agent === null ? 'Instructions' : 'Its words'}
      area="medium"
      value={step.own ? step.own.body : step.body}
      placeholder={agent === null ? undefined : `None: only ${agent}'s instructions.`}
      onChange={(words) => update((all) => setBody(all, step.name, words))}
    />
  );

  return (
    <section aria-label={`Keys of ${step.name}`} data-step-form={step.name} className="space-y-3">
      <StepHead name={step.name} refused={refused} update={update} onRemoved={onRemoved} />

      <Form>
        <FormFields>
          {agent === null ? (
            <>
              {note}
              {form.keys.map(input)}
            </>
          ) : (
            <>
              {form.keys.filter((field) => field.key === 'agent').map(input)}
              <AgentLayers agent={agent} layers={layers} />
              <PolicyLayer agent={agent} layers={layers} note={note}>
                {form.keys.filter((field) => form.policyKeys.includes(field.key)).map(input)}
              </PolicyLayer>
              {form.keys.filter((field) => field.key !== 'agent' && !form.policyKeys.includes(field.key)).map(input)}
            </>
          )}
        </FormFields>
      </Form>
    </section>
  );
}

/** The heading of step `name`'s form, with its Remove button, and the refusal of the last save for it, if any. */
function StepHead({
  name,
  refused,
  update,
  onRemoved,
}: {
  name: string;
  refused: string | null;
  update: DraftUpdate;
  onRemoved: () => void;
}) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="min-w-0 truncate font-mono text-body-medium font-semibold" title={name}>
          {name}
          <span className="font-sans text-body-small font-normal text-on-surface-variant">.md</span>
        </h3>
        <Button
          variant="outlined"
          size="xsmall"
          onPress={() => {
            update((all) => removeStep(all, name));
            onRemoved();
          }}
          className="shrink-0"
        >
          Remove step
        </Button>
      </div>

      {refused && (
        <div data-refused-here className="space-y-1 border border-failure bg-failure-container px-2 py-1.5">
          <p className="text-body-small font-medium text-on-failure-container">The last save was refused for {name}:</p>
          <p className="font-mono text-body-small whitespace-pre-wrap break-words text-on-failure-container">{refused}</p>
        </div>
      )}
    </>
  );
}

/** The keys whose line is code, set in the mono face: a check's shell line and a condition's routes map. */
const MONO_KEYS: readonly string[] = ['check', 'routes'];

/**
 * One key's field: its name, the control its kind is set with, and what it means. A key the step's agent gives it is shown as the agent's,
 * in place of none: the field is empty until the step sets it itself. A fence the step's harness does not have — `sandbox` on Claude Code,
 * `permissionMode` on codex — is not drawn unless the step says it, to be taken off; nor is a key a remote agent does not take (`tools`,
 * `model`, a fence), whose unset list is empty rather than null.
 *
 * No tools typed is no `tools:` line, the harness's own set; no rule typed denies nothing; a list of commas is the package's to refuse. A
 * count of tokens is written as a person writes it, `200k`, and put in the draft as the number; a word it cannot read is left unset.
 */
function KeyInput({
  field,
  step,
  steps,
  others,
  form,
  files,
  update,
}: {
  field: KeyField;
  step: DraftStep;
  steps: readonly DraftStep[];
  others: readonly string[];
  form: KeyForm;
  files: StepFiles;
  update: DraftUpdate;
}) {
  const { key, kind, meaning } = field;
  const { value, given } = ownValueOf(step, form, key);
  const set = <K extends keyof WorkflowStepSpec>(k: K, v: WorkflowStepSpec[K]) => update((all) => setKey(all, step.name, k, v, form));
  const harness = step.spec.harness ?? form.defaultHarness;
  const unset = value === null || (Array.isArray(value) && value.length === 0);
  if (!offeredAs(form, field, harness, step.spec.kind) && unset && given === null) return null;

  let control: ReactNode;
  switch (kind) {
    case 'steps':
      return (
        <StepsKey field={field} value={(value as string[] | null) ?? []} others={others} onSteps={(names) => set(key, names as never)} />
      );
    case 'step':
      control = (
        <Choose
          label={key}
          value={(value as string | null) ?? ''}
          onChange={(v) => set(key, (v || null) as never)}
          options={others}
          unset="not set"
        />
      );
      break;
    case 'choice':
      control = (
        <Choose
          label={key}
          value={(value as string | null) ?? ''}
          onChange={(v) => set(key, (v || null) as never)}
          options={field.choices ?? []}
          unset={given ?? (key === 'agent' ? 'no agent' : key === 'harness' ? `not set — ${form.defaultHarness}` : 'not set')}
          stray={key === 'agent' ? (v) => `${v} — not in agents/` : undefined}
        />
      );
      break;
    case 'harness-word':
      control = (
        <Choose
          label={key}
          value={(value as string | null) ?? ''}
          onChange={(v) => set(key, (v || null) as never)}
          options={field.byHarness?.[harness] ?? []}
          unset={given ?? `not set — ${harness}'s own`}
          stray={(v) => `${v} — not a word ${harness} takes`}
        />
      );
      break;
    case 'text':
      control = (
        <Typed
          label={key}
          value={(value as string | null) ?? ''}
          mono={MONO_KEYS.includes(key)}
          placeholder={given ?? undefined}
          canon={(typed) => typed.trim()}
          commit={(typed) => set(key, (typed.trim() || null) as never)}
        />
      );
      break;
    case 'list':
      control = <ListKey label={key} value={value as string[] | null} given={given} onList={(v) => set(key, v as never)} />;
      break;
    case 'skills':
      control = <StepSkills value={value as string[] | null} keyName={key} step={step} update={update} form={form} />;
      break;
    case 'count':
    case 'dollars':
      control = (
        <AmountKey label={key} kind={kind} value={value as number | null} given={given} onAmount={(amount) => set(key, amount as never)} />
      );
      break;
    case 'tokens': {
      const tokens = value as number | null;
      control = (
        <Typed
          label={key}
          mono
          value={tokens === null ? '' : contextText(tokens)}
          placeholder={given ?? "the model's whole window"}
          canon={(typed) => {
            const n = tokensOf(typed);
            return n === null ? '' : contextText(n);
          }}
          commit={(typed) => set(key, tokensOf(typed) as never)}
        />
      );
      break;
    }
    case 'flag':
      control = <FlagKey field={field} value={value as boolean | null} given={given} onFlag={(v) => set(key, v as never)} />;
      break;
    case 'gate':
      control = <GateKey field={field} value={value as WorkflowStepSpec['gate']} onGate={(v) => set(key, v as never)} />;
      break;
    case 'env':
      control = <EnvKey label={key} value={value as WorkflowStepSpec['env']} onEnv={(v) => set(key, v as never)} />;
      break;
    case 'schema':
      control = <SchemaInput form={form} label={key} step={step} schemas={files.schemas} update={update} given={given} />;
      break;
    case 'view':
      control = <ViewInput viewKey={key as ViewKey} step={step} steps={steps} form={form} files={files} update={update} given={given} />;
  }

  return (
    <div data-field={key} className="space-y-1">
      {control}
      <Meaning>{meaning}</Meaning>
    </div>
  );
}

/** A `list` key's control: its words on one line, a comma between them; no tools typed is no `tools:` line. */
function ListKey({
  label,
  value,
  given,
  onList,
}: {
  label: keyof WorkflowStepSpec;
  value: readonly string[] | null;
  given: string | null;
  onList: (value: string[] | null) => void;
}) {
  return (
    <Typed
      label={label}
      mono
      value={value ? value.join(', ') : ''}
      placeholder={given ?? listUnsetWords(label)}
      canon={(typed) => listOf(typed).join(', ')}
      commit={(typed) => onList(label === 'tools' && !typed.trim() ? null : listOf(typed))}
    />
  );
}

/** A key that names steps of the workflow (`after`): a box for each other step. */
function StepsKey({
  field: { key, meaning },
  value,
  others,
  onSteps,
}: {
  field: KeyField;
  value: readonly string[];
  others: readonly string[];
  onSteps: (names: string[]) => void;
}) {
  return (
    <fieldset data-field={key} className="space-y-1">
      <legend className="font-mono text-body-small font-medium">{key}</legend>
      {others.length ? (
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {others.map((name) => (
            <Checkbox
              key={name}
              isSelected={value.includes(name)}
              onChange={(checked) => onSteps(checked ? [...value, name] : value.filter((x) => x !== name))}
            >
              <span className="font-mono text-body-small">{name}</span>
            </Checkbox>
          ))}
        </div>
      ) : (
        <p className="text-body-small text-on-surface-variant">No other step to name.</p>
      )}
      <Meaning>{meaning}</Meaning>
    </fieldset>
  );
}

/** A `gate` that is a map, as its line in the step's file: the role that answers it, the files that need a yes, or both. */
function gateText({ role, files }: Exclude<NonNullable<WorkflowStepSpec['gate']>, true>) {
  const named = role === undefined ? [] : [`role: ${role}`];
  const words = (written: string | readonly string[]) => (typeof written === 'string' ? written : `[${written.join(', ')}]`);
  const asked = files === undefined ? [] : [`files: { paths: ${words(files.paths)}, changes: ${words(files.changes)} }`];
  return `{ ${[...named, ...asked].join(', ')} }`;
}

/**
 * The `gate` key's control: a box, on for a gate in any form. A gate that names a role or files says them, and keeps them until the box is
 * cleared: they are written in the step's file.
 */
function GateKey({
  field,
  value,
  onGate,
}: {
  field: KeyField;
  value: WorkflowStepSpec['gate'];
  onGate: (value: WorkflowStepSpec['gate']) => void;
}) {
  const said = value !== null && value !== true ? gateText(value) : field.choices![0];
  return (
    <Checkbox isSelected={value !== null} onChange={(checked) => onGate(checked ? true : null)}>
      <span className="font-mono text-body-small wrap-anywhere">
        {field.key}: {said}
      </span>
    </Checkbox>
  );
}

/**
 * The `env` key's control: the step's plain variables and those given from a Secret (`EnvFields`), over what is typed, which a value set
 * from elsewhere replaces.
 */
function EnvKey({
  label,
  value,
  onEnv,
}: {
  label: string;
  value: WorkflowStepSpec['env'];
  onEnv: (value: WorkflowStepSpec['env']) => void;
}) {
  const [typed, setTyped] = useState({ draft: envDraftOf(value ?? undefined), sent: value });
  if (value !== typed.sent) setTyped({ draft: envDraftOf(value ?? undefined), sent: value });
  const type = (draft: EnvDraft) => {
    const env = envTyped(draft);
    const sent = Object.keys(env).length === 0 ? null : env;
    setTyped({ draft, sent });
    onEnv(sent);
  };
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <EnvFields label={label} draft={typed.draft} onDraft={type} />
    </div>
  );
}

/** A `flag` key's control: a box where the key takes one word, else a choice of `true` or `false`. */
function FlagKey({
  field,
  value,
  given,
  onFlag,
}: {
  field: KeyField;
  value: boolean | null;
  given: string | null;
  onFlag: (value: boolean | null) => void;
}) {
  const { key } = field;
  return (field.choices ?? []).length === 1 ? (
    <Checkbox isSelected={value === true} onChange={(checked) => onFlag(checked ? true : null)}>
      <span className="font-mono text-body-small">
        {key}: {field.choices![0]}
      </span>
    </Checkbox>
  ) : (
    <Choose
      label={key}
      value={value === null ? '' : String(value)}
      onChange={(v) => onFlag(v === '' ? null : v === 'true')}
      options={field.choices ?? []}
      unset={given ?? 'not set'}
    />
  );
}

/** The skills a step adds, with the picker that adds one and may write the line naming it into the step's own words. */
function StepSkills({
  value,
  keyName,
  step,
  form,
  update,
}: {
  value: string[] | null;
  keyName: keyof WorkflowStepSpec;
  step: DraftStep;
  form: KeyForm;
  update: DraftUpdate;
}) {
  return (
    <SkillPicker
      layer="step"
      skills={(value ?? []).join(', ')}
      given={[]}
      onSkills={(line) => update((all) => setKey(all, step.name, keyName, listOf(line) as never, form))}
      body={step.own ? step.own.body : step.body}
      onBody={(words) => update((all) => setBody(all, step.name, words))}
    />
  );
}

/** What the step itself sets of `key`, and, where its agent gives it instead, what that is in words (`givenText`). */
function ownValueOf(step: DraftStep, form: KeyForm, key: keyof WorkflowStepSpec) {
  const held = step.spec[key];
  if (step.own === null || !form.roleKeys.includes(key) || step.own.keys.includes(key)) return { value: held, given: null };
  return { value: Array.isArray(held) ? [] : null, given: givenText(key, held, step.spec.agent) };
}

/** A value a step's agent gives it, as its field shows it in place of none: `opus — implementer's`, or that the agent sets none either. */
function givenText(key: keyof WorkflowStepSpec, value: WorkflowStepSpec[keyof WorkflowStepSpec], agent: string | null) {
  if (value === null || (Array.isArray(value) && !value.length)) return `not set — nor by ${agent}`;
  const text = Array.isArray(value)
    ? value.join(', ')
    : key === 'context' && typeof value === 'number'
      ? contextText(value)
      : typeof value === 'object'
        ? gateText(value as Parameters<typeof gateText>[0])
        : String(value);
  return `${text} — ${agent}'s`;
}

function Meaning({ children }: { children: string }) {
  return <Markdown className="text-body-small leading-snug text-on-surface-variant">{children}</Markdown>;
}

const asIs = (value: string) => value;

/**
 * A select of `options`, `unset` first; a value the options lack is kept as one, said by `stray`, so what the file says is never hidden.
 */
function Choose({
  label,
  value,
  onChange,
  options,
  unset,
  stray = asIs,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  unset: string;
  stray?: (value: string) => string;
}) {
  return (
    <Select label={label} value={value || UNSET} onChange={(key) => onChange(key === UNSET || key == null ? '' : String(key))}>
      <SelectItem id={UNSET} label={unset} />
      {value && !options.includes(value) && <SelectItem id={value} label={stray(value)} />}
      {options.map((option) => (
        <SelectItem key={option} id={option} label={option} />
      ))}
    </Select>
  );
}

/**
 * A step's amount — its budget in dollars, or a count — in an amount field, each keystroke committed to the draft; while it is unset, what
 * it stands at (`given`, the agent's, or `not set`) said under it too.
 */
function AmountKey({
  label,
  kind,
  value,
  given,
  onAmount,
}: {
  label: string;
  kind: 'count' | 'dollars';
  value: number | null;
  given: string | null;
  onAmount: (amount: number | null) => void;
}) {
  const unset = given ?? 'not set';
  return (
    <AmountField
      label={label}
      kind={kind}
      value={value}
      placeholder={unset}
      supportingText={value === null ? unset : undefined}
      onAmount={onAmount}
    />
  );
}

/**
 * A field typed into: what is typed stays as typed — `Read, ` on its way to `Read, Grep` — and each keystroke is committed to the draft as
 * the key reads it. `value` is the draft's, as `canon` writes what is typed: when the draft changes under the field — a loop drawn gives it
 * rounds — the field shows the draft's. While it is empty, what it stands unset at is said under it too: the kit's field shows its
 * placeholder only under the focus.
 */
function Typed({
  label,
  value,
  commit,
  canon,
  mono = false,
  placeholder,
}: {
  label: string;
  value: string;
  commit: (typed: string) => void;
  canon: (typed: string) => string;
  mono?: boolean;
  placeholder?: string;
}) {
  const [typed, setTyped] = useState(value);
  return (
    <FormField
      label={label}
      value={canon(typed) === value ? typed : value}
      placeholder={placeholder ?? 'not set'}
      hint={value === '' ? (placeholder ?? 'not set') : undefined}
      onChange={(words) => {
        setTyped(words);
        commit(words);
      }}
      mono={mono}
    />
  );
}

/**
 * `output:`: a schema beside the step, picked from the folder's — or pasted, with the file it is written to, which is written when the
 * draft is saved and replaces a file of that name. Picking a file or none takes a paste back.
 */
function SchemaInput({
  label,
  step,
  form,
  schemas,
  update,
  given,
}: {
  label: string;
  step: DraftStep;
  form: KeyForm;
  schemas: readonly string[];
  update: DraftUpdate;
  given: string | null;
}) {
  const pasted = step.beside.output;
  const value = pasted ? PASTE : given !== null ? '' : (step.spec.output ?? '');
  const stray = step.spec.output && !pasted && given === null && !schemas.includes(step.spec.output) ? step.spec.output : null;

  return (
    <div className="space-y-1.5">
      <Select
        label={label}
        value={value || UNSET}
        onChange={(key) => {
          const picked = key === UNSET || key == null ? '' : String(key);
          update((all) =>
            picked === PASTE
              ? setBeside(all, step.name, 'output', { file: `${step.name}.schema.json`, text: '' })
              : setKey(setBeside(all, step.name, 'output', null), step.name, 'output', picked || null, form),
          );
        }}
      >
        <SelectItem id={UNSET} label={given ?? 'not set'} />
        {stray !== null && <SelectItem id={stray} label={`${stray} (missing)`} />}
        {schemas.map((schema) => (
          <SelectItem key={schema} id={schema} label={schema} />
        ))}
        <SelectItem id={PASTE} label="Paste a schema…" />
      </Select>
      {pasted && (
        <div className="space-y-2 border border-dashed border-outline p-2">
          <FormField
            label="Saved as"
            value={pasted.file}
            onChange={(file) => update((all) => setBeside(all, step.name, 'output', { ...pasted, file }))}
            mono
          />
          <FormField
            label={`The JSON Schema${schemas.includes(pasted.file) ? `, replacing ${pasted.file}` : ''}`}
            area="medium"
            value={pasted.text}
            placeholder={'{ "type": "object", "properties": { … }, "required": [ … ], "additionalProperties": false }'}
            onChange={(text) => update((all) => setBeside(all, step.name, 'output', { ...pasted, text }))}
            mono
          />
          <ViewCatalogList list="shapes" />
        </div>
      )}
    </div>
  );
}

/**
 * `view:` or `gateView:`: the step's own view as JSON, the text of the file it names beside it, written with the draft; empty where it
 * names none, what its agent gives (`given`) then said in its place. Its drawing is beside it. The parts a view may use are listed
 * under the closeout's, and the sample both are drawn from stands under the gate's.
 */
function ViewInput({
  viewKey,
  step,
  steps,
  form,
  files: { base, check, previews },
  update,
  given,
}: {
  viewKey: ViewKey;
  step: DraftStep;
  steps: readonly DraftStep[];
  form: KeyForm;
  files: StepFiles;
  update: DraftUpdate;
  given: string | null;
}) {
  const { text, file, replaces, shared } = viewBoxOf(steps, step.name, viewKey, base);
  return (
    <>
      <ViewWithPreview
        shown={previews[viewKey]}
        label={viewKey}
        hint={given ?? (replaces ? `Replaces ${file}` : `Saved as ${file}`)}
        viewKey={viewKey}
        value={text}
        onChange={(typed) => update((all) => setView(all, step.name, viewKey, typed, base, form))}
        check={check}
        step={step.name}
        shared={shared}
      />
      {viewKey === 'gateView' && <SampleBox sample={previews.sample} />}
      {viewKey === 'view' && <ViewCatalogList list="parts" />}
    </>
  );
}
