import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import type { RunDetail, StepView } from '@/lib/runView';
import { StepSide } from './StepSide';
import { CODES, PLAN, measured, runOf, stepOf, tryOf } from '../../../../.storybook/fixtures/steps';
import { caps, design, implement, intake, specOf, twoSteps } from '../../../../.storybook/fixtures/side';
import { Scaled } from '../../../../.storybook/scales';
import { Unread } from '../../../../.storybook/unread';

/** A step's side panel, as the step bar draws it: the head line, what it said, takes, signs off, caps, tries and links. */
const meta: Meta = { title: 'Run/StepSide', args: {} };
export default meta;

/** The side panel of `step` of `run`, as wide as the sheet is docked, or as narrow as `width`. */
function Panel({ run, step, width = 420 }: { run: RunDetail; step: string; width?: number }) {
  const own = run.steps.find((s) => s.name === step);
  return (
    <Unread>
      <Scaled>
        <div className="bg-background p-4" style={{ width }}>
          {own && <StepSide run={run} step={own} onTold={() => undefined} onTalk={() => undefined} />}
        </div>
      </Scaled>
    </Unread>
  );
}

/** The design step done: the head line without a default, its caps set, two tries with the answer under the first. */
export const Done: StoryObj = {
  render: () => <Panel run={twoSteps(intake, design)} step="design" />,
  play: async ({ canvasElement }) => {
    const side = canvasElement.querySelector('[data-step-side="design"]');
    await expect(side).not.toBeNull();
    const line = canvasElement.querySelector('[data-side-line]');
    await expect(line?.textContent).toBe('planner · opus · high · 2 tries');
    await expect(canvasElement.textContent).not.toMatch(/default|Makes/);
    const headings = [...canvasElement.querySelectorAll('h3')].map((h) => h.textContent);
    await expect(headings.indexOf('Said')).toBeLessThan(headings.indexOf('Takes'));
    await expect(headings.indexOf('Takes')).toBeLessThan(headings.indexOf('Signs off'));
    await expect(headings.indexOf('Signs off')).toBeLessThan(headings.indexOf('Caps it set'));
    await expect(headings.indexOf('Caps it set')).toBeLessThan(headings.findIndex((h) => h?.startsWith('Tries')));
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: 'Open the step' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'What it was told' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Its session' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-take="spec"], [data-take="idea"]')).not.toBeNull();
    const first = canvasElement.querySelector('[data-try="1"]');
    await expect(first?.querySelector('[data-try-answer]')?.textContent).toContain('The first one.');
    await expect(canvasElement.querySelector('[data-try="2"] [data-try-answer]')).toBeNull();
  },
};

/** The same panel at 360 px: it stacks, nothing clips and nothing scrolls sideways. */
export const DoneNarrow: StoryObj = {
  render: () => <Panel run={twoSteps(intake, design)} step="design" width={360} />,
  play: async ({ canvasElement }) => {
    const side = canvasElement.querySelector<HTMLElement>('[data-step-side]');
    await expect(side!.scrollWidth).toBeLessThanOrEqual(side!.clientWidth);
  },
};

/** A step taking a declared hand-off and a thing the loop hands: the second drawn dashed, and the shared try shows no cost. */
export const Looped: StoryObj = {
  render: () => (
    <Panel
      run={twoSteps({ ...design, name: 'design', spec: specOf('planner', [], 'spec', null, null) }, implement, true)}
      step="implement"
    />
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-cut-edge="dashed"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-try="3"] [data-try-cost]')).toBeNull();
    await expect(canvasElement.querySelector('[data-try="4"] [data-try-cost]')).not.toBeNull();
    await expect(canvasElement.textContent).not.toContain('abc4def');
    await userEvent.click(canvasElement.querySelector('[data-try="4"] button')!);
    await expect(canvasElement.textContent).toContain('abc4def');
  },
};

/** A review step done: it takes the change, and signs off. */
export const SignsOff: StoryObj = {
  render: () => (
    <Panel
      run={twoSteps(implement, {
        ...measured(stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)])),
        name: 'review',
        spec: specOf('checker', ['change'], 'findings', 'sonnet', null),
      })}
      step="review"
    />
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-step-side="review"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-side-signs-off]')).not.toBeNull();
  },
};

/** A design step waiting on you, its caps proposed and its one try asking. */
export const WaitsOnYou: StoryObj = {
  render: () => {
    const asked = tryOf(1, CODES.gate, true, {
      ...PLAN,
      outcome: 'blocked',
      summary: 'Which shape?',
      needs: 'A choice.',
      questions: [
        {
          field: 'open',
          questions: [
            {
              title: 'Which shape?',
              body: 'One of two.',
              options: [
                { label: 'flat', meaning: 'One list.' },
                { label: 'nested', meaning: 'A tree.' },
              ],
              recommended: 'flat',
              multiple: false,
            },
          ],
        },
      ],
    });
    const step = {
      ...measured(stepOf(CODES.gate, [asked], true)),
      spec: specOf('planner', ['idea'], 'spec', 'opus', 'high'),
      gate: { awaiting: true, approval: null, budgets: caps('proposed') },
    } satisfies StepView;
    return <Panel run={twoSteps(intake, step)} step="design" />;
  },
  play: async ({ canvasElement }) => {
    const headings = [...canvasElement.querySelectorAll('h3')].map((h) => h.textContent);
    await expect(headings).toContain('Caps it proposes');
    await expect(canvasElement.querySelector('[data-try-word]')?.textContent, 'a try that asked says so').toBe('asked');
  },
};

/** A first step that takes the brief alone, dotted, with three tries. */
export const BriefAlone: StoryObj = {
  render: () => {
    const tries = [
      tryOf(1, CODES.done, true, { ...PLAN, outcome: 'blocked', summary: 'Is it a fix?' }, false),
      {
        ...tryOf(2, CODES.done, true, { ...PLAN, summary: 'Then it is a fix.' }, false),
        answer: 'Yes, a fix.',
        answeredBy: { kind: 'user', user: 'owner' },
      } as const,
      tryOf(3, CODES.done, true, PLAN),
    ];
    const step = { ...stepOf(CODES.done, tries), name: 'intake', spec: specOf('listener', [], null, null, null) } satisfies StepView;
    return <Panel run={{ ...runOf(step), from: { inbox: 'c-1' } }} step="intake" />;
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-cut-edge="dotted"]'), 'dotted').not.toBeNull();
    await expect(canvasElement.querySelector('[data-try="1"]'), 'try 1').not.toBeNull();
    await expect(canvasElement.querySelector('[data-try="1"] [data-try-answer]')?.textContent).toContain('Yes, a fix.');
    await expect(canvasElement.querySelector('[data-try="2"] [data-try-answer]')).toBeNull();
  },
};
