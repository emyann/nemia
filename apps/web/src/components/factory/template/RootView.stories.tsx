import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type Width, shaped } from '../../../../.storybook/appliedTab';
import { newer, preview, sections } from '../../../../.storybook/appliedUpgrade';
import { MILL, appliedSeeded, filed, millFactory, upgradePlan } from '../../../../.storybook/fixtures/applied';

/** The template's own view as the Template tab draws it, one story a state. The plan rises in from its press. */
const meta: Meta<Width> = {
  title: 'Factory/TemplateRootView',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** An upgrade waiting on the person: its conflicts in the yours ink. */
export const RootUpgrading: Story = {
  args: { width: 1100 },
  render: ({ width }) =>
    shaped(
      appliedSeeded(millFactory({ upgrade: { from: '1.0.0', to: '2.0.0', conflicts: [{ at: 'agents/smith.md', proposal: null }] } })),
      width,
    ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade="waiting"]')?.textContent).toContain('1 conflict'));
  },
};

const INSTALLS = {
  runs: ['carried file cast.ts'],
  roles: [],
  servers: [],
  secrets: ['print/draw: secret github/read as GITHUB_TOKEN', 'print/draw: check lint: secret package-registry/read as NODE_AUTH_TOKEN'],
  steps: ['changes cast/pour', 'changes cast/pack'],
  reads: ['smith'],
  settings: [],
};

/** A newer builtin release, a clean merge: only the count of files and the press. */
export const NothingNew: Story = {
  args: { width: 1100 },
  ...newer(1100, upgradePlan()),
  play: async ({ canvasElement, userEvent }) => {
    await expect(canvasElement.querySelector('[data-upgrade="available"]')?.textContent).toContain('2.1.0');
    await preview(canvasElement, userEvent);
    await expect(sections(canvasElement)).toEqual(['merged']);
    await expect(canvasElement.querySelector('[data-upgrade-offer]')?.getAttribute('data-upgrade-offer')).toBe('clean');
    await expect(canvasElement.querySelector('[data-upgrade-held]')).toBeNull();
  },
};

/** What the upgrade installs: one row for each group that has lines, in their order. */
export const Installs: Story = {
  args: { width: 1100 },
  ...newer(1100, upgradePlan({ installs: INSTALLS })),
  play: async ({ canvasElement, userEvent }) => {
    await preview(canvasElement, userEvent);
    await expect(sections(canvasElement)).toEqual(['installs', 'merged']);
    await expect([...canvasElement.querySelectorAll('[data-plan-installs]')].map((r) => r.getAttribute('data-plan-installs'))).toEqual([
      'runs',
      'secrets',
      'steps',
      'reads',
    ]);
  },
};

/** The same, in a narrow column. */
export const InstallsNarrow: Story = { ...Installs, args: { width: 360 }, ...newer(360, upgradePlan({ installs: INSTALLS })) };

const BREAKS = upgradePlan({ breaks: ['workflows/ship/WORKFLOW.md: the step load hires agent smith, which no file defines'] });

/** A workflow would not load: the reason in the failure colour, and no press. */
export const Breaks: Story = {
  args: { width: 1100 },
  ...newer(1100, BREAKS),
  play: async ({ canvasElement, userEvent }) => {
    await preview(canvasElement, userEvent);
    await expect(sections(canvasElement)).toContain('breaks');
    await expect(canvasElement.querySelector('[data-upgrade-press]')).toBeNull();
    await expect(canvasElement.querySelector('[data-upgrade-held]')?.textContent).toContain('Held: 1 workflow would not load');
  },
};

const CONFLICT = upgradePlan({
  merge: {
    base: 'common',
    merged: [{ at: 'rules.md', from: 'template' }],
    conflicts: [{ at: 'agents/smith.md:38-38', base: 'a', ours: 'b', theirs: 'c', message: 'both sides changed the same lines' }],
  },
});

