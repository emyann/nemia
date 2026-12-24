import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type Width, shaped } from '../../../../.storybook/appliedTab';
import {
  MILL,
  BUILTIN,
  appliedSeeded,
  type DryRefusal,
  filed,
  millFactory,
  upgradeHandler,
  upgradePlan,
} from '../../../../.storybook/fixtures/applied';

/** The template's own view as the Template tab draws it, one story a state. The plan, and the add-ons to move, rise in from their press. */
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

type Presser = { click: (el: Element) => Promise<void> };

/** The press marked `mark`, pressed once it is drawn, and what is marked `then` drawn after it, with nothing still leaving. */
const pressed = async (canvasElement: HTMLElement, userEvent: Presser, mark: string, then: string) => {
  await waitFor(() => expect(canvasElement.querySelector(`[${mark}]`)).not.toBeNull());
  await userEvent.click(canvasElement.querySelector(`[${mark}]`) as Element);
  await waitFor(() => expect(canvasElement.querySelector(`[${then}]`)).not.toBeNull());
  await waitFor(() => expect(canvasElement.querySelector('[data-leaving]')).toBeNull());
};

/** The Preview press asked, and its plan drawn: the story's play presses it. */
const preview = (canvasElement: HTMLElement, userEvent: Presser) =>
  pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-upgrade-plan');

const sections = (root: HTMLElement) => [...root.querySelectorAll('[data-plan-section]')].map((s) => s.getAttribute('data-plan-section'));

const newer = (width: number, plan: ReturnType<typeof upgradePlan>, refusal?: string, dry?: DryRefusal) => ({
  tags: ['network'],
  parameters: { msw: { handlers: [upgradeHandler(plan, refusal, dry)] } },
  render: ({ width }: Width) => shaped(appliedSeeded(millFactory(), { builtin: BUILTIN('2.1.0') }), width),
});

