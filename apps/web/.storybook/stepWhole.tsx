/**
 * What the stories of a step's page, of its panel and of their regions share: the page in a column of its width, the panel in a sheet, who
 * looks, what a play reads.
 */
import { useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect } from 'storybook/test';
import { StepPanel } from '@/components/step/StepBar';
import { StepWhole } from '@/components/step/StepPage';
import { whoamiQuery } from '@/lib/api/tokens';
import type { RunDetail, StepView } from '@/lib/runView';
import { stepPartOf, type StepPartModel } from '@/lib/stepPart';
import { FACTORY } from './fixtures/proposals';
import { clientFor } from './fixtures/runPage';
import { NOW } from './fixtures/steps';
import { PAGES } from './fixtures/stepWhole';
import { signedIn } from './gateRole';
import { standing } from 'ui/stories/play';

/** What a story draws: the place the step stands in, the width of the page's column, and who looks at it. */
export type PageArgs = { place: keyof typeof PAGES; width: number; viewer: string };

/** `children` over a client that has `run`'s steps read, `viewer` looking. */
function Seen({ run, viewer, children }: { run: RunDetail; viewer: string; children: ReactNode }) {
  const [client] = useState(() => {
    const made = clientFor(run);
    made.setQueryData(whoamiQuery.queryKey, signedIn(viewer));
    return made;
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** A column of the page, `width` pixels wide, over a client that has `run`'s steps read. */
function PageColumn({ run, width, viewer, children }: { run: RunDetail; width: number; viewer: string; children: ReactNode }) {
  return (
    <Seen run={run} viewer={viewer}>
      <div data-column className="@container/page bg-background" style={{ width }}>
        {children}
      </div>
    </Seen>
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

/** What a story of the panel beside a run draws: the place its step stands in, the sheet's own width and height, and who looks at it. */
export type PanelArgs = PageArgs & { height: number };

/**
 * The panel beside the run on the step `step` of the place, else its own, in a sheet as the frame holds it. The frame's sheet stands
 * outside the page's column, so no `@<size>/page:` layout is on in it; the stories' ground is such a column, and this one, as narrow,
 * hides it.
 */
export function Panel({ place, width, height, viewer, step }: PanelArgs & { step?: string }) {
  const { run, step: own } = PAGES[place];
  return (
    <Seen run={run} viewer={viewer}>
      <div data-column className="@container/page flex flex-col bg-background p-4" style={{ width, height }}>
        <StepPanel id={run.id} name={step ?? own} run={run} error={undefined} now={NOW} />
      </div>
    </Seen>
  );
}

/** Refuses a panel whose body is wider than its room. */
export const panelFits = async (canvas: HTMLElement) => {
  const body = canvas.querySelector('[data-bar-body]')!;
  await expect(body.scrollWidth, 'nothing is wider than the panel').toBeLessThanOrEqual(body.clientWidth);
};

/** The address of the stories' run with the panel open on its step `step`. */
export const panelAt = (step: string, more = '') => `/factories/${FACTORY}/runs/r-1?bar=step:r-1/${step}${more}`;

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
