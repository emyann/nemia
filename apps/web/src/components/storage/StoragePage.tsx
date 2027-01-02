/**
 * The Storage page: what is free, what Nemia holds, what leaves on its own and what is the person's to decide; the store as a map by kind,
 * and beside it, on the same scale, what the last scan found outside the store, or the block that starts one; the two lists that say when
 * things leave and what only a person removes; and how long finished runs are kept, with the way to change it. It asks the api for two
 * reads (`storageQuery`, `scanQuery`). Nothing moves but the folds, the Change menu and what a press of the scan's changes
 * (`StorageScan`): a new reading is drawn in place.
 */
import { useQuery } from '@tanstack/react-query';
import type { ScanResult, StorageFate, StoreStorage } from 'objects';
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
import { notCounted, scanBlocks, scanShown } from '@/lib/storageScan';
import { Body, Button, Headline, Label, Menu, Skeleton, Title } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { FileName, Instant, Reading, Refusal } from 'ui/parts';
import { NotCountedList, ScanBlock, ScanLine, useFocusOnPress, useScan } from './StorageScan';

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

/** What Nemia takes and what that covers: the store alone, or the store and what the last scan found beside it. */
const nemiaOf = (store: number | null, last: ScanResult | null) =>
  last === null || store === null
    ? { size: sizeOr(store), beside: 'the store alone' }
    : { size: roundSize(store + last.bytes), beside: `${roundSize(store)} in the store, ${roundSize(last.bytes)} beside it` };

/** How many things are the person's to decide, in the store and, after a scan, beside it. */
const yoursWords = (store: readonly StorageBlock[], beside: readonly StorageBlock[], last: ScanResult | null) => {
  const inStore = `${store.length} thing${store.length === 1 ? '' : 's'} in the store`;
  return last === null ? inStore : `${inStore}, ${beside.length} beside it`;
};

/** The four figures, two by two, four in a row once there is room. */
function Figures({
  storage,
  blocks,
  beside,
  last,
}: {
  storage: StoreStorage;
  blocks: readonly StorageBlock[];
  beside: readonly StorageBlock[];
  last: ScanResult | null;
}) {
  const [inStore, outside] = [fated(blocks, 'Yours'), fated(beside, 'Yours')];
  return (
    <div className="grid grid-cols-2 gap-3 @3xl/page:grid-cols-4 @3xl/page:gap-4">
      <Figure name="Free" size={sizeOr(storage.free)} beside={storage.size === null ? 'on this disk' : `of ${roundSize(storage.size)}`} />
      <Figure name="Nemia" {...nemiaOf(storage.bytes, last)} />
      <Figure name="Leaves on its own" size={roundSize(bytesIn(fated(blocks, 'Leaves')))} beside="from the store, as runs age" />
      <Figure
        name="Yours to decide"
        size={roundSize(bytesIn([...inStore, ...outside]))}
        beside={yoursWords(inStore, outside, last)}
        yours={inStore.length + outside.length > 0}
      />
    </div>
  );
}

/** A heading with what it comes to at the end of its line. */
const TotalHead = ({ name, total, yours = false }: { name: string; total: string; yours?: boolean }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
    <Label size="large" component="h2" className={cn('m-0 uppercase', yours && 'text-yours')}>
      {name}
    </Label>
    <Body size="medium" component="span" className="shrink-0 font-mono">
      {total}
    </Body>
  </div>
);

/** One row of a list: a block's name, what it holds, what else is to say of it and when it leaves, and its size. */
const Row = ({ block: { name, holds, notes = [], when, bytes } }: { block: StorageBlock }) => (
  <li data-storage-row={name} className="flex items-center justify-between gap-3 border-b border-outline-variant py-2.5">
    <div className="flex min-w-0 flex-col">
      <Title size="small" component="span" className="min-w-0">
        <FileName name={name} />
      </Title>
      <Body size="medium" component="span" colorRole="on-surface-variant" className="wrap-anywhere">
        {[holds, ...notes, when].filter((part) => part !== undefined).join(' · ')}
      </Body>
    </div>
    <Body size="medium" component="span" className="shrink-0 font-mono">
      {sizeOr(bytes)}
    </Body>
  </li>
);

