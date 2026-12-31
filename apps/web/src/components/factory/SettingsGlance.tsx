/**
 * The status line under a factory's name on its settings: Template, Programs, Nemia and Access, each a small label over its value, with a
 * hairline between items, and each a link that opens its tab; then what its runs hold on the disk, and the runs that hold the most.
 * Template and Programs are drawn for a factory made from a template alone.
 */
import { Body, Label } from 'ui/ds';
import {
  bytesWords,
  type FactoryStorage,
  filesWords,
  foldersWords,
  keptDaysWords,
  type Program,
  type Retention,
  RETENTION_CLOCKS,
  STORAGE_LEAVES_OUT,
} from 'objects';
import { RankTag, RouteLink, TextLink } from '@/components/look';
import type { Factory } from '@/lib/api/factories';
import { ink } from 'ui/facts/meaning';
import { rankOn } from 'ui/facts/rank';
import { ACCESS_WORDS, KEPT_WORDS } from '@/lib/words';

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

/** How long the factory's finished runs keep their folders and their transcripts, each with who set it. */
function Kept({ retention }: { retention: Retention }) {
  return (
    <ul aria-label="Kept" data-disk="kept" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
      {RETENTION_CLOCKS.map((clock) => (
        <li key={clock} className="max-w-full min-w-0 [overflow-wrap:anywhere]">
          {KEPT_WORDS[clock]} {keptDaysWords(retention[clock].days)} · set by {retention[clock].by}
        </li>
      ))}
    </ul>
  );
}

/**
 * What the factory's runs hold on the disk: their files and their folders apart, how long those are kept, then the largest runs, each a
 * link to its page.
 */
function Disk({ storage }: { storage: FactoryStorage }) {
  return (
    <Body component="div" size="small" data-glance-disk className="flex min-w-0 flex-col gap-1 text-on-surface-variant">
      <p className="m-0 flex flex-wrap gap-x-4 gap-y-1">
        <Label component="span" size="small">
          Disk
        </Label>
        <span data-disk="files">{filesWords(storage.products)}</span>
        <span data-disk="folders">{foldersWords(storage.byproducts)}</span>
        {storage.uploads.count > 0 && <span data-disk="uploads">{foldersWords(storage.uploads)} given</span>}
      </p>
      <Kept retention={storage.retention} />
      {storage.largest.length > 0 && (
        <ul aria-label="Largest runs" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
          {storage.largest.map(({ run, size }) => (
            <li key={run} className="max-w-full min-w-0 [overflow-wrap:anywhere]">
              <RouteLink to="/runs/$runId" params={{ runId: run }} className="font-mono underline underline-offset-2">
                {run}
              </RouteLink>{' '}
              {bytesWords(size)}
            </li>
          ))}
        </ul>
      )}
      <p className="m-0">{STORAGE_LEAVES_OUT}</p>
    </Body>
  );
}

/**
 * The factory's status line. `programs` is what its template keeps running, undefined while it is read; `nemiaOn` whether a binding
 * names Nemia in it; `storage` is what its runs hold on the disk, undefined while it is read.
 */
export function SettingsGlance({
  factory,
  programs,
  nemiaOn,
  storage,
}: {
  factory: Pick<Factory, 'name' | 'template' | 'upgrade' | 'access'>;
  programs: readonly Program[] | undefined;
  nemiaOn: boolean;
  storage: FactoryStorage | undefined;
}) {
  const { template, upgrade } = factory;
  const down = programs?.filter((p) => p.status?.phase === 'Down').length ?? 0;
  const running = programs?.filter((p) => p.status?.phase === 'Running').length ?? 0;
  return (
    <div className="flex min-w-0 flex-col gap-3">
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
      {storage && <Disk storage={storage} />}
    </div>
  );
}
