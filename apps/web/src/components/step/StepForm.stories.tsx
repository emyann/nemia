import { NOTHING_BESIDE } from '@/lib/api/library';
import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { skillsQuery } from '@/lib/api/skills';
import { skillPlaces } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { cleanDraft, GOOD_VIEW, previewAnswers, refusedView, WRONG_VIEW } from '../../../.storybook/fixtures/views';
import type { KeyForm } from '@/lib/api/builder';
import { draftOf, UNSET, type DraftStep } from '@/lib/builder';
import { atRest, takenForGood } from 'ui/stories/play';
import type { DraftCheck } from '@/lib/viewCheck';
import { StepForm } from './StepForm';

/** The builder's form, cut to a step's amounts: its budget in dollars and its retries, a count. */
const FORM: KeyForm = {
  keys: [
    { key: 'budget', meaning: 'The most its tries may cost, in dollars.', kind: 'dollars', choices: null, byHarness: null },
    { key: 'retries', meaning: 'How many times it is tried again after a refusal.', kind: 'count', choices: null, byHarness: null },
  ],
  defaultHarness: 'local',
  harnesses: [],
  roleKeys: [],
  policyKeys: [],
  agents: {},
  remote: { prefix: 'a2a:', refuses: [] },
};

/** A step of no agent, its amounts given as `budget` and `retries`. */
const stepOf = (budget: number | null, retries: number | null) =>
  ({
    name: 'implement',
    spec: { ...UNSET, budget, retries },
    body: 'Build the change.',
    own: null,
    beside: NOTHING_BESIDE,
  }) satisfies DraftStep as DraftStep;

/** The amounts a step's form follows, as the builder's draft holds them. */
type Args = { budget: number | null; retries: number | null };

/**
 * A step's form on the builder, cut to its amounts, a story a state: set, and unset; and beside it what the draft holds
 * (`data-draft`), which follows each keystroke.
 */
const meta: Meta<Args> = {
  title: 'Factory/StepForm',
  args: { budget: 5, retries: 1 },
  decorators: [
    (Story) => (
      <QueryClientProvider client={seeded([[skillsQuery.queryKey, skillPlaces]])}>
        <Story />
      </QueryClientProvider>
    ),
  ],
  render: (args) => <Drafted {...args} />,
};
export default meta;

type Story = StoryObj<Args>;

/** The form over a draft of one step, and the draft's amounts. */
function Drafted({ budget, retries }: Args) {
  const [steps, setSteps] = useState([stepOf(budget, retries)]);
  const [step] = steps as [DraftStep];
  return (
    <div style={{ maxWidth: 420 }}>
      <StepForm
        step={step}
        steps={steps}
        form={FORM}
        schemas={[]}
        base={{ steps: [] }}
        check={null}
        refused={null}
        layers={null}
        update={(change) => setSteps(change)}
        onRemoved={() => undefined}
      />
      <p data-draft className="font-mono text-body-small">
        {`budget ${step.spec.budget ?? 'unset'} · retries ${step.spec.retries ?? 'unset'}`}
      </p>
    </div>
  );
}

/** Set: the budget in dollars, to the cent, the retries whole; the draft hears each keystroke, the field keeping what is typed. */
export const Set: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const draft = () => canvasElement.querySelector('[data-draft]')?.textContent;
    const budget = page.getByRole('textbox', { name: 'budget' });
    await expect(budget).toHaveValue('$5.00');
    await expect(page.getByRole('textbox', { name: 'retries' })).toHaveValue('1');
    await userEvent.clear(budget);
    await expect(draft()).toBe('budget unset · retries 1');
    await userEvent.type(budget, '7.');
    await expect(draft()).toBe('budget 7 · retries 1');
    await userEvent.type(budget, '5');
    await expect(draft()).toBe('budget 7.5 · retries 1');
    await expect(budget).toHaveValue('7.5');
    atRest();
    await expect(budget).toHaveValue('$7.50');
  },
};

/** Unset: each field empty, and what it stands at said under it. */
export const Unset: Story = {
  args: { budget: null, retries: null },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('textbox', { name: 'budget' })).toHaveValue('');
    await expect(page.getAllByText('not set').length).toBeGreaterThanOrEqual(2);
  },
};

/** The form cut to a step's gate. */
const GATE_FORM: KeyForm = {
  ...FORM,
  keys: [{ key: 'gate', meaning: 'A person approves the step before what follows.', kind: 'gate', choices: ['true'], byHarness: null }],
};

/** A step gated on a role and on files, as its file writes them. */
const gatedStep = {
  ...stepOf(null, null),
  spec: { ...UNSET, gate: { role: 'signer', files: { paths: ['docs/**', 'site/pages/**'], changes: ['modified', 'removed'] } } },
} satisfies DraftStep as DraftStep;

