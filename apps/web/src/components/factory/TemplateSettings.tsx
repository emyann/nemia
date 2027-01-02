import { useState } from 'react';
import type { Template } from 'objects';
import { Disclosure, DisclosurePanel, DisclosureTrigger } from 'ui/ds';
import { type TemplateSettingRead, settingFieldOf } from '@/lib/templateSettings';
import { ValueField } from '../setting/ValueField';

/** A field's word, as the form keeps it, as the value its type takes: null for a number's empty word. */
const valueOf = (type: TemplateSettingRead['type'], word: string) => {
  if (type === 'boolean') return word === 'true';
  if (type === 'string') return word;
  return word === '' ? null : Number(word);
};

/**
 * A template's settings as fields: those it asks, or that have no default, drawn open; every other one no volume sets folded under
 * More settings, drawn only while open; nothing where it has neither. Each field's value is the form's, told each change by name.
 */
export function TemplateSettings({
  template,
  reads,
  values,
  onChange,
  isDisabled,
}: {
  template: Template;
  reads: readonly TemplateSettingRead[];
  values: Readonly<Record<string, string>>;
  onChange: (name: string, value: string) => void;
  isDisabled: boolean;
}) {
  const [more, setMore] = useState(false);
  const field = (read: TemplateSettingRead) => (
    <div key={read.name} data-template-setting={read.name}>
      <ValueField
        type={read.type}
        choices={template.spec.settings[read.name]?.oneOf}
        label={read.name}
        description={template.spec.settings[read.name]?.description ?? ''}
        value={valueOf(read.type, values[read.name] ?? '')}
        onChange={(value) => onChange(read.name, value === null ? '' : String(value))}
        isDisabled={isDisabled}
      />
    </div>
  );
  const asked = reads.filter((read) => settingFieldOf(read) === 'asked');
  const folded = reads.filter((read) => settingFieldOf(read) === 'more');
  if (asked.length === 0 && folded.length === 0) return null;
  return (
    <div data-template-settings className="flex flex-col gap-4">
      {asked.map(field)}
      {folded.length > 0 && (
        <Disclosure isExpanded={more} onExpandedChange={setMore}>
          <DisclosureTrigger>More settings</DisclosureTrigger>
          <DisclosurePanel isUnstyled>{more && <div className="flex flex-col gap-4 pt-2">{folded.map(field)}</div>}</DisclosurePanel>
        </Disclosure>
      )}
    </div>
  );
}
