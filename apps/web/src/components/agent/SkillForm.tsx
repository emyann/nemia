import { useEffect, useState, type ReactNode } from 'react';
import type { SkillDetail, SkillDraft } from '../../lib/api/skills.ts';
import { draftOfForm, EMPTY_SKILL_FORM, skillEdited, skillFormOf, type SkillForm as Draft } from '../../lib/skills';
import { Form, FormField, FormFields } from '@/components/look';

/**
 * A skill's form: its name — its folder, set once — a title, what it does, its card's tags and examples, and its instructions, the body of
 * its SKILL.md. Nothing is judged here that the package judges on save; a refusal of the last save is shown beside Save in the package's
 * words. `between` draws what sits between the card and the instructions — the page's switch — told whether the form holds unsaved words,
 * and `onChanged` tells the page the same.
 */
export function SkillForm({
  detail,
  saving,
  held = false,
  refusal,
  onSave,
  between,
  onChanged,
}: {
  detail: SkillDetail | null;
  saving: boolean;
  /** Whether another write of the page is out, its switch: Save and Discard are off until it is done. */
  held?: boolean;
  refusal: ReactNode;
  onSave: (draft: SkillDraft) => void;
  between?: (changed: boolean) => ReactNode;
  onChanged?: (changed: boolean) => void;
}) {
  const was = detail ? skillFormOf(detail) : EMPTY_SKILL_FORM;
  const [form, setForm] = useState<Draft>(was);
  const changed = skillEdited(form, was);
  useEffect(() => onChanged?.(changed), [changed, onChanged]);
  const set = (key: keyof Draft) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <Form
      label={detail ? `Skill ${detail.skill.name}` : 'New skill'}
      data-skill-form={detail?.skill.name ?? ''}
      refusal={refusal}
      action={{
        label: detail ? 'Save' : 'Create skill',
        onSend: () => onSave(draftOfForm(form)),
        pending: saving,
        isDisabled: held || !changed,
        onDiscard: detail && changed ? () => setForm(was) : undefined,
        note: 'New runs use the saved version.',
      }}
    >
      <FormFields columns={2}>
        <FormField
          label="Name"
          hint={detail ? 'skills/<name>/. Not renamed here.' : 'skills/<name>/. Lowercase, dashes, 64 characters at most.'}
          value={form.name}
          onChange={set('name')}
          isReadOnly={detail !== null}
          mono
          placeholder={detail ? undefined : 'write-a-note'}
        />
        <FormField
          label="Title"
          hint="Defaults to the name."
          value={form.title}
          onChange={set('title')}
          placeholder={detail ? undefined : 'Write a note'}
        />
        <FormField
          wide
          label="Description"
          hint="One line: what it does and when."
          value={form.description}
          onChange={set('description')}
          placeholder={detail ? undefined : 'Writes change notes. Use when a change is done.'}
        />
        <FormField label="Tags" hint="One a line." value={form.tags} onChange={set('tags')} mono area="small" />
        <FormField label="Examples" hint="One a line." value={form.examples} onChange={set('examples')} area="small" />
      </FormFields>

      {between?.(changed)}

      <FormField
        label="Instructions"
        hint="Markdown."
        value={form.body}
        onChange={set('body')}
        mono
        area="large"
        placeholder={detail ? undefined : 'When a change is done, write its notes…'}
      />
    </Form>
  );
}