/** The form over a draft of the gated step, in a box `width` wide. */
function GateDrafted({ width }: { width: number }) {
  const [steps, setSteps] = useState([gatedStep]);
  const [step] = steps as [DraftStep];
  return (
    <div data-width={width} style={{ maxWidth: width }}>
      <StepForm
        step={step}
        steps={steps}
        form={GATE_FORM}
        schemas={[]}
        base={{ steps: [] }}
        check={null}
        refused={null}
        layers={null}
        update={(change) => setSteps(change)}
        onRemoved={() => undefined}
      />
    </div>
  );
}

/** The gate's box is on, says the role and the files, and stays inside its column. */
const saysTheGate: Story['play'] = async ({ canvasElement }) => {
  const box = canvasElement.querySelector<HTMLElement>('[data-width]')!;
  await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  await expect(within(box).getByRole('checkbox', { name: /role: signer.*docs\/\*\*.*modified, removed/ })).toBeChecked();
};

/** A gate that names a role and files says both, on one line where there is room. */
export const Gated: Story = { render: () => <GateDrafted width={900} />, play: saysTheGate };

/** The same gate in a narrow column: its line wraps, whole. */
export const GatedNarrow: Story = { render: () => <GateDrafted width={300} />, play: saysTheGate };

/** The form of a step with an agent, cut to its skills: a key of the kind `skills`, which the step sets itself, in its policy layer. */
const SKILLS_FORM: KeyForm = {
  ...FORM,
  keys: [{ key: 'skills', meaning: "Skills added to its agent's.", kind: 'skills', choices: null, byHarness: null }],
  roleKeys: ['skills'],
  policyKeys: ['skills'],
};

/** A step on the agent `scribe`, its own words and no skill yet. */
const withAgent = {
  name: 'implement',
  spec: { ...UNSET, agent: 'scribe', skills: [] },
  body: 'Build the change.',
  own: { keys: ['skills'], body: 'Mind the cache.' },
  beside: NOTHING_BESIDE,
} satisfies DraftStep as DraftStep;

/** The form of a step with an agent over a draft of one step, and the skills the draft holds. */
function SkillsDrafted() {
  const [steps, setSteps] = useState([withAgent]);
  const [step] = steps as [DraftStep];
  return (
    <QueryClientProvider client={seeded([[skillsQuery.queryKey, skillPlaces]])}>
      <div style={{ maxWidth: 480 }}>
        <StepForm
          step={step}
          steps={steps}
          form={SKILLS_FORM}
          schemas={[]}
          base={{ steps: [] }}
          check={null}
          refused={null}
          layers={null}
          update={(change) => setSteps(change)}
          onRemoved={() => undefined}
        />
        <p data-draft className="font-mono text-body-small">
          {`skills ${(step.spec.skills ?? []).join(', ') || 'none'} · words ${step.own?.body ?? ''}`}
        </p>
      </div>
    </QueryClientProvider>
  );
}

/** A step with an agent adds a skill from its policy layer: the draft holds it, and Write the line adds it to the step's own words. */
export const Skills: Story = {
  render: () => <SkillsDrafted />,
  play: async ({ canvasElement }) => {
    const policy = canvasElement.querySelector('[data-layer="policy"]') as HTMLElement;
    await expect(policy.querySelector('[data-skill-picker]')).not.toBeNull();
    await userEvent.click(within(policy).getByRole('button', { name: 'Add a skill' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add a skill' });
    await takenForGood(sheet);
    await waitFor(() => expect(within(sheet).getByRole('button', { name: 'Add ask-first' })).toBeVisible());
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add ask-first' }));
    await expect(canvasElement.querySelector('[data-draft]')?.textContent).toContain('skills ask-first');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Write the line' }));
    await expect(canvasElement.querySelector('[data-draft]')?.textContent).toContain('Mind the cache.\n\nLoad the `ask-first` skill when');
  },
};

/** The form cut to a step's two views. */
const VIEWS_FORM: KeyForm = {
  ...FORM,
  keys: [
    { key: 'view', meaning: 'How its closeout reads: a view beside the step.', kind: 'view', choices: null, byHarness: null },
    { key: 'gateView', meaning: 'What its gate shows: a view beside the step.', kind: 'view', choices: null, byHarness: null },
  ],
  roleKeys: ['view', 'gateView'],
};

/** A step on the agent `scribe`, whose own view the folder holds, and whose gate view is its agent's. */
const viewedStep = {
  ...withAgent,
  spec: { ...UNSET, agent: 'scribe', view: 'implement.view.json', gateView: 'scribe.gate-view.json' },
  own: { keys: ['view'], body: '' },
} satisfies DraftStep as DraftStep;

/** The folder as listed: the step, and one more that names its view. */
const VIEWED = {
  steps: [viewedStep, { ...viewedStep, name: 'review', own: null, spec: { ...UNSET, view: 'implement.view.json' } }].map((step) => ({
    ...step,
    hired: null,
    layers: null,
    mcp: [],
  })),
};

/** The form over a draft of the step with views, as its check finds them (`text` its view), as wide as the builder's aside leaves it. */
function ViewsDrafted({ text, check }: { text: string; check: DraftCheck }) {
  const base = { ...VIEWED, fileTexts: [{ path: 'implement.view.json', text }] };
  const [steps, setSteps] = useState<DraftStep[]>(() => draftOf(base));
  const [step] = steps as [DraftStep];
  return (
    <div data-width style={{ maxWidth: 264 }}>
      <StepForm
        step={step}
        steps={steps}
        form={VIEWS_FORM}
        schemas={[]}
        base={base}
        check={check}
        refused={null}
        layers={null}
        update={(change) => setSteps(change)}
        onRemoved={() => undefined}
      />
    </div>
  );
}

/** A view refused, at the aside's width: its file's text, what else names it, each refusal under it, and its agent's gate view said. */
export const ViewRefused: Story = {
  tags: ['network'],
  parameters: { msw: { handlers: previewAnswers() } },
  render: () => <ViewsDrafted text={WRONG_VIEW} check={{ answer: refusedView('view', 'implement'), fresh: true }} />,
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-width]')!;
    const view = within(box.querySelector<HTMLElement>('[data-field="view"]')!);
    await expect(view.getByRole('textbox', { name: 'view' })).toHaveValue(WRONG_VIEW);
    await expect(view.getByRole('status')).toHaveTextContent('2 problems');
    await expect(view.getByText(/^Shared with review/)).toBeVisible();
    const gate = box.querySelector<HTMLElement>('[data-field="gateView"]')!;
    await expect(within(gate).getByRole('textbox', { name: 'gateView' })).toHaveValue('');
    await expect(gate).toHaveTextContent("scribe.gate-view.json — scribe's");
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  },
};

/**
 * A view drawn under its box, at the aside's width, filled from the fields the check answered for the step, and the sample under it, since
 * no gate view is written.
 */
export const ViewDrawn: Story = {
  tags: ['network'],
  parameters: { msw: { handlers: previewAnswers() } },
  render: () => <ViewsDrafted text={GOOD_VIEW} check={{ answer: cleanDraft('implement'), fresh: true }} />,
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-width]')!;
    await waitFor(() => expect(within(box).getByText('Sample notes')).toBeVisible());
    const drawn = within(box.querySelector<HTMLElement>('[data-field="view"]')!);
    await expect(drawn.getByRole('button', { name: 'Edit sample' })).toBeVisible();
    await expect(box.querySelectorAll('[data-view-preview]')).toHaveLength(1);
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  },
};

