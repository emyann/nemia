import { useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { CHOICE } from '@/lib/classes';
import { Button, Disclosure, DisclosurePanel, DisclosureTrigger, Radio, RadioGroup, Select, SelectItem } from 'ui/ds';
import type { AgentListing, AgentRoleKey } from '../../lib/api/agents.ts';
import type { KeyForm } from '../../lib/api/builder.ts';
import type { HarnessModels } from '../../lib/api/models.ts';
import { Skills } from './AgentParts';
import { SkillPicker } from './SkillPicker';
import {
  choicesOf,
  deniedWithoutSkill,
  draftOf,
  edited,
  formOf,
  hasKey,
  modelIdsOf,
  KEY_LABELS,
  meaningOf,
  pickHarnessPrompt,
  agentFileFor,
  skillToolGap,
  HARNESS_PROMPT_CHOICES,
  harnessPromptShown,
  toolsWithSkill,
  type AgentForm as Draft,
} from '../../lib/agents';
import { Form, FormField, FormFields, FormSection } from '@/components/look';
import { useDraftCheck } from '@/lib/useDraftCheck';
import type { DraftChecked, ViewKey } from '@/lib/viewCheck';
import { useFormPreviews } from '@/lib/useViewPreview';
import { SampleBox } from '../closeout/SampleBox';
import { ViewCatalogList } from '../closeout/ViewCatalogList';
import { ViewWithPreview } from '../closeout/ViewWithPreview';

/**
 * The option of a choice that leaves the key unset: the agent then says nothing of it, and a step that names it runs on its own or the
 * default.
 */
const UNSET = '(unset)';

/** What a key's field says beneath it where the package's line for a step's key would not fit an agent. */
const HINTS: Partial<Record<AgentRoleKey, string>> = {
  tools: 'Comma-separated: Read, Grep, Bash(npm test).',
  disallowedTools: 'Comma-separated. Overrides tools.',
  context: 'In tokens: 200k.',
};

/**
 * An agent's form: its name, what it is for, what it says it can do, how its sessions run — each role key it sets — its result schema, the
 * views of its closeout and its gate, and its instructions. Every change is the draft's; nothing is judged here that the package judges on
 * save, and a refusal of the last save is shown beside Save in the package's words.
 *
 * `onSave` is handed the draft and resolves once written, or rejects with the refusal; the form keeps what was typed either way.
 */
export function AgentForm({
  listing,
  keyForm,
  models,
  saving,
  held = false,
  refusal,
  onSave,
  check,
  onSkillCopied,
  footer,
}: {
  listing: AgentListing | null;
  keyForm: KeyForm | undefined;
  /** The models each harness lists, as the api serves them: the model is picked from its harness's, free text where none is recorded. */
  models?: HarnessModels | undefined;
  saving: boolean;
  /** Whether another write of the page is out, a removal: Save and Discard are off until it is done. */
  held?: boolean;
  refusal: ReactNode;
  onSave: (draft: ReturnType<typeof draftOf>) => void;
  /** Asks the api's dry run of a save of the draft, whose refusals of a view are drawn under its box. */
  check: (draft: ReturnType<typeof draftOf>, signal: AbortSignal) => Promise<DraftChecked>;
  /** Called once a skill is copied into your library, before the board reads anything again: an agent that names it moves its version. */
  onSkillCopied?: () => Promise<void>;
  footer?: ReactNode;
}) {
  const [form, setForm] = useState<Draft>(() => formOf(listing));
  const setKey = (key: AgentRoleKey, value: string) => setForm((f) => ({ ...f, keys: { ...f.keys, [key]: value } }));
  const changed = edited(form, listing);
  const harness = form.keys.harness;
  const modelIds = modelIdsOf(models, harness, keyForm?.defaultHarness);

  const text = (key: AgentRoleKey) => (
    <FormField
      key={key}
      label={KEY_LABELS[key]}
      hint={HINTS[key] ?? meaningOf(keyForm, key)}
      value={form.keys[key]}
      onChange={(v) => setKey(key, v)}
      mono
    />
  );
  const choice = (key: AgentRoleKey) => {
    if (!hasKey(keyForm, key, harness)) return form.keys[key] ? text(key) : null;
    const choices = choicesOf(keyForm, key, harness);
    if (!choices) return text(key);
    return (
      <Choice
        key={key}
        label={KEY_LABELS[key]}
        hint={meaningOf(keyForm, key)}
        value={form.keys[key]}
        choices={choices}
        onChange={(v) => setKey(key, v)}
      />
    );
  };

  return (
    <Form
      label={listing ? `Agent ${listing.name}` : 'New agent'}
      data-agent-form={listing?.name ?? ''}
      refusal={refusal}
      action={{
        label: listing ? 'Save' : 'Create agent',
        onSend: () => onSave(draftOf(form)),
        pending: saving,
        isDisabled: held || !changed,
        onDiscard: listing && changed ? () => setForm(formOf(listing)) : undefined,
        note: 'New runs use the saved version.',
        beside: footer,
      }}
    >
      <Identity form={form} setForm={setForm} listing={listing} />

      <FormSection legend="Capabilities">
        <GeneratedCard listing={listing} />
      </FormSection>

      <FormSection legend="Sessions">
        <FormFields columns={3}>
          {choice('harness')}
          <ModelField ids={modelIds} value={form.keys.model} onChange={(v) => setKey('model', v)} />
          {choice('effort')}
          {text('context')}
          {choice('permissionMode')}
          {choice('sandbox')}
          {choice('remote')}
          {text('tools')}
          {text('disallowedTools')}
          <FormField
            label="MCP servers"
            hint="The factory's servers, comma-separated."
            value={form.mcp}
            onChange={(mcp) => setForm((f) => ({ ...f, mcp }))}
            mono
            placeholder={listing ? undefined : 'playwright'}
          />
        </FormFields>
      </FormSection>

      <ResultSchema form={form} setForm={setForm} listing={listing} />

      <Views form={form} setForm={setForm} listing={listing} check={check} />

      <FormSection legend="Prompt">
        <AgentSkills form={form} setForm={setForm} listing={listing} onCopied={onSkillCopied} />
        <SkillToolNote form={form} setKey={setKey} />
        <HarnessPrompt
          value={form.harnessPrompt}
          onChange={(picked) => setForm((f) => ({ ...f, harnessPrompt: pickHarnessPrompt(picked, listing?.harnessPrompt ?? '') }))}
        />
      </FormSection>

      <Instructions form={form} setForm={setForm} listing={listing} />
    </Form>
  );
}

/** What the agent is told, in markdown: the body of its file. */
function Instructions({ form, setForm, listing }: { form: Draft; setForm: Dispatch<SetStateAction<Draft>>; listing: AgentListing | null }) {
  return (
    <FormField
      label="Instructions"
      hint="Markdown."
      value={form.body}
      onChange={(body) => setForm((f) => ({ ...f, body }))}
      mono
      area="large"
      placeholder={listing ? undefined : 'You write the notes of a change…'}
    />
  );
}

/** The skills the agent gives, with the picker that adds one and may write the line naming it into the agent's instructions. */
function AgentSkills({
  form,
  setForm,
  listing,
  onCopied,
}: {
  form: Draft;
  setForm: Dispatch<SetStateAction<Draft>>;
  listing: AgentListing | null;
  onCopied?: () => Promise<void>;
}) {
  return (
    <SkillPicker
      skills={form.skills}
      given={listing?.given ?? []}
      onSkills={(skills) => setForm((f) => ({ ...f, skills }))}
      onCopied={onCopied}
      layer="agent"
      body={form.body}
      onBody={(body) => setForm((f) => ({ ...f, body }))}
    />
  );
}

/**
 * The agent's model: picked from the ids its harness lists (`ids`), an alias being refused where a step runs it (the load judges a step's
 * model on the step's own harness, which may not be the agent's); free text, said not checked, where no list of its harness is recorded.
 */
function ModelField({ ids, value, onChange }: { ids: readonly string[] | undefined; value: string; onChange: (value: string) => void }) {
  if (ids) {
    return <Choice label={KEY_LABELS.model} hint="Aliases such as opus are refused." value={value} choices={ids} onChange={onChange} />;
  }
  return <FormField label={KEY_LABELS.model} hint="Not checked: no model list for this harness." value={value} onChange={onChange} mono />;
}

const HOW = "Generated from its skills' SKILL.md files.";

/**
 * What the agent says it can do, read-only: its card's skills, which nobody writes. The package generates them from the skills it gives, as
 * they are on disk — an entry for each, read off its SKILL.md — or one from its description when it gives none; so a change is a change of
 * its skills, or of a SKILL.md, and shows once saved. Where none can be made the package's refusal stands in their place.
 */
export function GeneratedCard({ listing }: { listing: AgentListing | null }) {
  if (!listing)
    return (
      <p data-card-generated className="text-body-small text-on-surface-variant" title={HOW}>
        Shown once saved.
      </p>
    );
  return (
    <div data-card className="space-y-2" title={HOW}>
      {listing.cardError !== null ? (
        <p data-card-error className="font-mono text-body-small whitespace-pre-wrap break-words text-failure">
          {listing.cardError}
        </p>
      ) : (
        <Skills skills={listing.card} none={listing.error !== null ? 'Nothing, while its file does not read.' : undefined} />
      )}
    </div>
  );
}

/**
 * The result schema the agent's nodes declare: the file its `output:` names, beside the agent, and the schema's text, pasted. Each field
 * sets its line of `form` through `setForm`.
 */
function ResultSchema({ form, setForm, listing }: { form: Draft; setForm: Dispatch<SetStateAction<Draft>>; listing: AgentListing | null }) {
  return (
    <FormSection legend="Result schema">
      <FormFields>
        <FormField
          label="Schema file"
          hint={`A JSON Schema file. Default: ${agentFileFor(form.name, 'output')}.`}
          value={form.keys.output}
          onChange={(output) => setForm((f) => ({ ...f, keys: { ...f.keys, output } }))}
          mono
          placeholder={listing ? undefined : agentFileFor(form.name, 'output')}
        />
        <FormField
          label="Fields"
          hint="Empty: none."
          value={form.texts.output}
          onChange={(output) => setForm((f) => ({ ...f, texts: { ...f.texts, output } }))}
          mono
          area="medium"
        />
        <ViewCatalogList list="shapes" />
      </FormFields>
    </FormSection>
  );
}

/**
 * How the closeouts of the agent's nodes read and what their gates show: the views its `view:` and `gateView:` name, each as JSON with
 * what Nemia's check says of it once the agent has a name, and the view drawn beside it; then the sample they are drawn from, and the parts
 * a view may use.
 */
function Views({
  form,
  setForm,
  listing,
  check,
}: {
  form: Draft;
  setForm: Dispatch<SetStateAction<Draft>>;
  listing: AgentListing | null;
  check: (draft: ReturnType<typeof draftOf>, signal: AbortSignal) => Promise<DraftChecked>;
}) {
  const draft = draftOf(form);
  const written = form.texts.view.trim() !== '' || form.texts.gateView.trim() !== '';
  const checked = useDraftCheck({
    scope: ['agent', listing?.name ?? null, listing?.version ?? null],
    draft,
    asks: draft.name !== '' && written,
    check: (signal) => check(draft, signal),
  });
  const previews = useFormPreviews({ name: draft.name, check: checked, texts: form.texts });
  const box = (key: ViewKey) => (
    <ViewWithPreview
      shown={previews[key]}
      label={KEY_LABELS[key]}
      hint={`Saved as ${draft.keys[key] ?? agentFileFor(form.name, key)}`}
      viewKey={key}
      value={form.texts[key]}
      onChange={(text) => setForm((f) => ({ ...f, texts: { ...f.texts, [key]: text } }))}
      check={checked}
      step={null}
    />
  );
  return (
    <FormSection legend="Views">
      <FormFields>
        {box('view')}
        {box('gateView')}
      </FormFields>
      <SampleBox sample={previews.sample} />
      <ViewCatalogList list="parts" />
    </FormSection>
  );
}

/**
 * Who the agent is, at the head of its form: its name, which is its file's and what a node names it by, the job it holds, and when to
 * attach it. Each field sets its line of `form` through `setForm`.
 */
function Identity({ form, setForm, listing }: { form: Draft; setForm: Dispatch<SetStateAction<Draft>>; listing: AgentListing | null }) {
  return (
    <FormFields columns={2}>
      <FormField
        label="Name"
        hint={listing ? 'agents/<name>.md. Renamed only while unused.' : 'agents/<name>.md'}
        value={form.name}
        onChange={(name) => setForm((f) => ({ ...f, name }))}
        mono
        placeholder={listing ? undefined : 'scribe'}
      />
      <FormField
        label="Role"
        value={form.role}
        onChange={(role) => setForm((f) => ({ ...f, role }))}
        placeholder={listing ? undefined : 'Note writer'}
      />
      <FormField
        wide
        label="Description"
        hint="Starts “Use this when…”"
        value={form.description}
        onChange={(description) => setForm((f) => ({ ...f, description }))}
        placeholder={listing ? undefined : 'Use this when a change needs its notes written.'}
      />
    </FormFields>
  );
}

/**
 * A key set to one of the words it may take, or left unset. A value the file has that the list does not — an effort off its harness's words
 * — is shown as written; the package says what is wrong on save.
 */
function Choice({
  label,
  hint,
  value,
  choices,
  onChange,
}: {
  label: string;
  hint: string | null | undefined;
  value: string;
  choices: readonly string[];
  onChange: (value: string) => void;
}) {
  const words = value && !choices.includes(value) ? [...choices, value] : choices;
  return (
    <Select
      label={label}
      supportingText={hint || undefined}
      value={value || UNSET}
      onChange={(key) => onChange(key === UNSET || key == null ? '' : String(key))}
      className="w-full"
    >
      <SelectItem id={UNSET} label="unset" />
      {words.map((word) => (
        <SelectItem key={word} id={word} label={word} />
      ))}
    </Select>
  );
}

/**
 * What the package refuses on save said before it: skills given, and tools that leave out `Skill` — the tool a session loads a skill with —
 * or deny it. One press puts it right.
 */
function SkillToolNote({ form, setKey }: { form: Draft; setKey: (key: AgentRoleKey, value: string) => void }) {
  const gap = skillToolGap(form);
  if (!gap) return null;
  return (
    <div
      data-skill-tool-note
      className="flex flex-wrap items-center gap-3 border border-outline-variant bg-surface-container-highest px-3 py-2 text-body-small text-on-surface-variant"
    >
      <p className="min-w-0 flex-1">
        {gap === 'tools' ? (
          <>
            <code className="font-mono">Skill</code> is not in its tools. A save is refused.
          </>
        ) : (
          <>
            <code className="font-mono">Skill</code> is in its denied tools. A save is refused.
          </>
        )}
      </p>
      {gap === 'tools' ? (
        <Button variant="outlined" size="xsmall" onPress={() => setKey('tools', toolsWithSkill(form.keys.tools))}>
          Add Skill
        </Button>
      ) : (
        <Button variant="outlined" size="xsmall" onPress={() => setKey('disallowedTools', deniedWithoutSkill(form.keys.disallowedTools))}>
          Allow Skill
        </Button>
      )}
    </div>
  );
}

/**
 * `harnessPrompt:`, as a choice of what the agent does: Claude Code's own prompt whole, less its coding section, or none — which drops its
 * safety rules, and is kept behind For experts, open where the agent already says it. Unset, `keep` is drawn chosen and nothing is written
 * until a person picks another (`pickHarnessPrompt`). A word the file has that is none of these is shown as written: the package says what
 * is wrong with it.
 */
function HarnessPrompt({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const shown = harnessPromptShown(value);
  const known = HARNESS_PROMPT_CHOICES.some((choice) => choice.value === shown);
  const [experts, setExperts] = useState(shown === 'replace');
  const radio = (choice: (typeof HARNESS_PROMPT_CHOICES)[number]) => (
    <Radio key={choice.value} value={choice.value} className={CHOICE} data-harness-prompt={choice.value}>
      <span className="space-y-0.5">
        <span className="block text-body-small font-medium">{choice.label}</span>
        <span className="block text-body-small leading-snug text-on-surface-variant">{choice.says}</span>
      </span>
    </Radio>
  );
  return (
    <RadioGroup label="Claude Code's prompt" value={known ? shown : null} onChange={onChange} className="flex-col gap-2">
      <div className="grid gap-2 @md/form:grid-cols-2">{HARNESS_PROMPT_CHOICES.filter((choice) => !choice.expert).map(radio)}</div>
      {!known && (
        <p className="text-body-small text-failure">
          Its file says <code className="font-mono">harnessPrompt: {value}</code>, which is none of these.
        </p>
      )}
      <Disclosure isExpanded={experts} onExpandedChange={setExperts}>
        <DisclosureTrigger>For experts</DisclosureTrigger>
        <DisclosurePanel isUnstyled>
          {experts && (
            <div className="grid gap-2 pt-2 @md/form:grid-cols-2">
              {HARNESS_PROMPT_CHOICES.filter((choice) => choice.expert).map(radio)}
            </div>
          )}
        </DisclosurePanel>
      </Disclosure>
    </RadioGroup>
  );
}