/** A quiet line. */
const Quiet = ({ children }: { children: ReactNode }) => (
  <Body size="medium" component="p" colorRole="on-surface-variant" className="m-0 min-w-0 wrap-anywhere">
    {children}
  </Body>
);

/** Some rows of a list. */
const Rows = ({ blocks }: { blocks: readonly StorageBlock[] }) => (
  <ul className="m-0 list-none p-0">
    {blocks.map((block) => (
      <Row key={block.id} block={block} />
    ))}
  </ul>
);

/**
 * A list of what has one fate, the largest first, with its total and what it `covers`; the rows past `most` folded into one that opens them
 * in place.
 */
function FateList({
  name,
  covers,
  blocks,
  most,
  yours,
}: {
  name: string;
  covers: string;
  blocks: readonly StorageBlock[];
  most?: number;
  yours?: boolean;
}) {
  const rest = blocks.slice(most ?? blocks.length);
  return (
    <section data-storage-list={name} className="flex min-w-0 flex-col gap-1">
      <TotalHead name={name} total={roundSize(bytesIn(blocks))} yours={yours === true && blocks.length > 0} />
      <Quiet>{covers}</Quiet>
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
          <Quiet>{words}</Quiet>
          <Change factories={live} />
        </div>
      )}
      {deleted.map(({ factory, days }) => (
        <Quiet key={factory}>{`${factory}: ${daysWords(days)} · deleted factory`}</Quiet>
      ))}
      {said.length === 0 && <Quiet>Nothing leaves by age on this server</Quiet>}
    </section>
  );
}

/** When the reading was taken, and how many names it could not read. */
const Measured = ({ at, unread }: { at: string; unread: number | null }) => (
  <Body size="medium" component="p" colorRole="on-surface-variant" className="m-0">
    Measured <Instant at={at} />
    {unread ? ` · ${unread} name${unread === 1 ? '' : 's'} not read` : ''}
  </Body>
);

/** A side's blocks as the map draws them. */
const toneBlocks = (blocks: readonly StorageBlock[]) => mapBlocks(blocks).map(({ fate, ...block }) => ({ ...block, tone: TONE[fate] }));

/** A line in the place of a map there is none of. */
const NoMap = ({ children }: { children: ReactNode }) => (
  <Body size="large" component="p" className="m-0">
    {children}
  </Body>
);

/** The store's side: its map, or that nothing has measured it. */
const storeSide = (storage: StoreStorage, blocks: readonly StorageBlock[]) =>
  storage.at === null
    ? { id: 'store', head: <TotalHead name="The store" total="Not measured" />, instead: <NoMap>Not measured yet.</NoMap> }
    : {
        id: 'store',
        head: <TotalHead name="The store" total={sizeOr(storage.bytes)} />,
        label: 'Store by kind',
        blocks: toneBlocks(blocks),
      };

/** What a scan is read and asked by. */
type Scanner = ReturnType<typeof useScan>;

/** What the page draws of the scan, once it has been read. */
const shownOf = ({ scan }: Scanner) => (scan === undefined ? undefined : scanShown(scan.phase, scan.last !== null));

/** The side beside the store: what the last whole scan found, the block that starts one, or where the read of it stands. */
const besideSide = (scanner: Scanner, blocks: readonly StorageBlock[]) => {
  const { scan, error } = scanner;
  const shown = shownOf(scanner);
  const side = { id: 'beside' };
  if (scan === undefined || shown === undefined)
    return {
      ...side,
      head: <TotalHead name="Beside it" total={error === null ? '' : 'Not read'} />,
      instead: error === null ? <Skeleton className="h-60" /> : <Refusal error={error} not="Not read" />,
    };
  if (scan.last === null)
    return {
      ...side,
      head: <TotalHead name="Beside it" total="Not scanned" />,
      instead: <ScanBlock scanner={{ ...scanner, scan }} shown={shown} />,
    };
  const head = <TotalHead name="Beside it" total={roundSize(scan.last.bytes)} />;
  if (bytesIn(blocks) > 0) return { ...side, head, label: 'Beside the store', blocks: toneBlocks(blocks) };
  const isEmpty = scan.last.folders.length === 0;
  return { ...side, head, instead: <NoMap>{isEmpty ? 'Nothing is beside the store.' : 'Nothing beside the store has a size.'}</NoMap> };
};