const INSTALLS = {
  runs: ['carried file cast.ts'],
  roles: [],
  servers: [],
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

/** The same, in a narrow column. */
export const NothingNewNarrow: Story = { ...NothingNew, args: { width: 360 }, ...newer(360, upgradePlan()) };

/** What the upgrade installs: one row for each group that has lines, in their order. */
export const Installs: Story = {
  args: { width: 1100 },
  ...newer(1100, upgradePlan({ installs: INSTALLS })),
  play: async ({ canvasElement, userEvent }) => {
    await preview(canvasElement, userEvent);
    await expect(sections(canvasElement)).toEqual(['installs', 'merged']);
    await expect([...canvasElement.querySelectorAll('[data-plan-installs]')].map((r) => r.getAttribute('data-plan-installs'))).toEqual([
      'runs',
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

/** The same, in a narrow column. */
export const BreaksNarrow: Story = { ...Breaks, args: { width: 360 }, ...newer(360, BREAKS) };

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

/** The same, in a narrow column. */
export const ConflictNarrow: Story = { ...Conflict, args: { width: 360 }, ...newer(360, CONFLICT) };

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

const MOVES = [
  { name: 'night-shift', from: '1.0.0', to: '2.2.0', given: { name: 'night-shift' } },
  { name: 'weigh-twice', from: '2.0.0', to: '2.2.0', given: { path: '/srv/add-ons/weigh-twice' } },
];
const BEHIND = { message: 'mill needs these add-ons moved too: night-shift 1.0.0 → 2.2.0, weigh-twice 2.0.0 → 2.2.0.', addOns: MOVES };
const MOVED = upgradePlan({ addOns: MOVES.map(({ name, from, to }) => ({ name, from, to })) });

/** The version needs add-ons moved too: each with its versions, on the plain ground, and the one press that previews it with them. */
export const NeedsAddOns: Story = {
  args: { width: 1100 },
  ...newer(1100, MOVED, undefined, BEHIND),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-upgrade-moves');
    const moves = [...canvasElement.querySelectorAll('[data-upgrade-move]')].map((li) => li.textContent);
    await expect(moves).toEqual(['night-shift 1.0.0 → 2.2.0', 'weigh-twice 2.0.0 → 2.2.0']);
    await expect(canvasElement.querySelector('[data-upgrade-moves-press]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-refused]')).toBeNull();
    await expect(canvasElement.querySelector('[data-upgrade-plan]')).toBeNull();
  },
};

/** The same, in a narrow column. */
export const NeedsAddOnsNarrow: Story = { ...NeedsAddOns, args: { width: 360 }, ...newer(360, MOVED, undefined, BEHIND) };

/** Previewed with them: the plan names each move and takes the focus. */
export const WithAddOns: Story = {
  args: { width: 1100 },
  ...newer(1100, MOVED, undefined, BEHIND),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-upgrade-moves');
    await pressed(canvasElement, userEvent, 'data-upgrade-moves-press', 'data-upgrade-plan');
    await expect(filed.previewed).toEqual({ to: '2.1.0', addOns: MOVES.map((one) => one.given) });
    await expect(sections(canvasElement)).toEqual(['addons', 'merged']);
    await expect(canvasElement.querySelector('[data-plan-section="addons"]')?.textContent).toContain('Move weigh-twice 2.0.0 → 2.2.0');
    await expect(canvasElement.querySelector('[data-upgrade-moves]')).toBeNull();
    await expect(document.activeElement?.hasAttribute('data-plan-versions')).toBe(true);
  },
};

/** The same, in a narrow column. */
export const WithAddOnsNarrow: Story = { ...WithAddOns, args: { width: 360 }, ...newer(360, MOVED, undefined, BEHIND) };

/** Filed: the version and the add-ons previewed go together, under the plan's digest. */
export const FiledWithAddOns: Story = {
  args: { width: 1100 },
  ...newer(1100, MOVED, undefined, BEHIND),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-upgrade-moves');
    await pressed(canvasElement, userEvent, 'data-upgrade-moves-press', 'data-upgrade-plan');
    await userEvent.click(canvasElement.querySelector('[data-upgrade-press]') as Element);
    await waitFor(() => expect(filed.body).toEqual({ to: '2.1.0', addOns: MOVES.map((one) => one.given), plan: 'sha256-fixture' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade-plan]')).toBeNull());
  },
};

const STUCK = {
  message:
    "nemia factory upgrade --dry-run: mill's add-ons do not go with mill 2.1.0:\nThe add-on night-shift 1.0.0 cannot be read at /srv/add-ons/night-shift: put it back there, or go without it with --detach night-shift.\nNothing was written.",
};

/** An add-on no move settles: the api's words name it and what to do, and no press offers to move it. */
export const AddOnStuck: Story = {
  args: { width: 1100 },
  ...newer(1100, MOVED, undefined, STUCK),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-refused');
    await expect(canvasElement.querySelector('[data-refused]')?.textContent).toContain('night-shift');
    await expect(canvasElement.querySelector('[data-upgrade-moves-press]')).toBeNull();
  },
};

/** The same, in a narrow column. */
export const AddOnStuckNarrow: Story = { ...AddOnStuck, args: { width: 360 }, ...newer(360, MOVED, undefined, STUCK) };

/** The template is the newest and only its add-ons have other versions: their preview is offered, and it is not up to date. */
export const AddOnsBehind: Story = {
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
              {
                type: 'Applied',
                status: 'False',
                reason: 'AddOnDrift',
                message:
                  "mill's add-ons have other versions: night-shift 1.0.0 → 2.2.0. Its runs go on as they are. Preview the upgrade in the factory's settings, or with nemia factory upgrade mill --add-on night-shift --dry-run.",
              },
            ],
          },
        }),
      ),
      width,
    ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade="add-ons"] [data-upgrade-preview-press]')).not.toBeNull());
    await expect(canvasElement.querySelector('[data-upgrade="newest"]')).toBeNull();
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
