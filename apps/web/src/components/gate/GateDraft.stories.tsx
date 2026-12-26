import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { expect, screen, waitFor, within } from 'storybook/test';
import { Button, ButtonGroup } from '@/components/ui/ds';
import { whoamiQuery } from '@/lib/api/tokens';
import type { StepView } from '@/lib/runView';
import { asking, forgetSent, gateHandlers, gateRun, gateSent, KEEP } from '../../../.storybook/fixtures/gate';
import { clientFor } from '../../../.storybook/fixtures/runPage';
import { NOW } from '../../../.storybook/fixtures/steps';
import { signedIn } from '../../../.storybook/gateRole';
import { gateIn, pressIn } from '../../../.storybook/gate';
import { optionIn } from '../../../.storybook/questionsAt';
import { TryPicker } from '../step/part/TryPicker';
import { Gate } from './Gate';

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

/** A question answered in the closeout's reader is answered at the gate, and the gate's one press sends it. */
export const AnsweredInTheReader: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(gateIn(canvasElement).getByRole('button', { name: 'Read the spec' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(await within(sheet).findByRole('tab', { name: /Open/ }));
    await waitFor(() => expect(sheet.querySelector('[data-questions-state="open"]')).not.toBeNull());
    await userEvent.click(optionIn(sheet, 'Everything'));
    await expect(gateSent.approve, 'a press on an option sends nothing').toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: /close/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await expect(optionIn(canvasElement, 'Everything')).toHaveAttribute('data-selected', 'true');
    await userEvent.click(pressIn(canvasElement));
    await waitFor(() => expect(gateSent.approve).toMatchObject({ answers: [{ question: KEEP.title, chose: ['Everything'] }] }));
  },
};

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