/** When the store was measured, and the last scan's line beside it, once there is a result. */
function Heads({ storage, scanner }: { storage: StoreStorage; scanner: Scanner }) {
  const { scan } = scanner;
  const shown = shownOf(scanner);
  const last = scan?.last ?? null;
  if (storage.at === null && last === null) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      {storage.at !== null && <Measured at={storage.at} unread={storage.unread} />}
      {scan !== undefined && shown !== undefined && last !== null && <ScanLine scanner={{ ...scanner, scan }} shown={shown} last={last} />}
    </div>
  );
}

/** The blocks with the largest first, of the store and beside it alike. */
const together = (blocks: readonly StorageBlock[], beside: readonly StorageBlock[]) =>
  [...blocks, ...beside].sort((a, b) => (b.bytes ?? -1) - (a.bytes ?? -1));

/** What is the person's to decide and what leaves, each list with what it covers, and how long runs are kept. */
const Lists = ({
  storage,
  blocks,
  beside,
  last,
}: {
  storage: StoreStorage;
  blocks: readonly StorageBlock[];
  beside: readonly StorageBlock[];
  last: ScanResult | null;
}) => (
  <div className="flex min-w-0 flex-col gap-6">
    <FateList
      name="Yours to decide"
      covers={last === null ? 'The store alone' : 'The store and beside it'}
      blocks={fated(together(blocks, beside), 'Yours')}
      most={ROWS}
      yours
    />
    <FateList name="Leaves on its own" covers="The store alone" blocks={fated(blocks, 'Leaves')} />
    <Retention parts={storage.parts} />
  </div>
);

/** A reading, with the scan beside it; before the store is measured, the maps alone, with no figure and no list. */
function Shown({ storage, scanner }: { storage: StoreStorage; scanner: Scanner }) {
  const last = scanner.scan?.last ?? null;
  const blocks = storageBlocks(storage.parts);
  const beside = scanBlocks(last?.folders ?? []);
  const isMeasured = storage.at !== null;
  const held = { storage, blocks, beside, last };
  return (
    <>
      <Heads storage={storage} scanner={scanner} />
      {isMeasured && <Figures {...held} />}
      <div className={cn('grid gap-x-8 gap-y-8', isMeasured && '@5xl/page:grid-cols-[minmax(0,1fr)_22rem]')}>
        <div className="flex min-w-0 flex-col gap-4">
          <SpaceLegend {...(scanner.scan?.last === null ? { dashed: 'Not scanned' } : {})} />
          <SpaceMap sides={[storeSide(storage, blocks), besideSide(scanner, beside)]} />
          <NotCountedList items={notCounted(storage.parts, last)} />
        </div>
        {isMeasured && <Lists {...held} />}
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
  const scanner = useScan();
  const page = useFocusOnPress(data === undefined ? undefined : shownOf(scanner)?.press);
  const answer = data === undefined ? null : { content: data.at !== null, current: true };
  const shown = readShown({ asked: true, failed: isError && data === undefined, answer });
  return (
    <article {...page} data-storage-page={shown} className="flex min-w-0 flex-col gap-6">
      {shown === 'trouble' && error && <Refusal error={error} not="Not read" />}
      {shown === 'reading' && <StorageReading />}
      {data !== undefined && <Shown storage={data} scanner={scanner} />}
      {isError && data !== undefined && <ReadTrouble what="the storage again" error={error} />}
      {scanner.error !== null && scanner.scan !== undefined && <ReadTrouble what="the scan again" error={scanner.error} />}
    </article>
  );
}
