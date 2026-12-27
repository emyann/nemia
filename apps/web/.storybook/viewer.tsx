/** What the stories of the viewer's sheet share: a run whose first step's files are of every kind, its page, and the sheet over it. */
import { QueryClientProvider } from '@tanstack/react-query';
import type { Run } from 'objects';
import { useState } from 'react';
import { screen } from 'storybook/test';
import { Artifacts } from '@/components/run/Artifacts';
import { ViewerSheet } from '@/components/view/ViewerSheet';
import { runLinesQuery, runObjectQuery, runTimelineQuery, stepToldQuery, stepTriesQuery } from '@/lib/api/run';
import { barValue } from '@/lib/bar';
import { stepsStamp, stepStamp } from '@/lib/lifecyclePath';
import { EVERY_KIND, HANDED_TEXTS, IN_FOLDERS } from './fixtures/handed';
import { seeded } from './fixtures/proposals';
import { linesOf, NO_TIME, onTheFloor } from './fixtures/runs';

const FLOOR_RUN = onTheFloor.items[0];

/** The step whose files are viewed, some in folders of its own: the first of a run at work. */
export const STEP = {
  ...FLOOR_RUN.status.steps[0],
  files: [...EVERY_KIND.filter((file) => file.relativePath !== undefined), ...IN_FOLDERS],
};

/** The run, that step alone in it. */
export const RUN: Run = { ...FLOOR_RUN, status: { ...FLOOR_RUN.status, steps: [STEP] } };

/** Every read of the run, by its key, and the data it holds; its files' texts apart. */
export const RUN_READS = [
  [runObjectQuery(RUN.metadata.name).queryKey, RUN],
  [runLinesQuery(RUN.metadata.name).queryKey, linesOf(RUN.metadata.name)],
  [runTimelineQuery(RUN.metadata.name, stepsStamp(RUN.status.steps)).queryKey, NO_TIME],
  [stepTriesQuery(RUN.metadata.name, STEP.name, stepStamp(STEP)).queryKey, []],
  [stepToldQuery(RUN.metadata.name, STEP.name, stepStamp(STEP)).queryKey, null],
] as const;

/** The address of the run's page. */
export const ON_RUN = `/?bar=${barValue({ kind: 'run', run: RUN.metadata.name })}`;

/**
 * The address of that page with the sheet open on `path` of the step.
 * @param path The file's path, from the step's folder.
 */
export const openOn = (path: string) => `${ON_RUN}&view=${STEP.name}/${path}`;

/** The step's files in its panel, and the sheet over them, the page as tall as the window so a story's picture holds the whole sheet. */
export function ViewerPage() {
  const [client] = useState(() => seeded([...RUN_READS, ...HANDED_TEXTS]));
  return (
    <QueryClientProvider client={client}>
      <div style={{ width: 480, maxWidth: '100%', minHeight: 'calc(100dvh - 3rem)', padding: 16 }}>
        <Artifacts artifacts={EVERY_KIND} run={RUN.metadata.name} step={STEP.name} />
      </div>
      <ViewerSheet />
    </QueryClientProvider>
  );
}

/** The sheet, once it is open. */
export const sheetOpen = () => screen.findByRole('dialog', { name: STEP.name });
