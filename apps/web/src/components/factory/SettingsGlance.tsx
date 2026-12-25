/**
 * The status line under a factory's name on its settings: Template, Programs, Nemia and Access, each a small label over its value, with a
 * hairline between items, and each a link that opens its tab. Template and Programs are drawn for a factory made from a template alone.
 */
import { Body, Label } from '@/components/ui/ds';
import type { Program } from 'objects';
import { RankTag, TextLink } from '@/components/look';
import type { Factory } from '@/lib/api/factories';
import { ink } from '@/lib/meaning';
import { rankOn } from '@/lib/rank';
import { ACCESS_WORDS } from '@/lib/words';

/** The template's source as a person reads it: without the `builtin:` it is named by. */
const sourceWord = (source: string) => source.replace(/^builtin:/, '');

/** One item: its label over its value, a link to the tab it opens. */
function Item({ name, label, tab, children }: { name: string; label: string; tab?: 'template'; children: React.ReactNode }) {
  return (
    <TextLink
      to="/factories/$factory/settings"
      params={{ factory: name }}
      search={tab === undefined ? {} : { tab }}
      data-glance={label.toLowerCase()}
      className="flex min-w-0 flex-col gap-0.5 py-1 @3xl/page:px-4 @3xl/page:first:pl-0"
    >
      <Label component="span" size="small" className="text-on-surface-variant">
        {label}
      </Label>
      <Body component="span" size="medium" className="[overflow-wrap:anywhere]">
        {children}
      </Body>
    </TextLink>
  );
}

/**
 * The factory's status line. `programs` is what its template keeps running, undefined while it is read; `nemiaOn` whether a binding
 * names Nemia in it.
 */
export function SettingsGlance({
  factory,
  programs,
  nemiaOn,
}: {
  factory: Pick<Factory, 'name' | 'template' | 'upgrade' | 'access'>;
  programs: readonly Program[] | undefined;
  nemiaOn: boolean;
}) {
  const { template, upgrade } = factory;
  const down = programs?.filter((p) => p.status?.phase === 'Down').length ?? 0;
  const running = programs?.filter((p) => p.status?.phase === 'Running').length ?? 0;
  return (
    <div
      data-settings-glance
      className="flex flex-wrap gap-x-8 gap-y-2 @3xl/page:gap-x-0 @3xl/page:divide-x @3xl/page:divide-outline-variant"
    >
      {template !== null && (
        <Item name={factory.name} label="Template" tab="template">
          {sourceWord(template.source)} {upgrade?.from ?? template.version}{' '}
          {upgrade !== null ? (
            <span className={ink.yours}>Upgrading to {upgrade.to}</span>
          ) : template.applied === null ? (
            <span className="text-on-surface-variant">Not applied</span>
          ) : (
            <span className="text-on-surface-variant">Applied</span>
          )}
        </Item>
      )}
      {template !== null && programs !== undefined && (
        <Item name={factory.name} label="Programs">
          {down > 0 ? <span className={ink.failure}>{down} down</span> : <>{running} running</>}
        </Item>
      )}
      <Item name={factory.name} label="Nemia">
        {nemiaOn ? 'On' : 'Off'}
      </Item>
      <Item name={factory.name} label="Access">
        <RankTag {...rankOn('access', factory.access)}>{ACCESS_WORDS[factory.access]}</RankTag>
      </Item>
    </div>
  );
}
