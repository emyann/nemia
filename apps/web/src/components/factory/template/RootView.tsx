import { useQuery } from '@tanstack/react-query';
import type { Template } from 'objects';
import { Body, Tag, Title } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Pending } from '@/components/look';
import { type Applied, hireRows, settingReads } from './model';
import { NodeLink, Section, ViewHead } from './parts';
import { conditionAmiss } from '@/lib/factories';
import type { Factory } from '@/lib/api/factories';
import { templatesQuery } from '@/lib/api/templates';
import { UpgradePreview } from './UpgradePreview';

/** A count of what the template brings, over its name. */
function Count({ name, n }: { name: string; n: number }) {
  return (
    <div className="flex min-w-24 flex-1 flex-col border border-outline-variant px-3 py-2" data-template-count={name}>
      <Title size="medium" component="span">
        {n}
      </Title>
      <Body size="small" component="span" className="text-on-surface-variant">
        {name}
      </Body>
    </div>
  );
}

/** A condition the daemon wrote of the factory's template: its type and state, why, and what it says; the failure's colour where amiss. */
function Condition({ condition }: { condition: NonNullable<Factory['template']>['conditions'][number] }) {
  const amiss = conditionAmiss(condition);
  return (
    <Body
      size="small"
      component="li"
      className="flex flex-wrap items-baseline gap-x-2 gap-y-1"
      data-condition={condition.type}
      data-condition-status={condition.status}
      data-amiss={amiss ? '' : undefined}
    >
      <Tag color={amiss ? 'error' : 'secondary'}>
        {condition.type} {condition.status}
      </Tag>
      <span className="font-medium">{condition.reason}</span>
      <span className="text-on-surface-variant">{condition.message}</span>
    </Body>
  );
}

/**
 * A change filed to the factory while the daemon has yet to apply it: the upgrade by its two versions where its template moves, else the
 * change alone.
 */
function Applying({ template: t }: { template: NonNullable<Factory['template']> }) {
  const moves = t.applied !== null && t.applied !== t.version;
  return (
    <div role="status" data-upgrade="applying" className="flex min-w-0 items-center gap-2">
      <Pending />
      <Body size="medium" component="span" className="min-w-0 break-words">
        {moves ? `Upgrading ${t.applied} → ${t.version}…` : 'Applying…'}
      </Body>
    </div>
  );
}

/**
 * What the factory's upgrade says: the change being applied, the upgrade waiting on the person, else the version Nemia has built in
 * beside the one applied, with the line that previews it. Where only its add-ons have other versions, the preview is of the version it
 * wants. A template from a folder has no newest release to compare, and says nothing of one.
 */
function UpgradeState({ factory, template }: { factory: Factory; template: Template | undefined }) {
  const { data: builtin } = useQuery(templatesQuery);
  const t = factory.template;
  if (t === null) return null;
  if (factory.apply === 'applying') return <Applying template={t} />;
  if (factory.upgrade !== null)
    return (
      <Body size="medium" component="p" data-upgrade="waiting" className="text-yours">
        Upgrading {factory.upgrade.from} → {factory.upgrade.to}: {factory.upgrade.conflicts.length}{' '}
        {factory.upgrade.conflicts.length === 1 ? 'conflict' : 'conflicts'}.
      </Body>
    );
  if (t.conditions.some((one) => one.type === 'Applied' && one.reason === 'AddOnDrift'))
    return (
      <div className="flex flex-col gap-2" data-upgrade="add-ons">
        <Title size="small" component="h3">
          New add-on versions
        </Title>
        <UpgradePreview factory={factory.name} ask={{ to: t.version }} />
      </div>
    );
  const name = t.source.replace(/^builtin:/, '');
  const now = builtin?.find((s) => s.metadata.name === name);
  const newest = now?.spec.version;
  const applied = t.applied ?? template?.spec.version ?? t.version;
  if (newest === undefined) return null;
  if (newest === applied)
    return (
      <Body size="medium" component="p" data-upgrade="newest">
        Up to date.
      </Body>
    );
  return (
    <div className="flex flex-col gap-2" data-upgrade="available">
      <Title size="small" component="h3">
        {name} <span className="font-mono">{applied}</span> → <span className="font-mono">{newest}</span>
      </Title>
      <UpgradePreview factory={factory.name} ask={{ to: newest }} />
    </div>
  );
}