/** A conflict: its address in the yours colour, and the press offered, saying the conflict waits for a choice. */
export const Conflict: Story = {
  args: { width: 1100 },
  ...newer(1100, CONFLICT),
  play: async ({ canvasElement, userEvent }) => {
    await preview(canvasElement, userEvent);
    await expect(canvasElement.querySelector('[data-plan-section="conflicts"]')?.textContent).toContain('agents/smith.md:38-38');
    await expect(canvasElement.querySelector('[data-upgrade-offer]')?.getAttribute('data-upgrade-offer')).toBe('conflicts');
  },
};

/** The press files the plan's digest with the version asked. */
export const Filed: Story = {
  args: { width: 1100 },
  ...newer(1100, CONFLICT),
  play: async ({ canvasElement, userEvent }) => {
    await preview(canvasElement, userEvent);
    await userEvent.click(canvasElement.querySelector('[data-upgrade-press]') as Element);
    await waitFor(() => expect(filed.body).toEqual({ to: '2.1.0', plan: 'sha256-fixture' }));
  },
};

/** The api refuses the filing, as it does a stale digest: its words stand, and the plan is dropped. */
export const Stale: Story = {
  args: { width: 1100 },
  ...newer(1100, CONFLICT, 'the plan is stale: preview the upgrade again'),
  play: async ({ canvasElement, userEvent }) => {
    await preview(canvasElement, userEvent);
    await userEvent.click(canvasElement.querySelector('[data-upgrade-press]') as Element);
    await waitFor(() => expect(canvasElement.querySelector('[data-refused]')?.textContent).toContain('preview the upgrade again'));
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade-plan]')).toBeNull());
  },
};

/** The template read refused: the api's words over the conditions, drift in the failure colour. */
export const NotApplied: Story = {
  args: { width: 1100 },
  render: ({ width }) =>
    shaped(
      appliedSeeded(
        millFactory({
          template: {
            source: 'builtin:mill',
            version: '2.0.0',
            settings: {},
            applied: '1.0.0',
            conditions: [
              { type: 'Applied', status: 'False', reason: 'VersionDrift', message: 'the template is at 2.0.0, applied at 1.0.0' },
            ],
          },
        }),
        {},
        'the template mill is not kept for this factory: apply it first',
      ),
      width,
    ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')?.textContent).toContain('apply it first'));
    await expect(canvasElement.querySelector('[data-condition="Applied"]')?.hasAttribute('data-amiss')).toBe(true);
  },
};

/**
 * The home holds files nobody owns: the condition names each, a long path cut in its middle, and the command that proposes their removal.
 */
export const HomeUnowned: Story = {
  args: { width: 1100 },
  render: ({ width }) =>
    shaped(
      appliedSeeded(
        millFactory({
          template: {
            source: 'builtin:mill',
            version: '2.0.0',
            settings: {},
            applied: '2.0.0',
            conditions: [
              { type: 'Applied', status: 'True', reason: 'Rendered', message: 'the template is applied at 2.0.0' },
              {
                type: 'HomeOwned',
                status: 'False',
                reason: 'UnownedFiles',
                message:
                  'The home holds .claude/settings.json, .claude/rules/gri…ng-the-finest-flour.md, which belong to nobody: a home holds its CLAUDE.md and its skills alone. Propose their removal: nemia propose -n mill --title \'Remove home files\' --objects \'[{"kind":"Factory","metadata":{"name":"mill"},"spec":{"homeFiles":{".claude/settings.json":null,".claude/rules/grinding/notes-on-milling-the-finest-flour.md":null}}}]\'',
              },
            ],
          },
        }),
        {},
      ),
      width,
    ),
  play: async ({ canvasElement }) => {
    const row = await waitFor(() => canvasElement.querySelector('[data-condition="HomeOwned"]') ?? Promise.reject(new Error('no row')));
    await expect(row.hasAttribute('data-amiss')).toBe(true);
    await expect(row.textContent).toContain('nemia propose -n mill');
    await expect(row.scrollWidth).toBe(row.clientWidth);
  },
};

/** The same, in a narrow column: the command wraps, and nothing is cut. */
export const HomeUnownedNarrow: Story = { ...HomeUnowned, args: { width: 360 } };

/** Where the template's own name shows: the root's title. */
export const Named: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-template-view="template"] h2')?.textContent).toContain(MILL.metadata.name),
    );
  },
};
