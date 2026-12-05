import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { PermissionsView } from './FactoryPermissions';
import type { FactoryPermissions } from '../../lib/api/factories';

/** A factory with a home, a repository and a shared folder, rules of all three effects, and two steps, one starting in the workspace. */
const MIXED = {
  factory: 'acme',
  home: true,
  sources: [
    { heldIn: 'home', volume: null, file: '/srv/acme/home/.claude/settings.json', readBy: 'sessions-in-home', error: null },
    { heldIn: 'repository', volume: 'api', file: '/srv/api/.claude/settings.json', readBy: 'sessions-in-repository', error: null },
    { heldIn: 'shared', volume: 'notes', file: '/srv/notes/.claude/settings.json', readBy: 'no-session', error: null },
  ],
  rules: [
    { rule: 'Bash(ls)', effect: 'allow', heldIn: 'home', volume: null, file: '/srv/acme/home/.claude/settings.json' },
    { rule: 'Bash(rm:*)', effect: 'deny', heldIn: 'home', volume: null, file: '/srv/acme/home/.claude/settings.json' },
    { rule: 'Bash(git push:*)', effect: 'ask', heldIn: 'repository', volume: 'api', file: '/srv/api/.claude/settings.json' },
    { rule: 'Read(.env)', effect: 'deny', heldIn: 'shared', volume: 'notes', file: '/srv/notes/.claude/settings.json' },
  ],
  offered: { everyRun: ['house-style'], byRepository: [{ volume: 'api', names: ['repo-tips'] }] },
  steps: [
    {
      workflow: 'ship',
      step: 'build',
      agent: 'ada',
      startsIn: 'home',
      rulesFrom: [{ heldIn: 'home', volume: null }],
      fence: [{ key: 'disallowedTools', value: 'Bash(curl:*)' }],
      named: [
        { name: 'repo-tips', from: 'agent' },
        { name: 'ledger', from: 'step' },
      ],
      mcp: ['docs'],
    },
    {
      workflow: 'ship',
      step: 'check',
      agent: null,
      startsIn: 'workspace',
      rulesFrom: [{ heldIn: 'repository', volume: 'api' }],
      fence: [],
      named: [],
      mcp: [],
    },
  ],
  unloaded: [],
} satisfies FactoryPermissions;

/** The page's body, one story a state: a factory with every kind of file and step, one with nothing, and one whose file does not read. */
const meta: Meta<typeof PermissionsView> = {
  title: 'Factory/FactoryPermissions',
  component: PermissionsView,
  args: { permissions: MIXED },
};
export default meta;

type Story = StoryObj<typeof PermissionsView>;

/** Each file under its origin, a shared folder's saying that no session reads it, and each step with its agent and where it starts. */
export const Mixed: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-permission-source="notes"] [data-permission-rule="Read(.env)"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-permission-source="notes"] [data-read-by-words]')).toHaveTextContent('no session');
    await expect(canvasElement.querySelector('[data-permission-step="ship/check"]')).toHaveAttribute('data-starts-in', 'workspace');
    await expect(canvasElement.querySelector('[data-permission-step="ship/build"]')).toHaveTextContent('Agent: ada');
  },
};

/** A factory with no settings file and no workflow says so in plain words. */
export const None: Story = {
  args: { permissions: { ...MIXED, sources: [], rules: [], steps: [], offered: { everyRun: [], byRepository: [] } } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-permissions-none]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-steps-none]')).not.toBeNull();
  },
};

/** A settings file that does not read says how to fix it, and a workflow that does not load says why. */
export const Broken: Story = {
  args: {
    permissions: {
      ...MIXED,
      sources: [{ ...MIXED.sources[0], error: '/srv/acme/home/.claude/settings.json is not JSON. Fix the file, or remove it.' }],
      rules: [],
      steps: [],
      unloaded: [{ workflow: 'ship', message: 'build: says no place.' }],
    },
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-permission-error]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-unloaded="ship"]')).not.toBeNull();
  },
};