/** What is the factory's own: the settings it changed and each hire that differs from the template's, each a link to its node. */
function YoursSection({ factory, template }: { factory: Factory; template: Template }) {
  const yours = hireRows(template, factory).filter((r) => r.yours);
  const reads = settingReads(template, factory.template?.settings ?? {});
  const changed = reads.filter((s) => s.value !== null && s.value !== s.fallback).length;
  return (
    <Section title="Yours" data-template-yours="">
      {changed === 0 && yours.length === 0 ? (
        <Body size="medium" component="p" className="text-on-surface-variant">
          None
        </Body>
      ) : (
        <ul className="flex flex-col gap-1">
          {changed > 0 && (
            <Body size="medium" component="li">
              <NodeLink factory={factory.name} node="settings">
                {changed} {changed === 1 ? 'setting' : 'settings'} changed
              </NodeLink>
            </Body>
          )}
          {yours.map((r) => (
            <Body size="medium" component="li" key={r.at} data-yours-hire={r.at}>
              <NodeLink factory={factory.name} node={`workflow:${r.at.split('/')[0]}`}>
                {r.at}
              </NodeLink>
              : <span className="font-mono">{r.agent}</span> (template:{' '}
              {r.template === null ? 'none' : <span className="font-mono">{r.template}</span>})
            </Body>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Where the template is read from and at what version, its upgrade state and the conditions the daemon wrote. */
function UpgradeSection({ factory, template }: { factory: Factory; template: Template | undefined }) {
  const t = factory.template;
  return (
    <Section title="Upgrade" data-template-upgrade="">
      {t !== null && (
        <Body size="medium" component="p" className="text-on-surface-variant">
          <code className="font-mono break-all">{t.source}</code> <span className="font-mono">{t.version}</span>
          {' · '}
          {t.applied === null ? (
            <span data-template-applied="">not rendered yet</span>
          ) : (
            <span data-template-applied={t.applied}>
              applied <span className="font-mono">{t.applied}</span>
            </span>
          )}
        </Body>
      )}
      <UpgradeState factory={factory} template={template} />
      {t !== null && t.conditions.length > 0 && (
        <ul className="flex flex-col gap-1">
          {t.conditions.map((c) => (
            <Condition key={c.type} condition={c} />
          ))}
        </ul>
      )}
    </Section>
  );
}

/** The counts of what the template brings, in tiles that wrap. */
function Counts({ template, settings }: { template: Template; settings: number }) {
  const { status } = template;
  return (
    <div className="flex flex-wrap gap-2">
      <Count name="Workflows" n={status.workflows.length} />
      <Count name="Agents" n={status.agents.length} />
      <Count name="Skills" n={status.skills.length} />
      <Count name="Programs" n={status.programs.length} />
      <Count name="Access" n={status.access.length} />
      <Count name="Settings" n={settings} />
    </div>
  );
}

/**
 * The inspector's view of the template itself: its description, counts of what it brings, what is the factory's own (settings changed,
 * hires that differ) and its upgrade state with the conditions the daemon wrote. Where the template cannot be read, the api's words
 * stand over the upgrade state.
 * @param props.applied What the api answered of the applied template, absent where its read was refused.
 * @param props.factory The factory.
 * @param props.refused What the refused read said, absent where it was read.
 */
export function RootView({ applied, factory, refused }: { applied: Applied | null; factory: Factory; refused: unknown }) {
  const t = factory.template;
  const template = applied?.template;
  return (
    <div className="flex min-w-0 flex-col gap-6" data-template-view="template">
      <ViewHead
        factory={factory.name}
        label="Template"
        trail={[]}
        title={
          <>
            {template?.metadata.name ?? t?.source.replace('builtin:', '')}{' '}
            <span className="text-on-surface-variant">{template?.spec.version ?? t?.version}</span>
          </>
        }
      >
        {template?.spec.description}
      </ViewHead>
      {refused !== null && <ReadTrouble what="the template" error={refused} />}
      {template !== undefined && (
        <>
          <Counts template={template} settings={Object.keys(template.spec.parameters).length} />
          <YoursSection factory={factory} template={template} />
        </>
      )}
      <UpgradeSection factory={factory} template={template} />
    </div>
  );
}
