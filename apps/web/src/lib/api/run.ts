/**
 * The reads of one run: its object (`GET /api/runs/:id`) and each step's tries and what it was told, read through the objects' client
 * (`objects.ts`) as `objects` defines them, and the run's lines — the commands a person types and where its workflow's page is, which
 * the api serves by hand beside the object, its timeline, where its time went, and what it changed. What the run's pages draw is
 * composed from them (`runViewOf`, `lib/runView.ts`).
 */
import { queryOptions } from '@tanstack/react-query';
import { pace } from '../feed.ts';
import { retryUnlessGone, readGone } from './gone.ts';
import { RunRecordRead, type Run, type StepTold, type StepTry } from 'objects';
import { followed } from './followed.ts';
import { call, partOf, read, runs, steps } from './objects.ts';

/** A step's lines beside its controls: its approval at its gate, a try in its session, and words said to it. */
export type { StepCommands, RunLines } from 'objects';

export { readGone } from './gone.ts';

/**
 * The run object, under the run's own key, which every event of the feed about the run reads again, exactly, and which the board polls
 * at `pace` while it does not follow the feed. A 404 is the run gone (`readGone`), not tried again.
 * @param id The run's id.
 */
export const runObjectQuery = (id: string) =>
  queryOptions({
    queryKey: ['runs', id],
    queryFn: ({ signal, client, queryKey }) =>
      runs.show(id, signal).then((run) => {
        const was = client.getQueryData<Run>(queryKey);
        return { ...run, status: { ...run.status, steps: followed(run.status.steps, was?.status.steps) } } satisfies Run;
      }),
    refetchInterval: () => pace(5_000),
    retry: retryUnlessGone,
  });

/**
 * Every try of a step, earliest first, the current one last, keyed by the step's state in the object (`stepStamp`): the feed never names
 * this key, so the tries are read again only when the step moves, and by a person's write that changes one (`runsMoved`). A step the api
 * has no tries of — a run gone — reads as none, for the object's read to say the run is gone.
 * @param id The run's id.
 * @param step The step's name.
 * @param stamp The stamp of the step's state in the object: a new one reads the tries again.
 */
export const stepTriesQuery = (id: string, step: string, stamp: string) =>
  queryOptions({
    queryKey: ['runs', id, 'steps', step, 'tries', stamp],
    queryFn: () =>
      steps.tries(id, step).then<readonly StepTry[], readonly StepTry[]>(
        (read) => read.tries,
        (error: unknown) => {
          if (readGone(error)) return [];
          throw error;
        },
      ),
    staleTime: Infinity,
    retry: retryUnlessGone,
  });

/**
 * What a step was told, keyed as its tries are (`stepTriesQuery`); null for a step the api has no told of.
 * @param id The run's id.
 * @param step The step's name.
 * @param stamp The stamp of the step's state in the object: a new one reads what it was told again.
 */
export const stepToldQuery = (id: string, step: string, stamp: string) =>
  queryOptions({
    queryKey: ['runs', id, 'steps', step, 'told', stamp],
    queryFn: () =>
      steps.told(id, step).then<StepTold | null, StepTold | null>(
        (read) => read,
        (error: unknown) => {
          if (readGone(error)) return null;
          throw error;
        },
      ),
    staleTime: Infinity,
    retry: retryUnlessGone,
  });

/**
 * The run's lines (`RunLines`): read once a page, never polled, since nothing a run does changes them.
 * @param id The run's id.
 */
export const runLinesQuery = (id: string) =>
  queryOptions({
    queryKey: ['runs', id, 'lines'],
    queryFn: () =>
      call((c) => c.runs.record({ params: { name: id }, query: { include: 'lines' } }), read(RunRecordRead)).then((r) =>
        partOf(r.lines, 'lines'),
      ),
    staleTime: Infinity,
    retry: retryUnlessGone,
  });

/**
 * The run's timeline (`RunTimeline`): where its time went, each round, the run in total and each step's tries on the clock, read
 * beside the object (`record?include=timeline`). Keyed by the stamp of the run's steps (`stepsStamp`), so it is read again
 * only when a step moves.
 * @param id The run's id.
 * @param stamp The stamp of the run's steps (`stepsStamp`): a step that moves reads the timeline again.
 */
export const runTimelineQuery = (id: string, stamp: string) =>
  queryOptions({
    queryKey: ['runs', id, 'timeline', stamp],
    queryFn: () =>
      call((c) => c.runs.record({ params: { name: id }, query: { include: 'timeline' } }), read(RunRecordRead)).then((r) =>
        partOf(r.timeline, 'timeline'),
      ),
    staleTime: Infinity,
    retry: retryUnlessGone,
  });

/**
 * What the run changed (`RunChanged`), merged or not: each branch of its result in counts and groups, with the pictures it changed, read
 * beside the object (`record?include=changed`). Keyed by the stamp of the run's state (`decisionStamp`), so it is read again only when the
 * run moves, the answer before kept while it is.
 * @param id The run's id.
 * @param stamp The stamp of the run's state: a new one reads what it changed again.
 */
export const runChangedQuery = (id: string, stamp: string) =>
  queryOptions({
    queryKey: ['runs', id, 'changed', stamp],
    queryFn: () =>
      call((c) => c.runs.record({ params: { name: id }, query: { include: 'changed' } }), read(RunRecordRead)).then((r) =>
        partOf(r.changed, 'changed'),
      ),
    placeholderData: (previous, query) => (query?.queryKey[1] === id ? previous : undefined),
    staleTime: Infinity,
  });
