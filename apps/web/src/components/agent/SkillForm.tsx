import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/ds';
import type { SkillDetail, SkillDraft } from '../../lib/api/skills.ts';
import { draftOfForm, EMPTY_SKILL_FORM, skillEdited, skillFormOf, type SkillForm as Form } from '../../lib/skills';
import { Field } from './AgentForm';
import { CutPress } from '@/components/look';

/**
 * A skill's form: its name — its folder, set once — a title, what it does, its card's tags and examples, and its instructions, the body of
 * its SKILL.md. Nothing is judged here that the package judges on save; a refusal of the last save is shown above the fields in the
 * package's words. `readOnly` draws a skill the board does not write: the repository's, or a builtin one. `between` draws what sits
 * between the card and the instructions — the page's switch — told whether the form holds unsaved words, and `onChanged` tells the page the
 * same.
 */
export function SkillForm({
  detail,
  readOnly = false,
  saving,
  held = false,
  refusal,
  onSave,
  between,
  onChanged,
}: {
  detail: SkillDetail | null;
  readOnly?: boolean;
  saving: boolean;
  /** Whether another write of the page is out, its switch: Save and Discard are off until it is done. */
  held?: boolean;
  refusal: ReactNode;
  onSave: (draft: SkillDraft) => void;
  between?: (changed: boolean) => ReactNode;
  onChanged?: (changed: boolean) => void;
}) {
  const was = detail ? skillFormOf(detail) : EMPTY_SKILL_FORM;
  const [form, setForm] = useState<Form>(was);
  const changed = skillEdited(form, was);
  useEffect(() => onChanged?.(changed), [changed, onChanged]);
  const set = (key: keyof Form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <form
      aria-label={detail ? `Skill ${detail.skill.name}` : 'New skill'}
      data-skill-form={detail?.skill.name ?? ''}
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!readOnly) onSave(draftOfForm(form));
      }}
    >
      {refusal}

      <div className="grid gap-4 @md/page:grid-cols-2">
        <Field
          label="Name"
          hint={detail ? 'skills/<name>/. Not renamed here.' : 'skills/<name>/. Lowercase, dashes, 64 characters at most.'}
          value={form.name}
          onChange={set('name')}
          readOnly={readOnly || detail !== null}
          mono
          placeholder={detail ? undefined : 'write-a-note'}
        />
        <Field
          label="Title"
          hint="Defaults to the name."
          value={form.title}
          onChange={set('title')}
          readOnly={readOnly}
          placeholder={detail ? undefined : 'Write a note'}
        />
        <Field
          className="@md/page:col-span-2"
          label="Description"
          hint="One line: what it does and when."
          value={form.description}
          onChange={set('description')}
          readOnly={readOnly}
          placeholder={detail ? undefined : 'Writes change notes. Use when a change is done.'}
        />
        <Field label="Tags" hint="One a line." value={form.tags} onChange={set('tags')} readOnly={readOnly} mono area="min-h-16" />
        <Field label="Examples" hint="One a line." value={form.examples} onChange={set('examples')} readOnly={readOnly} area="min-h-16" />
      </div>

      {between?.(changed)}

      <Field
        label="Instructions"
        hint="Markdown."
        value={form.body}
        onChange={set('body')}
        readOnly={readOnly}
        markdown
        area="min-h-72"
        placeholder={detail ? undefined : 'When a change is done, write its notes…'}
      />

      {!readOnly && <SaveRow saving={saving} held={held} isNew={detail === null} changed={changed} onDiscard={() => setForm(was)} />}
    </form>
  );
}

/** The form's press, waiting while its own write is out and off while another of the page is, and Discard once something changed. */
function SaveRow({
  saving,
  held,
  isNew,
  changed,
  onDiscard,
}: {
  saving: boolean;
  held: boolean;
  isNew: boolean;
  changed: boolean;
  onDiscard: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <CutPress pending={saving} type="submit" isDisabled={held || !changed}>
        {saving ? 'Saving…' : isNew ? 'Create skill' : 'Save'}
      </CutPress>
      {!isNew && changed && (
        <Button variant="outlined" onPress={onDiscard} isDisabled={saving || held}>
          Discard changes
        </Button>
      )}
      <p className="text-body-small text-on-surface-variant">New runs use the saved version.</p>
    </div>
  );
}
