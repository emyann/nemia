/**
 * The files a step left that its closeout did not name, read a page at a time from the api once this is drawn: what its files folder comes
 * to in one line, each file as a chip that opens the viewer, one whose bytes are gone as a row that says which it is, and Show more
 * where another page is left, whose files come in under the last ones as one group; a page that held only files the closeout named is read
 * past by itself. The files of a folder step's own folder come first.
 */
import { useEffect } from 'react';
import { bytesWord } from 'ui/facts/bytesWord';
import type { StepFiles as Page } from 'objects';
import { Body, Skeleton } from 'ui/ds';
import { Moving, MovingGroup, Reading } from 'ui/parts';
import { PendingButton, ReadTrouble } from '@/components/look';
import type { StepView } from '@/lib/runView';
import { notNamed, stepFilesOf } from '@/lib/stepPart';
import { useStepFiles } from '@/lib/useStepFiles';
import { FileChips } from './HandedOn';

/** What the folder comes to: how many files, the size of those kept, and how many are gone, where some are. */
const totalsSaid = ({ count, size, gone }: Pick<Page, 'count' | 'size' | 'gone'>) =>
  [`${count} ${count === 1 ? 'file' : 'files'}`, bytesWord(size), ...(gone > 0 ? [`${gone} gone`] : [])].join(' · ');

/** The pages of the step's files folder. */
function FolderPages({ run, step }: { run: string; step: StepView }) {
  const { data, error, hasNextPage, isFetching, isFetchingNextPage, fetchNextPage } = useStepFiles(run, step);
  const last = data?.pages.at(-1);
  const nothingElse = last !== undefined && notNamed(step, last.items).length === 0;
  const readsOn = nothingElse && hasNextPage && !isFetching && !error;
  useEffect(() => {
    if (readsOn) void fetchNextPage();
  }, [readsOn, fetchNextPage]);
  if (!data)
    return error ? (
      <ReadTrouble what="its files" error={error} />
    ) : (
      <Reading label="Reading files…">
        <Skeleton shape="rectangle" className="h-8 w-full max-w-sm" />
      </Reading>
    );
  return (
    <>
      {last && (
        <Body size="medium" component="p" colorRole="on-surface-variant" data-files-totals className="m-0">
          {totalsSaid(last)}
        </Body>
      )}
      <MovingGroup>
        {data.pages.map((page, at) => (
          <Moving key={at} moved="row" folds={false} data-files-page>
            <FileChips files={notNamed(step, page.items)} run={run} step={step.name} />
          </Moving>
        ))}
      </MovingGroup>
      {error && <ReadTrouble what="more of its files" error={error} />}
      {hasNextPage && (
        <div>
          <PendingButton variant="outlined" size="xsmall" data-files-more pending={isFetchingNextPage} onPress={() => void fetchNextPage()}>
            {isFetchingNextPage ? 'Reading…' : 'Show more'}
          </PendingButton>
        </div>
      )}
    </>
  );
}

/**
 * The files the step left unnamed, or why they could not be read.
 * @param props.run The run's id.
 * @param props.step The step, as the run's view has it.
 */
export function StepFiles({ run, step }: { run: string; step: StepView }) {
  const { unnamed } = stepFilesOf(step);
  const { count = 0, deeper = false, error = null } = step.products ?? {};
  return (
    <div data-step-files className="flex min-w-0 flex-col gap-3">
      {unnamed.length > 0 && <FileChips files={unnamed} run={run} step={step.name} />}
      {error !== null && (
        <Body size="medium" component="p" data-files-unread className="m-0 wrap-anywhere text-failure">
          {error}
        </Body>
      )}
      {(count > 0 || deeper) && <FolderPages run={run} step={step} />}
    </div>
  );
}
