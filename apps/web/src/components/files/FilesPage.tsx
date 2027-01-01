/**
 * The files the steps of every run left, kept, removed or lost, whether or not their run is still there: filters written to the page's
 * address, what all that match come to, and the files a page at a time, each opened, downloaded or removed from its row. It reads the
 * list's rows alone, and no file until one is opened. The api's list is not watched, so the page is as of its visit, which it says.
 *
 * What moves: a file that is removed and leaves the list fades and folds, and the rows under it close the gap. Another filter and Show
 * more draw the list again at once.
 */
import { useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { Product, ProductList } from 'objects';
import { CutFrame, PendingButton, ReadTrouble, Rereading } from '@/components/look';
import { Body, Button, Skeleton } from 'ui/ds';
import { focusRing } from 'ui/ds/utils';
import { Moving, MovingGroup, Reading, Refusal, useEmptied } from 'ui/parts';
import { productsQuery } from '@/lib/api/products';
import { cameFrom, filesAsked, type FilesSearch, totalsOf, totalsSaid } from '@/lib/files';
import { readShown } from '@/lib/readShown';
import { FileFilters, type FilesMove } from './FileFilters';
import { FileRow } from './FileRow';

/** What takes every filter off. */
const NO_FILTER: FilesMove = { namespace: undefined, from: undefined, run: undefined, state: undefined, owner: undefined };

/** The shape of the list while it is first read. */
const FilesReading = () => (
  <Reading label="Reading files…" className="flex flex-col gap-3">
    {['a', 'b', 'c', 'd'].map((row) => (
      <Skeleton key={row} shape="rectangle" className="h-14 w-full" />
    ))}
  </Reading>
);

/** What all the files that match come to, and that the list is as of the visit. */
function Totals({ totals }: { totals: ProductList['metadata']['totals'] }) {
  return (
    <Body size="medium" component="p" className="flex flex-wrap gap-x-3">
      <span data-files-totals>{totalsSaid(totalsOf(totals))}</span>
      <span className="text-on-surface-variant">Reload for newer files.</span>
    </Body>
  );
}

/** The list's rows, and its empty form once the last has gone. */
function Rows({
  files,
  view,
  filtered,
  onMove,
  onRemoved,
}: {
  files: readonly Product[];
  view: string;
  filtered: boolean;
  onMove: (to: FilesMove) => void;
  onRemoved: (after: Product) => void;
}) {
  const { drawn, onExited } = useEmptied(files.length, view);
  if (drawn)
    return (
      <div data-files-none className="flex flex-wrap items-center gap-3">
        <Body size="medium" component="p" colorRole="on-surface-variant">
          No files
        </Body>
        {filtered && (
          <Button variant="outlined" size="xsmall" onPress={() => onMove(NO_FILTER)}>
            Clear filters
          </Button>
        )}
      </div>
    );
  return (
    <CutFrame>
      <ul className="@container/files m-0 list-none p-0">
        <MovingGroup view={view} onExited={onExited}>
          {files.map((file) => (
            <Moving
              as="li"
              moved="row"
              key={file.metadata.name}
              data-file={file.metadata.name}
              tabIndex={-1}
              className={focusRing({ className: 'border-t border-outline-variant -outline-offset-2 first:border-t-0' })}
            >
              <FileRow
                file={file}
                onFactory={() => {
                  const { name, deleted } = cameFrom(file);
                  onMove(deleted ? { from: name, namespace: undefined } : { namespace: name, from: undefined });
                }}
                onRemoved={onRemoved}
              />
            </Moving>
          ))}
        </MovingGroup>
      </ul>
    </CutFrame>
  );
}

/** What reads the next page of the list. */
const ShowMore = ({ reading, onPress }: { reading: boolean; onPress: () => void }) => (
  <div>
    <PendingButton variant="outlined" size="xsmall" data-files-more pending={reading} onPress={onPress}>
      {reading ? 'Reading…' : 'Show more'}
    </PendingButton>
  </div>
);

/** The row after `row` that stays, or null where it is the last. */
const rowAfter = (row: Element | null) => {
  let next = row?.nextElementSibling ?? null;
  while (next?.hasAttribute('data-leaving')) next = next.nextElementSibling;
  return next;
};

/**
 * The Files page. Once a file is removed the focus goes to its row where it stays, else to the next, else to the list; a filter pressed in
 * the list puts it on the list, since the row pressed goes. The rows drawn are the last answer's until the next one comes, so what they are
 * a view of (`drawn`) changes with them, and a list that does not read again stays, saying so.
 * @param props.search The page's search (`filesSearch`).
 * @param props.onMove Writes a filter to the page's address.
 */
export function FilesPage({ search, onMove }: { search: FilesSearch; onMove: (to: FilesMove) => void }) {
  const asked = filesAsked(search);
  const read = useInfiniteQuery(productsQuery(asked));
  const list = useRef<HTMLElement>(null);
  const pages = read.data?.pages ?? [];
  const files = pages.flatMap((page) => page.items);
  const totals = pages.at(-1)?.metadata.totals;
  const failed = read.isError && read.data === undefined;
  const shown = readShown({ asked: true, failed, answer: read.data ? { content: true, current: !read.isPlaceholderData } : null });
  const more = read.hasNextPage && !read.isPlaceholderData;
  const filtered = asked.namespace !== null || asked.fieldSelector !== undefined;
  const key = JSON.stringify(asked);
  const [drawn, setDrawn] = useState(key);
  if (drawn !== key && !read.isPlaceholderData) setDrawn(key);
  const fromList = (to: FilesMove) => {
    list.current?.focus();
    onMove(to);
  };
  const onRemoved = (after: Product) => {
    const row = list.current?.querySelector(`[data-file="${CSS.escape(after.metadata.name)}"]`) ?? null;
    const stays = after.status.owner === 'present' && (search.state === undefined || search.state === after.status.state);
    const to = stays ? row : rowAfter(row);
    (to instanceof HTMLElement ? to : list.current)?.focus();
  };
  return (
    <article data-files-page={shown} className="flex min-w-0 flex-col gap-6">
      <FileFilters search={search} files={files} partial={more || filtered} onMove={onMove} />
      <section ref={list} data-files-list aria-label="Files" tabIndex={-1} className={focusRing({ className: 'min-w-0' })}>
        {shown === 'trouble' && read.error && <Refusal error={read.error} not="Not listed" />}
        {shown === 'reading' && <FilesReading />}
        {(shown === 'content' || shown === 'rereading') && totals && (
          <Rereading rereading={shown === 'rereading'} label="Reading files…" className="flex flex-col gap-4">
            <Totals totals={totals} />
            <Rows files={files} view={`${drawn} ${pages.length}`} filtered={filtered} onMove={fromList} onRemoved={onRemoved} />
            {read.isError && <ReadTrouble what={read.isFetchNextPageError ? 'more files' : 'the files again'} error={read.error} />}
            {more && <ShowMore reading={read.isFetchingNextPage} onPress={() => void read.fetchNextPage()} />}
          </Rereading>
        )}
      </section>
    </article>
  );
}
