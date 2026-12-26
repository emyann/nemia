/** What the stories of a step's page and of its regions share: the page in a column of its width, who looks, what a play reads. */
import { useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect } from 'storybook/test';
import { StepWhole } from '@/components/step/StepPage';
import { whoamiQuery } from '@/lib/api/tokens';
import type { RunDetail, StepView } from '@/lib/runView';
import { stepPartOf, type StepPartModel } from '@/lib/stepPart';
import { FACTORY } from './fixtures/proposals';
import { clientFor } from './fixtures/runPage';
import { NOW } from './fixtures/steps';
import { PAGES } from './fixtures/stepWhole';
import { signedIn } from './gateRole';
import { standing } from './play';

/** What a story draws: the place the step stands in, the width of the page's column, and who looks at it. */
export type PageArgs = { place: keyof typeof PAGES; width: number; viewer: string };

/** A column of the page, `width` pixels wide, over a client that has `run`'s steps read. */
function PageColumn({ run, width, viewer, children }: { run: RunDetail; width: number; viewer: string; children: ReactNode }) {
  const [client] = useState(() => {
    const made = clientFor(run);
    made.setQueryData(whoamiQuery.queryKey, signedIn(viewer));
    return made;
  });
  return (
    <QueryClientProvider client={client}>
      <div data-column className="@container/page bg-background" style={{ width }}>
        {children}
      </div>
    </QueryClientProvider>
  );
}

/** The step of the place `place`, its run and its part. */
const standingAt = (place: keyof typeof PAGES) => {
  const { run, step: name } = PAGES[place];
  const step = run.steps.find((s) => s.name === name)!;
  return { run, step, part: stepPartOf(run, name, NOW) };
};

/** The step's page. */
export function WholePage({ place, width, viewer }: PageArgs) {
  const { run, step } = standingAt(place);
  return (
    <PageColumn run={run} width={width} viewer={viewer}>
      <StepWhole run={run} step={step} now={NOW} />
    </PageColumn>
  );
}

/** One region of the page, drawn alone by `draw` from the step of the place, its run and its part. */
export function Region({
  place,
  width,
  draw,
}: {
  place: keyof typeof PAGES;
  width: number;
  draw: (at: { run: RunDetail; step: StepView; part: StepPartModel }) => ReactNode;
}) {
  const at = standingAt(place);
  return (
    <PageColumn run={at.run} width={width} viewer="owner">
      {draw(at)}
    </PageColumn>
  );
}

/** Refuses a page wider than its column. */
export const fits = async (canvas: HTMLElement) => {
  const column = canvas.querySelector('[data-column]')!;
  await expect(column.scrollWidth, 'nothing is wider than the page').toBeLessThanOrEqual(column.clientWidth);
};

/** The key of the view the page draws. */
export const viewDrawn = (canvas: HTMLElement) => canvas.querySelector('[data-step-main]')?.getAttribute('data-step-main');

/** The chip the address names, null for none. */
export const chipNamed = (canvas: HTMLElement) =>
  new URLSearchParams(standing(canvas.querySelector('[data-column]')!)?.split('?')[1] ?? '').get('chip');

/** The words of the line over the view. */
export const lineOver = (canvas: HTMLElement) => canvas.querySelector('[data-view-line]')?.textContent;

/** The address of the step `step` of the stories' run, in its factory. */
export const stepAt = (step: string) => `/factories/${FACTORY}/runs/r-1/steps/${step}`;
