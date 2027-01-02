import type { CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { type Readiness, WALL_NEED } from 'objects';
import { expect, fn, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import { ReadinessList, ReadinessReading } from './ReadinessList';
import { WallRow } from './WallRow';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { MISSING } from '../../../.storybook/fixtures/wall';
import { saysReading } from '../../../.storybook/unread';

/** The readiness read as the Setup page draws it: pieces missing, in place and unknown, with fixes typed and started. */
const meta: Meta = { title: 'Store/ReadinessList' };
export default meta;

/** A server half set up: the harness's token missing, its service in place, the bind unknown, and a workflow's sign-in missing. */
const HALF: Readiness = {
  ready: false,
  pieces: [
    {
      name: 'harness-token',
      area: 'harness',
      state: 'missing',
      message: 'no token of the harness is set: a session cannot start',
      fixes: [{ message: 'set the token the harness made for you', command: 'tool token set', startable: false }],
    },
    { name: 'service', area: 'service', state: 'met', message: 'the service runs, and lingers after you log out', fixes: [] },
    { name: 'bind', area: 'bind', state: 'unknown', message: 'the bound address could not be read', fixes: [], addressKind: 'private' },
    {
      name: 'git-identity',
      area: 'place',
      state: 'missing',
      message: 'git has a name and an email to commit under',
      fixes: [
        {
          message: 'set the name and the email git commits under, for this machine',
          command: 'git config --global user.name "$NEMIA_ANSWER_NAME"',
          startable: true,
          index: 0,
          asks: [
            { name: 'name', message: 'the name your commits are made under' },
            { name: 'email', message: 'the email your commits are made under' },
          ],
        },
      ],
    },
    {
      name: 'tool-sign-in',
      area: 'workflow',
      state: 'missing',
      message: 'the tool is signed in with the scope the workflow needs',
      factory: 'acme',
      workflow: 'build',
      fixes: [
        { message: 'sign in with a device code', command: 'tool auth login', startable: true, index: 0, code: '[A-Z0-9]{4}-[A-Z0-9]{4}' },
      ],
    },
  ],
};

/** A harness installed and signed out: its install in place, offering Deactivate, and its sign-in's commands to type. */
const ACTIVATED: Readiness = {
  ready: false,
  pieces: [
    {
      name: 'agent-one',
      area: 'harness',
      state: 'met',
      message: 'Agent One is installed: 1.2.3, the version this release was tested with',
      fixes: [{ message: 'deactivate it', command: 'tool doctor fix agent-one --index 1', startable: true, index: 1, kind: 'removes' }],
      harness: { name: 'agent-one', part: 'install' },
    },
    {
      name: 'agent-one-sign-in',
      area: 'harness',
      state: 'missing',
      message: 'Agent One is signed in',
      fixes: [{ message: 'sign in through the browser', command: 'agent-one auth login', startable: false, kind: 'typed' }],
      harness: { name: 'agent-one', part: 'sign-in' },
    },
  ],
};

/** A machine whose one missing piece is its wall. */
const UNWALLED: Readiness = {
  ready: false,
  pieces: [
    { name: 'linger', area: 'machine', state: 'met', message: 'the service lingers after you log out', fixes: [] },
    {
      name: WALL_NEED,
      area: 'machine',
      state: 'missing',
      message: MISSING.message,
      fixes: MISSING.fixes.map((fix) => ({ ...fix, startable: false, kind: 'typed' as const })),
    },
  ],
};

/** Everything in place. */
const READY: Readiness = {
  ready: true,
  pieces: [{ name: 'service', area: 'service', state: 'met', message: 'the service runs, and lingers after you log out', fixes: [] }],
};

/** What a fix's Start sends. */
const onStart = fn();

/** A box as wide as a phone. */
const PHONE: CSSProperties = { width: 360 };

/** A box as wide as Setup's column. */
const WIDE: CSSProperties = { width: 760 };

/** A server half set up, in Setup's column. */
export const Missing: StoryObj = {
  render: () => (
    <div style={WIDE}>
      <ReadinessList readiness={HALF} onStart={() => undefined} />
    </div>
  ),
};

/** The same at a phone's width: the commands wrap, nothing runs out of the box. */
export const Phone: StoryObj = {
  render: () => (
    <div style={PHONE}>
      <ReadinessList readiness={HALF} onStart={() => undefined} />
    </div>
  ),
};

/** A start the api refused, said under its fix. */
export const Refused: StoryObj = {
  render: () => (
    <div style={WIDE}>
      <ReadinessList
        readiness={HALF}
        onStart={() => undefined}
        refused={{ key: 'acme/build/tool-sign-in/0', message: 'the factory acme is not trusted: trust it, then start the fix again' }}
      />
    </div>
  ),
};

/** A fix that asks first, opened at a phone's width: a field for each answer, why its last start was refused, then Start and Cancel. */
export const AsksFirst: StoryObj<typeof ReadinessList> = {
  args: { readiness: HALF, onStart, refused: { key: '//git-identity/0', message: 'git answered nothing: start the fix again' } },
  render: (args) => (
    <div style={PHONE}>
      <ReadinessList {...args} />
    </div>
  ),
  beforeEach: () => {
    onStart.mockClear();
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Start…' }));
    const form = within(within(canvasElement).getByRole('form', { name: /^Answers for/ }));
    const said = within(canvasElement)
      .getAllByRole('alert')
      .filter((one) => one.textContent !== '');
    await expect(said, 'the refusal is said once').toHaveLength(1);
    await expect(form.getAllByRole('alert'), "and is the open form's").toContain(said[0]);
    await expect(said[0]).toBeVisible();
    await userEvent.type(form.getByRole('textbox', { name: 'the name your commits are made under' }), 'Kim');
    await expect(form.getByRole('button', { name: 'Start' })).toBeDisabled();
    await userEvent.type(form.getByRole('textbox', { name: 'the email your commits are made under' }), 'kim@example.com{Enter}');
    await expect(onStart).toHaveBeenCalledTimes(1);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    atRest();
  },
};

/** A harness's Deactivate refused while a run that needs it has not finished, said under it as any refused start is. */
export const DeactivateRefused: StoryObj = {
  render: () => (
    <div style={WIDE}>
      <ReadinessList
        readiness={ACTIVATED}
        onStart={() => undefined}
        refused={{
          key: '//agent-one/1',
          message: 'agent-one is needed by a run that has not finished: stop it (tool cancel run-1), then deactivate it again',
        }}
      />
    </div>
  ),
};

/** Everything in place. */
export const Ready: StoryObj = {
  render: () => (
    <div style={WIDE}>
      <ReadinessList readiness={READY} onStart={() => undefined} />
    </div>
  ),
};

/** The list while what the server has in place is read, as Setup's route draws it: the shape of its areas and pieces. */
export const Reading: StoryObj = {
  args: {},
  render: () => (
    <div style={{ width: 760 }}>
      <ReadinessReading />
    </div>
  ),
  play: saysReading('Reading setup…'),
};

/** A list whose machine cannot wall: the wall's own row stands in the place of its piece, and the count above still counts it. */
export const WithTheWall: StoryObj = {
  args: {},
  render: () => (
    <QueryClientProvider client={seeded([])}>
      <div style={WIDE}>
        <ReadinessList readiness={UNWALLED} wall={<WallRow wall={MISSING} />} onStart={() => undefined} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-readiness-said]')).toHaveTextContent('1 missing.');
    await expect(canvasElement.querySelectorAll('[data-piece="wall"]')).toHaveLength(1);
    await expect(canvasElement.querySelector('[data-area="machine"] [data-wall="missing"]')).not.toBeNull();
  },
};