/** The form cut to a step's variables. */
const ENV_FORM: KeyForm = {
  ...FORM,
  keys: [{ key: 'env', meaning: 'The variables its session is given.', kind: 'env', choices: null, byHarness: null }],
};

/** A step given a plain variable and one from a Secret. */
const givenStep = {
  ...stepOf(null, null),
  spec: { ...UNSET, env: { LOG_LEVEL: 'info', GITHUB_TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } } },
} satisfies DraftStep as DraftStep;

/** The form over a draft of the step given variables, in a box `width` wide, and what the draft holds. */
function EnvDrafted({ width }: { width: number }) {
  const [steps, setSteps] = useState([givenStep]);
  const [step] = steps as [DraftStep];
  return (
    <div data-width={width} style={{ maxWidth: width }}>
      <StepForm
        step={step}
        steps={steps}
        form={ENV_FORM}
        schemas={[]}
        base={{ steps: [] }}
        check={null}
        refused={null}
        layers={null}
        update={(change) => setSteps(change)}
        onRemoved={() => undefined}
      />
      <output data-draft className="block font-mono text-body-small wrap-anywhere">
        {JSON.stringify(step.spec.env)}
      </output>
    </div>
  );
}

/** A second variable is given from a Secret and the first taken off: the draft holds the reference, and nothing scrolls sideways. */
const givesASecret: Story['play'] = async ({ canvasElement }) => {
  const page = within(canvasElement);
  const box = canvasElement.querySelector<HTMLElement>('[data-width]')!;
  await userEvent.click(page.getByRole('button', { name: 'Add variable' }));
  await userEvent.type(page.getAllByRole('textbox', { name: 'Variable' })[1], 'NPM_TOKEN');
  await userEvent.type(page.getAllByRole('textbox', { name: 'Secret' })[1], 'npm');
  await userEvent.type(page.getAllByRole('textbox', { name: 'Key' })[1], 'publish');
  await userEvent.click(page.getByRole('button', { name: 'Remove GITHUB_TOKEN' }));
  await waitFor(() => expect(page.getAllByRole('textbox', { name: 'Variable' })).toHaveLength(1));
  await expect(page.getByRole('textbox', { name: 'Variable' })).toHaveValue('NPM_TOKEN');
  await expect(canvasElement.querySelector('[data-draft]')?.textContent).toBe(
    JSON.stringify({ LOG_LEVEL: 'info', NPM_TOKEN: { valueFrom: { secretKeyRef: { name: 'npm', key: 'publish' } } } }),
  );
  await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  atRest();
};

/** The variables on a wide form: a Secret's row stands on one line. */
export const Env: Story = { render: () => <EnvDrafted width={900} />, play: givesASecret };

/** The same at a phone's width: a row's fields stack. */
export const EnvNarrow: Story = { render: () => <EnvDrafted width={328} />, play: givesASecret };
