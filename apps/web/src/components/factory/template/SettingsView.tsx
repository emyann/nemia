import { useState } from 'react';
import type { Template } from 'objects';
import { CopyId } from '@/components/look';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Label, Segment, SegmentedButton, Title } from '@/components/ui/ds';
import type { Factory } from '@/lib/api/factories';
import { setLineOf, settingsShown, type SettingRead, type SettingsShow } from '@/lib/template-inspector/templateInspector';
import { settingReads } from './model';
import { ViewHead } from './parts';

/** A setting's current value as text: the factory's, else the template's default, else nothing. */
const valueOf = (s: SettingRead) => s.value ?? s.fallback ?? '';

/**
 * One setting: its name, its value cut to one line and what it was; opened, what it means, its whole value, its default and the line a
 * person types to set it. Nothing is edited here. Narrow, the name, value and default stack.
 */
function SettingRow({ read, description, factory, version }: { read: SettingRead; description: string; factory: string; version: string }) {
  const [open, setOpen] = useState(false);
  const changed = read.value !== null && read.value !== read.fallback;
  const value = valueOf(read);
  return (
    <div data-setting={read.name} data-setting-group={read.group ?? undefined} data-changed={changed ? '' : undefined}>
      <Disclosure isExpanded={open} onExpandedChange={setOpen}>
        <DisclosureTrigger>
          <span className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-0.5 @lg/page:flex-row @lg/page:items-baseline">
            <Body size="medium" component="span" className="font-mono wrap-anywhere @lg/page:w-56 @lg/page:shrink-0">
              {read.name}
            </Body>
            <Body size="medium" component="span" className="min-w-0 flex-1 truncate font-mono" data-setting-value>
              {value === '' ? '—' : value}
            </Body>
            <Body size="small" component="span" className="shrink-0 text-on-surface-variant" data-setting-was>
              {changed ? (read.fallback === null || read.fallback === '' ? 'was empty' : `was ${read.fallback}`) : 'at default'}
            </Body>
          </span>
        </DisclosureTrigger>
        <DisclosurePanel isUnstyled>
          {open && (
            <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
              <Body size="medium" component="p" className="max-w-prose">
                {description}
              </Body>
              <div className="flex flex-col gap-1">
                <Label size="small" component="span" className="text-on-surface-variant">
                  Value
                </Label>
                <pre
                  data-setting-whole
                  className="whitespace-pre-wrap break-all border border-outline-variant bg-surface-container p-2 font-mono text-body-small"
                >
                  {value}
                </pre>
              </div>
              <Body size="small" component="p" className="text-on-surface-variant">
                Default <span className="font-mono">{read.fallback === null || read.fallback === '' ? 'empty' : read.fallback}</span>
              </Body>
              <CopyId id={setLineOf(factory, version, read.name, value)} of="command" wrap />
            </div>
          )}
        </DisclosurePanel>
      </Disclosure>
    </div>
  );
}

/**
 * The inspector's view of the settings: "N of M changed", a Changed/All switch (gone when nothing changed) and the settings under the
 * groups the template names, in the order it first names them; a template that names none reads as a flat list.
 * @param props.template The template, for its parameters.
 * @param props.factory The factory, for the values it holds.
 */
export function SettingsView({ template, factory }: { template: Template; factory: Factory }) {
  const reads = settingReads(template, factory.template?.settings ?? {});
  const [show, setShow] = useState<SettingsShow>('changed');
  const list = settingsShown(reads, show);
  const version = template.spec.version ?? factory.template?.version ?? '';
  const asked = list.changed > 0 ? show : 'all';
  return (
    <div className="flex min-w-0 flex-col gap-4" data-template-view="settings">
      <ViewHead
        factory={factory.name}
        label="Settings"
        trail={[{ node: 'template', name: template.metadata.name }]}
        title={list.changed > 0 ? `${list.changed} of ${list.total} changed` : `${list.total} settings`}
      />
      {list.changed > 0 && (
        <SegmentedButton
          aria-label="Which settings"
          className="w-auto flex-none self-start"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[asked]}
          onSelectionChange={(keys) => setShow([...keys][0] === 'all' ? 'all' : 'changed')}
        >
          <Segment id="changed" className="flex-none" data-show="changed">
            Changed {list.changed}
          </Segment>
          <Segment id="all" className="flex-none" data-show="all">
            All {list.total}
          </Segment>
        </SegmentedButton>
      )}
      {list.groups.map((g) => (
        <section key={g.group ?? ''} className="flex min-w-0 flex-col" data-setting-heading={g.group ?? undefined}>
          {g.group !== null && (
            <Title size="small" component="h3" className="flex flex-wrap items-baseline gap-2 border-b border-outline-variant pb-1">
              {g.group}
              <Body size="small" component="span" className="text-on-surface-variant">
                {g.atDefault} at default
              </Body>
            </Title>
          )}
          {g.names.map((name) => {
            const read = reads.find((r) => r.name === name);
            const description = template.spec.parameters[name]?.description ?? '';
            return read === undefined ? null : (
              <SettingRow key={name} read={read} description={description} factory={factory.name} version={version} />
            );
          })}
        </section>
      ))}
    </div>
  );
}
