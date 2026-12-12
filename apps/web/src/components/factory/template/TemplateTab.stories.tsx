import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import type { Factory } from '@/lib/api/factories';
import { factoriesQuery } from '@/lib/api/factories';
import { atRest } from '../../../../.storybook/play';
import { TemplateTab } from './TemplateTab';
import { FLAT, MILL, SHIPPED, appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';

/** The page's column at `width` pixels, as the frame's main is: the tab lays out by the room it has. */
const column = (width: number, children: ReactNode) => (
  <div className="@container/page" style={{ width }}>
    {children}
  </div>
);

/** The tab over `client`, `width` pixels wide, with `node` picked. */
const shaped = (client: ReturnType<typeof appliedSeeded>, width: number, node?: string) => {
  const factory = client.getQueryData<Factory[]>(factoriesQuery.queryKey)?.[0];
  if (factory === undefined) throw new Error('the story seeds no factory');
  return <QueryClientProvider client={client}>{column(width, <TemplateTab factory={factory} node={node} />)}</QueryClientProvider>;
};

/** The page has no sideways scroll. */
const noSideways = () => expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);

/** Where the story's router stands, as its ground says it. */
const standing = (root: HTMLElement) => root.querySelector('[data-at]')?.getAttribute('data-at') ?? '';

/** The view the inspector draws, by its mark. */
const viewOf = (root: HTMLElement) => root.querySelector('[data-template-view]')?.getAttribute('data-template-view');

/**
 * A factory's Template tab, one story a state: the tree beside the inspector of the node picked, wide and at 360 pixels. The
 * only motion is the kit tree's chevron turning as a branch opens; nothing else moves.
 */
const meta: Meta<typeof TemplateTab> = {
  title: 'Factory/TemplateTab',
  component: TemplateTab,
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The template itself: its description, counts, what is the factory's own, and its upgrade state; a press on a node picks it. */
export const Root: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100),
  play: async ({ canvasElement, userEvent }) => {
    await within(canvasElement).findByRole('treegrid', { name: 'What the template brings' });
    await expect(viewOf(canvasElement)).toBe('template');
    await expect(canvasElement.querySelector('[data-template-yours]')?.textContent ?? 'missing').toContain('2 settings changed');
    await expect(canvasElement.querySelector('[data-yours-hire="ship/load"]')?.textContent ?? 'missing').toContain('smith');
    await expect(canvasElement.querySelector('[data-template-node="mcp"]')?.hasAttribute('data-empty'), 'an empty branch is dimmed').toBe(
      true,
    );
    await expect(canvasElement.querySelector('[data-template-count]'), 'no count on the tab').not.toBeNull();
    await userEvent.click(canvasElement.querySelector('[data-template-node="agents"]') as HTMLElement);
    await waitFor(() => expect(standing(canvasElement)).toContain('node=agents'));
    await noSideways();
    atRest();
  },
};

/** The same at 360 pixels: the tree above the inspector, the counts wrapping. */
export const RootNarrow: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 360),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('treegrid', { name: 'What the template brings' });
    const tree = canvasElement.querySelector('[data-template-tree]')?.getBoundingClientRect();
    const view = canvasElement.querySelector('[data-template-inspector]')?.getBoundingClientRect();
    await expect(tree !== undefined && view !== undefined && tree.bottom <= view.top + 1, 'the tree sits above the inspector').toBe(true);
    await noSideways();
  },
};

/** An upgrade waiting on the person: its conflicts in the yours ink. */
export const RootUpgrading: Story = {
  render: () =>
    shaped(
      appliedSeeded(millFactory({ upgrade: { from: '1.0.0', to: '2.0.0', conflicts: [{ at: 'agents/smith.md', proposal: null }] } })),
      1100,
    ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade="waiting"]')?.textContent).toContain('1 conflict waits'));
  },
};

/** A newer release shipped than the one applied: the line that previews the upgrade. */
export const RootNewer: Story = {
  render: () => shaped(appliedSeeded(millFactory(), { shipped: SHIPPED('2.1.0') }), 1100),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade="available"]')?.textContent).toContain('--to 2.1.0 --dry-run'));
  },
};

/** The template read refused: the api's words over the conditions, drift in the failure colour. */
export const NotApplied: Story = {
  render: () =>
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
        'the template mill is not kept for this factory: apply it first with nemia factory upgrade nemia',
      ),
      1100,
    ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')?.textContent).toContain('apply it first'));
    await expect(canvasElement.querySelector('[data-condition="Applied"]')?.hasAttribute('data-amiss')).toBe(true);
  },
};

/** A workflow: its steps, who does each, a YOURS tag where the factory hired another agent, and its gate. */
export const Workflow: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'workflow:ship'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('workflow'));
    await expect(canvasElement.querySelector('[data-step="load"] [data-yours-tag]'), 'the hire that differs is YOURS').not.toBeNull();
    await expect(canvasElement.querySelector('[data-step="send"] [data-yours-tag]')).toBeNull();
  },
};

/** The same at 360 pixels: the table scrolls inside its own box. */
export const WorkflowNarrow: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 360, 'workflow:cast'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('workflow'));
    await expect(canvasElement.querySelector('[data-step="pack"]')?.textContent).toContain('Gate');
    await noSideways();
  },
};

