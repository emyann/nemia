import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { expect, waitFor } from 'storybook/test';
import { Button, ButtonGroup } from 'ui/ds';
import { whoamiQuery } from '@/lib/api/tokens';
import type { StepView } from '@/lib/runView';
import { asking, forgetSent, gateHandlers, gateRun, gateSent } from '../../../.storybook/fixtures/gate';
import { KEEP } from 'ui/stories/questions';
import { clientFor } from '../../../.storybook/fixtures/runPage';
import { NOW } from '../../../.storybook/fixtures/steps';
import { signedIn } from '../../../.storybook/gateRole';
import { optionIn } from 'ui/stories/questions';
import { TryPicker } from '../step/part/TryPicker';
import { Gate } from './Gate';
import { GateAside } from './GateAside';
import { GateHeld } from './GateHeld';

/** The gate of a step that asks one question, closed and opened, on its first try and its second, over one page's client. */
function Page({ olderShown }: { olderShown: boolean }) {
  const [second, setSecond] = useState(olderShown);
  const [open, setOpen] = useState(true);
  const run = gateRun({ closeout: asking([KEEP]), questions: [KEEP], ...(second ? { answered: 'Ask it again.' } : {}) });
  const [client] = useState(() => {
    const made = clientFor(run);
    made.setQueryData(whoamiQuery.queryKey, signedIn('owner'));
    return made;
  });
  const [design] = run.steps;
  const older = { ...design, shown: 1, closeout: design.tries[0]?.closeout ?? null } as StepView;
  return (
    <QueryClientProvider client={client}>
      <div className="space-y-6" style={{ width: 640, maxWidth: '100%' }}>
        <ButtonGroup aria-label="The page">
          <Button variant="outlined" onPress={() => setOpen(!open)}>
            {open ? 'Close the gate' : 'Open the gate'}
          </Button>
          <Button variant="outlined" onPress={() => setSecond(true)}>
            Next try
          </Button>
        </ButtonGroup>
        {olderShown && <TryPicker step={design.name} tries={design.tries} shown={older.shown} />}
        {open && <Gate run={run} step={olderShown ? older : design} place="page" now={NOW} />}
      </div>
    </QueryClientProvider>
  );
}

/** The answers a person is giving at a gate: one draft, whatever draws the question, for the try that asks it. Nothing new moves. */
const meta: Meta<typeof Page> = {
  title: 'Run/GateDraft',
  component: Page,
  tags: ['network'],
  args: { olderShown: false },
  parameters: { msw: { handlers: gateHandlers() } },
  beforeEach: forgetSent,
};
export default meta;

type Story = StoryObj<typeof Page>;

/** The answers are kept while the gate is closed, and the next try starts from its own pick. */
export const KeptForItsTry: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(optionIn(canvasElement, 'Everything'));
    await userEvent.click(canvas.getByRole('button', { name: 'Close the gate' }));
    await expect(canvasElement.querySelector('[data-gate]')).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Open the gate' }));
    await expect(optionIn(canvasElement, 'Everything')).toHaveAttribute('data-selected', 'true');
    await userEvent.click(canvas.getByRole('button', { name: 'Next try' }));
    await waitFor(() => expect(optionIn(canvasElement, 'Its closeouts')).toHaveAttribute('data-selected', 'true'));
    await expect(optionIn(canvasElement, 'Everything')).not.toHaveAttribute('data-selected');
  },
};

/** While the page shows an older try, the gate still asks what the try that stands asks. */
export const OlderTryShown: Story = {
  args: { olderShown: true },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('radio', { name: 'try 1' })).toBeChecked();
    await expect(canvasElement.querySelectorAll('fieldset[data-question]').length).toBe(1);
    await expect(optionIn(canvasElement, 'Its closeouts')).toHaveAttribute('data-selected', 'true');
  },
};

/** A gate held around the whole page, as a step's page holds it, which the run is read past and then waits again. */
function HeldAround() {
  const [past, setPast] = useState(false);
  const waiting = gateRun({});
  const run = past ? { ...waiting, waitingOnYou: [] } : waiting;
  const [client] = useState(() => {
    const made = clientFor(waiting);
    made.setQueryData(whoamiQuery.queryKey, signedIn('owner'));
    return made;
  });
  return (
    <QueryClientProvider client={client}>
      <div className="space-y-6" style={{ width: 320, maxWidth: '100%' }}>
        <Button variant="outlined" onPress={() => setPast(!past)}>
          {past ? 'Take it back' : 'Read past the gate'}
        </Button>
        <GateHeld run={run} step={run.steps[0]}>
          {!past && <GateAside chipOf={() => undefined} way={{ show: () => undefined }} onFollow={() => undefined} />}
        </GateHeld>
      </div>
    </QueryClientProvider>
  );
}

/** An approval taken back: the gate that waits again asks again, and says nothing of the word it was given. */
export const AsksAgain: Story = {
  render: () => <HeldAround />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const press = () => canvasElement.querySelector<HTMLButtonElement>('[data-gate-press]');
    await waitFor(() => expect(press()).not.toBeNull());
    await userEvent.click(press() as HTMLButtonElement);
    await waitFor(() => expect(gateSent.approve).not.toBeNull());
    await waitFor(() => expect(canvasElement.querySelector('[data-gate="taken"]')).not.toBeNull());
    await userEvent.click(canvas.getByRole('button', { name: 'Read past the gate' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Take it back' }));
    await waitFor(() => expect(press()).not.toBeNull());
    await expect(canvasElement.querySelector('[data-gate="taken"]')).toBeNull();
  },
};
