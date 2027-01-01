import { expect } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { upgradePlan } from '../../../../.storybook/fixtures/applied';
import { column } from '../../../../.storybook/appliedTab';
import { MISSING } from '../../../../.storybook/fixtures/wall';
import { UpgradePlanView } from './UpgradePreview';

/** An upgrade plan drawn alone, as the Library's Add and Remove draw one: an add-on attached, moved, renamed or detached. Nothing moves. */
const meta: Meta<{ width: number }> = {
  title: 'Factory/UpgradePlan',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

const ATTACH = upgradePlan({
  addOns: [{ name: 'security-review', to: '1.0.0' }],
  relies: [{ kind: 'repository', name: 'repository', workflows: ['security-review/scan'], has: false }],
  breaks: ['workflows/security-review/steps/scan-the-whole-repository-for-secrets-and-report.md: the step hires an agent no file defines'],
});
const DETACH = upgradePlan({
  addOns: [{ name: 'approve-candidates', from: '1.2.0' }],
  merge: {
    base: 'common',
    merged: [],
    conflicts: [
      { at: 'workflows/approve-candidates/agents/the-candidate-approver-with-a-long-name.md:12-40', base: 'a', ours: 'b', theirs: 'c' },
    ],
  },
});

/** An add-on attached, with what its workflow relies on and the factory lacks. */
export const Attach: Story = {
  args: { width: 1100 },
  render: ({ width }) => column(width, <UpgradePlanView plan={ATTACH} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-plan-section="addons"]')?.textContent).toContain('Attach security-review 1.0.0');
    await expect(canvasElement.querySelector('[data-plan-section="needs"]')?.textContent).toContain('lacks');
  },
};

/** The same, in a narrow column. */
export const AttachNarrow: Story = { ...Attach, args: { width: 360 } };

/** An add-on detached. */
export const Detach: Story = {
  args: { width: 1100 },
  render: ({ width }) => column(width, <UpgradePlanView plan={DETACH} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-plan-section="addons"]')?.textContent).toContain('Detach approve-candidates 1.2.0');
  },
};

/** The same, in a narrow column. */
export const DetachNarrow: Story = { ...Detach, args: { width: 360 } };

const FIRST = upgradePlan({ first: true, from: undefined, to: '1.0.0', addOns: [{ name: 'security-review', to: '1.0.0' }] });

/** A factory made with no template takes its first add-on: it goes onto the blank template, and the versions line says it had none. */
export const FirstAddOn: Story = {
  args: { width: 1100 },
  render: ({ width }) => column(width, <UpgradePlanView plan={FIRST} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-plan-section="first"]')?.textContent).toContain('blank');
    await expect(canvasElement.querySelector('[data-plan-versions]')?.textContent).toContain('no template');
  },
};

const UNWALLED = upgradePlan({ to: '3.0.0', unwalled: { message: MISSING.message, fixes: MISSING.fixes } });

/** The version counts on the machine's wall and this machine cannot make one: what it lacks, and each command that mends it. */
export const Unwalled: Story = {
  args: { width: 1100 },
  render: ({ width }) => column(width, <UpgradePlanView plan={UNWALLED} />),
  play: async ({ canvasElement }) => {
    const said = canvasElement.querySelector('[data-plan-section="unwalled"]')?.textContent;
    await expect(said).toContain(MISSING.message);
    for (const { command } of MISSING.fixes) await expect(said).toContain(command);
  },
};

/** The same, in a narrow column. */
export const UnwalledNarrow: Story = { ...Unwalled, args: { width: 360 } };

const RENAMED = upgradePlan({
  addOns: [
    {
      name: 'beacon',
      was: 'lantern',
      from: '1.0.0',
      to: '2.0.0',
      programs: [
        { from: 'watch', to: 'beacon' },
        { from: 'land', to: 'beacon' },
      ],
      settings: [{ from: 'bright', to: 'glow', value: 'docs/**', says: 'A page added elsewhere is now shown as not accepted.' }],
    },
  ],
  rewrites: [
    'rolebindings/lights/rolebinding.yaml',
    'clusterrolebindings/the-readers-of-every-factory-in-the-store/clusterrolebinding.yaml',
  ],
});

/** An add-on its new version renamed, with its programs, and the files whose names follow. */
export const Renamed: Story = {
  args: { width: 1100 },
  render: ({ width }) => column(width, <UpgradePlanView plan={RENAMED} />),
  play: async ({ canvasElement }) => {
    const said = canvasElement.querySelector('[data-plan-section="addons"]')?.textContent;
    await expect(said).toContain('Rename lantern 1.0.0 → beacon 2.0.0');
    await expect(said).toContain('Rename program watch → beacon');
    await expect(said).toContain('Setting bright → glow: docs/**');
    await expect(said).toContain('shown as not accepted');
    const files = canvasElement.querySelector('[data-plan-section="rewrites"]');
    await expect(files?.textContent).toContain('rolebindings/lights/rolebinding.yaml');
    await expect((files?.scrollWidth ?? 0) <= (files?.clientWidth ?? 0)).toBe(true);
  },
};

/** The same, in a narrow column. */
export const RenamedNarrow: Story = { ...Renamed, args: { width: 360 } };
