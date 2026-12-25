/**
 * The runs a picker offers (the start form's runs to wait on and to read, a hold's runs to wait on): the runs not finished, read once as
 * the picker opens (`openRunsQuery`), then the finished runs a page at a time (`finishedPagesQuery`), one page more each time a person asks
 * (Show older). Never every run at once.
 */
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { judged } from './api/judged.ts';
import { finishedPagesQuery, openRunsQuery, type FinishedPage, type OpenRuns } from './api/runs.ts';
import { openRows } from './factory.ts';

/**
 * The runs a picker lists, off the open runs and the finished pages read so far: the runs that wait, those in flight and those joining
 * together, each judged, newest created first (a run the list could not judge has nothing to pick it by and is left out); then every
 * finished run of the pages in their order, each once and none already listed as open (a run that finished between the two reads, or a
 * page that slid).
 * @param open The runs not finished, as the open runs' read answered them: those that wait, those in flight and those joining.
 * @param pages The finished runs' pages read so far, newest first.
 */
export function pickedOf(open: OpenRuns, pages: readonly FinishedPage[]) {
  const opened = openRows(open)
    .filter(judged)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  const seen = new Set(opened.map((run) => run.id));
  const finished = pages
    .flatMap((page) => page.runs)
    .filter((run) => {
      if (seen.has(run.id)) return false;
      seen.add(run.id);
      return true;
    });
  return { open: opened, finished };
}

/**
 * The runs a picker offers while it is open: `open` and `finished` as `pickedOf` orders them, each empty until both reads answer; `more`
 * while the finished runs have an older page, and `older()` asks for it, `olderReading` while it is read; `reading` until both answer;
 * `error` the first read's refusal. The open runs are read as the picker opens, not on the list's beat; the feed and a write read both
 * again.
 */
export function usePickerRuns() {
  const open = useQuery({ ...openRunsQuery(), refetchInterval: false });
  const pages = useInfiniteQuery(finishedPagesQuery());
  const picked = open.data && pages.data ? pickedOf(open.data, pages.data.pages) : { open: [], finished: [] };
  return {
    ...picked,
    more: pages.hasNextPage,
    older: () => {
      if (pages.hasNextPage && !pages.isFetchingNextPage) void pages.fetchNextPage();
    },
    olderReading: pages.isFetchingNextPage,
    reading: !open.data || !pages.data,
    error: open.error ?? pages.error,
  };
}
