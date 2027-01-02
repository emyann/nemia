/**
 * The Storage page: what is free, what Nemia holds, what leaves on its own and what is the person's to decide; the store as a map by kind;
 * the two lists that say when things leave and what only a person removes; and how long finished runs are kept, with the way to change it.
 * It asks the api for one read (`storageQuery`). Nothing moves but the folds and the Change menu: a new reading is drawn in place.
 */
import { useQuery } from '@tanstack/react-query';
import type { StorageFate, StoreStorage } from 'objects';
import type { ReactNode } from 'react';
import { CutFrame, Fold, ReadTrouble, SpaceLegend, SpaceMap, type SpaceTone } from '@/components/look';
import { placeHref } from '@/components/nav/nav';
import { factoriesQuery } from '@/lib/api/factories';
import { storageQuery } from '@/lib/api/storage';
import { readShown } from '@/lib/readShown';
import {
  bytesIn,
  daysWords,
  factoryDays,
  type FactoryDays,
  mapBlocks,
  retentionLine,
  roundSize,
  storageBlocks,
  type StorageBlock,
} from '@/lib/storage';
import { Body, Button, Headline, Label, Menu, Skeleton, Title } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { FileName, Instant, Reading, Refusal } from 'ui/parts';

/** How the map draws each fate. */
const TONE: Record<StorageFate, SpaceTone> = { Kept: 'kept', Leaves: 'leaves', Yours: 'yours' };

/** The most rows Yours to decide shows before the rest is folded. */
const ROWS = 8;

/** One figure on its plate: what it is of, the figure, and a word beside it. */
const Figure = ({ name, size, beside, yours = false }: { name: string; size: string; beside: string; yours?: boolean }) => (
  <CutFrame size={12}>
    <div data-storage-figure={name} className="flex min-w-0 flex-col gap-1 px-4 py-3">
      <Label size="medium" component="h2" colorRole="on-surface-variant" className="m-0 uppercase">
        {name}
      </Label>
      <p className="m-0 flex flex-col">
        <Headline size="small" component="span" className={cn('whitespace-nowrap', yours && 'text-yours')}>
          {size}
        </Headline>{' '}
        <Body size="medium" component="span" colorRole="on-surface-variant">
          {beside}
        </Body>
      </p>
    </div>
  </CutFrame>
);

/** A size the read gives, or that it did not read. */
const sizeOr = (bytes: number | null) => (bytes === null ? 'Not read' : roundSize(bytes));

/** The blocks of one fate. */
const fated = (blocks: readonly StorageBlock[], fate: StorageFate) => blocks.filter((block) => block.fate === fate);

/** The four figures, two by two, four in a row once there is room. */
function Figures({ storage, blocks }: { storage: StoreStorage; blocks: readonly StorageBlock[] }) {
  const yours = fated(blocks, 'Yours');
  return (
    <div className="grid grid-cols-2 gap-3 @3xl/page:grid-cols-4 @3xl/page:gap-4">
      <Figure name="Free" size={sizeOr(storage.free)} beside={storage.size === null ? 'on this disk' : `of ${roundSize(storage.size)}`} />
      <Figure name="Nemia" size={sizeOr(storage.bytes)} beside="the store alone" />
      <Figure name="Leaves on its own" size={roundSize(bytesIn(fated(blocks, 'Leaves')))} beside="as runs end and age" />
      <Figure
        name="Yours to decide"
        size={roundSize(bytesIn(yours))}
        beside={`${yours.length} thing${yours.length === 1 ? '' : 's'}`}
        yours={yours.length > 0}
      />
    </div>
  );
}

/** A heading with what it comes to at the end of its line. */
const TotalHead = ({ name, total, yours = false }: { name: string; total: string; yours?: boolean }) => (
  <div className="flex items-baseline justify-between gap-3">
    <Label size="large" component="h2" className={cn('m-0 uppercase', yours && 'text-yours')}>
      {name}
    </Label>
    <Body size="medium" component="span" className="shrink-0 font-mono">
      {total}
    </Body>
  </div>
);

/** One row of a list: a block's name, what it holds and when it leaves, and its size. */
const Row = ({ block: { name, holds, when, bytes } }: { block: StorageBlock }) => (
  <li data-storage-row={name} className="flex items-center justify-between gap-3 border-b border-outline-variant py-2.5">
    <div className="flex min-w-0 flex-col">
      <Title size="small" component="span" className="min-w-0">
        <FileName name={name} />
      </Title>
      <Body size="medium" component="span" colorRole="on-surface-variant" className="wrap-anywhere">
        {[holds, when].filter((part) => part !== undefined).join(' · ')}
      </Body>
    </div>
    <Body size="medium" component="span" className="shrink-0 font-mono">
      {sizeOr(bytes)}
    </Body>
  </li>
);

/** Some rows of a list. */
const Rows = ({ blocks }: { blocks: readonly StorageBlock[] }) => (
  <ul className="m-0 list-none p-0">
    {blocks.map((block) => (
      <Row key={block.id} block={block} />
    ))}
  </ul>
);

/** A list of what has one fate, the largest first, with its total; the rows past `most` folded into one that opens them in place. */
function FateList({ name, blocks, most, yours }: { name: string; blocks: readonly StorageBlock[]; most?: number; yours?: boolean }) {
  const rest = blocks.slice(most ?? blocks.length);
  return (
    <section data-storage-list={name} className="flex min-w-0 flex-col gap-1">
      <TotalHead name={name} total={roundSize(bytesIn(blocks))} yours={yours === true && blocks.length > 0} />
      {blocks.length === 0 ? (
        <Body size="medium" component="p" colorRole="on-surface-variant" className="m-0">
          Nothing
        </Body>
      ) : (
        <Rows blocks={blocks.slice(0, most)} />
      )}
      {rest.length > 0 && (
        <Fold name="storage-more" title={`and ${rest.length} more · ${roundSize(bytesIn(rest))}`}>
          <Rows blocks={rest} />
        </Fold>
      )}
    </section>
  );
}

