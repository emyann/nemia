import { useState } from 'react';
import type { FactorySettings, Template } from 'objects';
import { useQuery } from '@tanstack/react-query';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Moving, MovingGroup, Reading, ReadingLines } from '@/components/look';
import { Body, Segment, SegmentedButton, Title } from '@/components/ui/ds';
import type { Factory } from '@/lib/api/factories';
import { factorySettingsQuery } from '@/lib/api/settings';
import { settingsShown, type SettingsShow } from '@/lib/template-inspector/templateInspector';
import { PressLine, SettingEdit } from '../../setting/SettingEdit';
import { settingReads } from './model';
import { ViewHead } from './parts';

/** One group: its heading, where it has one, and its settings, each edited in its row; none until the factory's settings are read. */
function GroupRows({
  group,
  read,
  view,
  onCleared,
}: {
  group: ReturnType<typeof settingsShown>['groups'][number];
  read: FactorySettings | undefined;
  view: string;
  onCleared: ((saved: { name: string; proposal: string }) => void) | undefined;
}) {
  return (
    <>
      {group.group !== null && (
        <Title size="small" component="h3" className="flex flex-wrap items-baseline gap-2 border-b border-outline-variant pb-1">
          {group.group}
          <Body size="small" component="span" className="text-on-surface-variant">
            {group.atDefault} at default
          </Body>
        </Title>
      )}
      <MovingGroup view={view}>
        {group.names.flatMap((name) => {
          const setting = read?.settings.find((one) => one.name === name);
          if (read === undefined || setting === undefined) return [];
          return [
            <Moving key={name} moved="row">
              <SettingEdit read={read} setting={setting} onCleared={onCleared} />
            </Moving>,
          ];
        })}
      </MovingGroup>
    </>
  );
}

/**
 * The inspector's view of the settings: "N of M changed", a Changed/All switch (gone when nothing changed) and the settings under the
 * groups the template names, in the order it first names them; a template that names none reads as a flat list. Each is edited in its row
 * (`SettingEdit`); one put back to its default folds out of the changed ones, and a line over the list says it was saved.
 * @param props.template The template, for its parameters.
 * @param props.factory The factory, for the values it holds.
 */
export function SettingsView({ template, factory }: { template: Template; factory: Factory }) {
  const { data: read, error } = useQuery(factorySettingsQuery(factory.name));
  const held = read?.settings.flatMap(({ name, value }) => (value === null ? [] : [[name, value] as const]));
  const reads = settingReads(template, held === undefined ? (factory.template?.settings ?? {}) : Object.fromEntries(held));
  const [saved, setSaved] = useState<{ name: string; proposal: string } | null>(null);
  const [show, setShow] = useState<SettingsShow>('changed');
  const list = settingsShown(reads, show);
  const asked = list.changed > 0 ? show : 'all';
  return (
    <div className="flex min-w-0 flex-col gap-4" data-template-view="settings">
      <ViewHead
        factory={factory.name}
        label="Settings"
        trail={[{ node: 'template', name: template.metadata.name }]}
        title={list.changed > 0 ? `${list.changed} of ${list.total} changed` : `${list.total} settings`}
      >
        New runs only.
      </ViewHead>
      {error !== null && <ReadTrouble what="the settings" error={error} />}
      {read === undefined && error === null && (
        <Reading label="Reading the settings…">
          <ReadingLines widths={['w-full', 'w-5/6', 'w-full']} />
        </Reading>
      )}
      {read !== undefined && reads.some(({ name }) => !read.settings.some((one) => one.name === name)) && (
        <Body size="small" component="p" className="wrap-anywhere text-failure" data-settings-unread>
          Not every setting could be read: {read.unread.map(({ file, message }) => `${file}: ${message}`).join(' ')}
        </Body>
      )}
      {saved !== null && (
        <PressLine factory={factory.name} proposal={saved.proposal} data-setting-saved={saved.name}>
          <span className="font-mono">{saved.name}</span> saved.
        </PressLine>
      )}
      {list.changed > 0 && (
        <SegmentedButton
          aria-label="Which settings"
          className="w-auto flex-none self-start"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[asked]}
          onSelectionChange={(keys) => {
            setSaved(null);
            setShow([...keys][0] === 'all' ? 'all' : 'changed');
          }}
        >
          <Segment id="changed" className="flex-none" data-show="changed">
            Changed {list.changed}
          </Segment>
          <Segment id="all" className="flex-none" data-show="all">
            All {list.total}
          </Segment>
        </SegmentedButton>
      )}
      <MovingGroup view={asked}>
        {list.groups.map((g) => (
          <Moving
            as="section"
            moved="row"
            key={g.group ?? ''}
            className="flex min-w-0 flex-col"
            data-setting-heading={g.group ?? undefined}
          >
            <GroupRows group={g} read={read} view={asked} onCleared={asked === 'changed' ? setSaved : undefined} />
          </Moving>
        ))}
      </MovingGroup>
    </div>
  );
}