/** A step picked in the tree: its workflow, its row marked. */
export const Step: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'step:cast/pack'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-step="pack"]')?.hasAttribute('data-current')).toBe(true));
    await expect(canvasElement.querySelector('[data-template-node="step:cast/pack"]'), 'its ancestors are open').not.toBeNull();
  },
};

/** An agent: its role, description, model and effort, skills, and the steps it is hired into. */
export const Agent: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'agent:smith'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('agent'));
    await expect(canvasElement.querySelector('[data-agent-line="Hired into"]')?.textContent).toContain('ship/load');
    await expect(canvasElement.querySelector('[data-agent-line="Model"]')?.textContent).toContain('sonnet');
  },
};

/** The same at 360 pixels: the definition list stacks. */
export const AgentNarrow: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 360, 'agent:courier'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('agent'));
    await expect(canvasElement.querySelector('[data-agent-line="Hired into"]')?.textContent).toContain('No step');
    await noSideways();
  },
};

/** The settings: "2 of 5 changed", the changed ones under the groups in the order the template names them. */
export const SettingsChanged: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'settings'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('settings'));
    await expect(canvasElement.querySelector('h2')?.textContent).toBe('2 of 5 changed');
    await expect([...canvasElement.querySelectorAll('[data-setting-heading]')].map((h) => h.getAttribute('data-setting-heading'))).toEqual([
      'Mill floor',
      'Dispatch',
    ]);
    await expect(canvasElement.querySelectorAll('[data-setting]').length).toBe(2);
  },
};

/** The same at 360 pixels: each row stacks its name, value and default. */
export const SettingsNarrow: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 360, 'settings'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('settings'));
    await noSideways();
  },
};

/** All five settings, after the switch: ungrouped last. */
export const SettingsAll: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'settings'),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await within(canvasElement).findByRole('radio', { name: /All/ }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-setting]').length).toBe(5));
    await expect(canvasElement.querySelector('[data-setting="notes"]')?.hasAttribute('data-setting-group')).toBe(false);
  },
};

/** A factory that changed nothing: no switch, every setting shown. */
export const SettingsNothingChanged: Story = {
  render: () => shaped(appliedSeeded(millFactory({ template: { ...millFactory().template!, settings: {} } })), 1100, 'settings'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('settings'));
    await expect(canvasElement.querySelector('h2')?.textContent).toBe('5 settings');
    await expect(canvasElement.querySelector('[data-show]'), 'no switch').toBeNull();
    await expect(canvasElement.querySelectorAll('[data-setting]').length).toBe(5);
  },
};

/** A template that names no group: a flat list under no heading. */
export const SettingsFlat: Story = {
  render: () => shaped(appliedSeeded(millFactory(), { template: FLAT }), 1100, 'settings'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('settings'));
    await expect(canvasElement.querySelectorAll('[data-template-view="settings"] section').length, 'one list').toBe(1);
    await expect(canvasElement.querySelector('[data-template-view="settings"] h3'), 'no heading').toBeNull();
  },
};

/** A setting opened by the keyboard: its meaning, its whole value, its default and the line to copy; nothing to edit. */
export const SettingOpened: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'settings'),
  play: async ({ canvasElement, userEvent }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-setting="heat"]')).not.toBeNull());
    const trigger = canvasElement.querySelector('[data-setting="heat"] button') as HTMLElement;
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-setting="heat"]')?.textContent).toContain(
        'nemia factory upgrade nemia --to 2.0.0 --set heat=5 --dry-run',
      ),
    );
    await expect(canvasElement.querySelector('[data-setting="heat"] [data-setting-whole]')?.textContent).toBe('5');
    await expect(canvasElement.querySelector('[data-setting="heat"] input, [data-setting="heat"] textarea'), 'nothing to edit').toBeNull();
    atRest();
  },
};

/** A branch the template brings nothing in: dimmed in the tree, and it says so. */
export const BranchEmpty: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'mcp'),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-template-view="mcp"]')?.textContent).toContain('This template brings none.'),
    );
  },
};

/** A branch with its rows, a leaf picked: its row marked. */
export const BranchLeaf: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'program:watch'),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-branch-row="program:watch"]')?.getAttribute('aria-current')).toBe('true'),
    );
  },
};

/** A markdown file, through the board's file view: the keys its frontmatter sets, then its body. */
export const FileMarkdown: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'file:agents/smith.md'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-file-view]')?.textContent).toContain('Caster'));
    await expect(canvasElement.querySelector('[data-template-view="file"] strong')?.textContent).toBe('check');
  },
};

/** The same at 360 pixels. */
export const FileNarrow: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 360, 'file:agents/smith.md'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('file'));
    await noSideways();
  },
};

/** A file that is not text: its size, no body. */
export const FileNotText: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'file:tools/die.bin'),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-template-view="file"]')?.textContent).toContain('This file is not text: 4 bytes.'),
    );
  },
};

/** The rules, through the same view. */
export const Rules: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'rules'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-file-view]')?.textContent).toContain('Never pour on a Friday'));
  },
};

/** Where the template's own name shows: the root's title. */
export const Named: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-template-view="template"] h2')?.textContent).toContain(MILL.metadata.name),
    );
  },
};