/** The way to change the days: a link to the one factory's Settings, or a menu of the factories, each with its days. */
function Change({ factories }: { factories: readonly FactoryDays[] }) {
  const [only, ...others] = factories;
  if (only === undefined) return null;
  if (others.length === 0)
    return (
      <Button variant="outlined" size="small" href={placeHref('settings', only.factory)}>
        Change
      </Button>
    );
  return (
    <Menu
      placement="bottom end"
      triggerButton={
        <Button variant="outlined" size="small">
          Change
        </Button>
      }
      items={factories.map(({ factory, days }) => ({
        id: factory,
        label: `${factory} · ${daysWords(days)}`,
        href: placeHref('settings', factory),
      }))}
    />
  );
}

/** A quiet line of the retention. */
const Kept = ({ children }: { children: ReactNode }) => (
  <Body size="medium" component="p" colorRole="on-surface-variant" className="m-0 min-w-0 wrap-anywhere">
    {children}
  </Body>
);

/** What the line says of the days the factories keep, or undefined where none says any. */
const keptWords = (factories: readonly FactoryDays[]) => {
  const line = retentionLine(factories.map(({ days }) => days));
  if (line.says === 'Nothing') return undefined;
  return line.says === 'Differ' ? 'Days differ by factory' : `Kept ${daysWords(line.days)}`;
};

/**
 * How long finished runs are kept, and the way to change it. A factory the read names that is deleted is said by its own line, with no way
 * to a page it has not: the factories there are is what the frame's sidebar has already read, which nothing here asks for.
 */
function Retention({ parts }: { parts: StoreStorage['parts'] }) {
  const there = useQuery({ ...factoriesQuery, enabled: false }).data;
  const said = factoryDays(parts);
  const isThere = ({ factory }: FactoryDays) => there === undefined || there.some((one) => one.name === factory);
  const [live, deleted] = [said.filter(isThere), said.filter((one) => !isThere(one))];
  const words = keptWords(live);
  return (
    <section data-storage-retention aria-label="How long runs are kept" className="flex flex-col gap-2">
      {words !== undefined && (
        <div className="flex items-center justify-between gap-3">
          <Kept>{words}</Kept>
          <Change factories={live} />
        </div>
      )}
      {deleted.map(({ factory, days }) => (
        <Kept key={factory}>{`${factory}: ${daysWords(days)} · deleted factory`}</Kept>
      ))}
      {said.length === 0 && <Kept>Nothing leaves by age on this server</Kept>}
    </section>
  );
}

/** When the reading was taken, and how many names it could not read. */
const Measured = ({ at, unread }: { at: string; unread: number | null }) => (
  <Body size="medium" component="p" colorRole="on-surface-variant" className="m-0 @3xl/page:self-end">
    Measured <Instant at={at} />
    {unread ? ` · ${unread} name${unread === 1 ? '' : 's'} not read` : ''}
  </Body>
);

/** A reading, drawn whole. The map's grid has one column, which what stands beside the store joins as a second. */
function Shown({ storage, at }: { storage: StoreStorage; at: string }) {
  const blocks = storageBlocks(storage.parts);
  return (
    <>
      <Measured at={at} unread={storage.unread} />
      <Figures storage={storage} blocks={blocks} />
      <div className="grid gap-x-8 gap-y-8 @5xl/page:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <SpaceLegend />
          <div className="grid min-w-0 gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <TotalHead name="The store" total={sizeOr(storage.bytes)} />
              <SpaceMap
                label="The store by kind"
                blocks={mapBlocks(blocks).map(({ fate, ...block }) => ({ ...block, tone: TONE[fate] }))}
              />
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <FateList name="Yours to decide" blocks={fated(blocks, 'Yours')} most={ROWS} yours />
          <FateList name="Leaves on its own" blocks={fated(blocks, 'Leaves')} />
          <Retention parts={storage.parts} />
        </div>
      </div>
    </>
  );
}

/** The page's shape while its first read is out. */
const StorageReading = () => (
  <Reading label="Reading the storage…" className="flex flex-col gap-6">
    <div className="grid grid-cols-2 gap-3 @3xl/page:grid-cols-4">
      {['free', 'nemia', 'leaves', 'yours'].map((name) => (
        <Skeleton key={name} className="h-20" />
      ))}
    </div>
    <Skeleton className="h-120" />
  </Reading>
);

/** The Storage page. */
export function StoragePage() {
  const { data, error, isError } = useQuery(storageQuery);
  const answer = data === undefined ? null : { content: data.at !== null, current: true };
  const shown = readShown({ asked: true, failed: isError && data === undefined, answer });
  return (
    <article data-storage-page={shown} className="flex min-w-0 flex-col gap-6">
      {shown === 'trouble' && error && <Refusal error={error} not="Not read" />}
      {shown === 'reading' && <StorageReading />}
      {shown === 'nothing' && (
        <Body size="large" component="p" className="m-0">
          Not measured yet.
        </Body>
      )}
      {data !== undefined && data.at !== null && <Shown storage={data} at={data.at} />}
      {isError && data !== undefined && <ReadTrouble what="the storage again" error={error} />}
    </article>
  );
}
