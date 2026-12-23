import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import michroma from '@fontsource/michroma/files/michroma-latin-400-normal.woff2?url';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { Body, Focusable, Label, TooltipTrigger } from '@/components/ui/ds';
import { cn, focusRing } from '@/components/ui/ds/utils';
import { tipOf } from '../../../.storybook/play';
import { HeldTooltip } from './HeldTooltip';

/** The event a story's play sends its window to take a trigger off the page: its `detail` names which. */
const LEAVE = 'story-leave';

const BOARD: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 24, padding: 32, width: 360 };

/** What a trigger says, cut to its line where its box is narrower. */
const SAID = 'every other record kind moves into the store';

/**
 * A focusable mark, the trigger of a held tooltip that says `SAID`, under the heading `name`; once the window is sent `LEAVE` for `name` a
 * plain word stands in its place, the trigger gone and its `TooltipTrigger` kept, as a trigger is that swaps for another element. Where
 * `nowhere`, the mark is drawn nowhere and its tooltip open from the start. The case writes `data-tried` once React Aria opens its tooltip.
 */
function Case({
  name,
  width,
  repeats,
  nowhere,
  children,
}: {
  name: string;
  width?: number;
  repeats?: boolean;
  nowhere?: boolean;
  children: ReactNode;
}) {
  const [left, setLeft] = useState(false);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    const leave = (event: Event) => {
      if ((event as CustomEvent<string>).detail === name) setLeft(true);
    };
    window.addEventListener(LEAVE, leave);
    return () => window.removeEventListener(LEAVE, leave);
  }, [name]);
  return (
    <div data-case={name} data-tried={tried || undefined} style={{ width }}>
      <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
        {name}
      </Label>
      <TooltipTrigger defaultOpen={nowhere} onOpenChange={(open) => open && setTried(true)}>
        {left ? (
          <Body size="medium" component="span" colorRole="on-surface-variant" className="block">
            gone
          </Body>
        ) : (
          <Focusable>
            <Body
              size="medium"
              component="span"
              role="img"
              aria-label={SAID}
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard opens the tooltip by focusing it
              tabIndex={0}
              className={cn('block w-fit max-w-full truncate text-on-surface', nowhere && 'hidden', focusRing())}
            >
              {children}
            </Body>
          </Focusable>
        )}
        <HeldTooltip repeats={repeats}>{SAID}</HeldTooltip>
      </TooltipTrigger>
    </div>
  );
}

/**
 * A box that scrolls sideways, narrower than what it holds, and at its far end, out of view, a focusable mark whose held tooltip says
 * `SAID`, showing `children`: the focus scrolls the box to it.
 */
function Beyond({ children }: { children: ReactNode }) {
  return (
    <div data-case="beyond" style={{ width: 200 }}>
      <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
        beyond its box
      </Label>
      <div data-box className="overflow-x-auto">
        <div className="flex w-[600px] justify-end">
          <TooltipTrigger>
            <Focusable>
              <Body
                size="medium"
                component="span"
                role="img"
                aria-label={SAID}
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard opens the tooltip by focusing it
                tabIndex={0}
                className={cn('block w-fit text-on-surface', focusRing())}
              >
                {children}
              </Body>
            </Focusable>
            <HeldTooltip>{SAID}</HeldTooltip>
          </TooltipTrigger>
        </div>
      </div>
    </div>
  );
}

/** The kit's tooltip held to its trigger: drawn only where its trigger stands, and, where it repeats its trigger's text, only where cut. */
const meta: Meta<{ short: string }> = { title: 'Look/HeldTooltip' };
export default meta;

/** The trigger of the case named `name`. */
const triggerOf = (root: HTMLElement, name: string) => root.querySelector<HTMLElement>(`[data-case="${name}"] [role="img"]`)!;

/**
 * A tooltip open from the start over a trigger drawn nowhere is not drawn, where React Aria would place it at the window's top-left
 * corner; a text that reads whole opens no tooltip that repeats it, and one cut opens it, by the keyboard; a trigger that leaves the page
 * while its tooltip is open closes it. A press on a heading first puts React Aria in the pointer's mode, as a person's pointer does.
 */
export const Held: StoryObj<{ short: string }> = {
  args: { short: 'every record' },
  render: ({ short }) => (
    <div style={BOARD}>
      <Case name="whole" repeats>
        {short}
      </Case>
      <Case name="cut" width={160} repeats>
        {SAID}
      </Case>
      <Case name="drawn nowhere" nowhere>
        {SAID}
      </Case>
      <Case name="leaves while open">{SAID}</Case>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await expect(document.querySelectorAll('[role="tooltip"]'), 'a tooltip open over a trigger drawn nowhere is not drawn').toHaveLength(0);
    const whole = triggerOf(canvasElement, 'whole');
    await userEvent.tab();
    whole.focus();
    await waitFor(() => expect(canvasElement.querySelector('[data-case="whole"]')).toHaveAttribute('data-tried'));
    await expect(whole, 'a text that reads whole is described by nothing').not.toHaveAttribute('aria-describedby');
    await expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(0);
    await expect(await tipOf(userEvent, triggerOf(canvasElement, 'cut')), 'a cut text opens the whole').toHaveTextContent(SAID);
    (document.activeElement as HTMLElement | null)?.blur();
    await waitFor(() => expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(0));

    await userEvent.click(within(canvasElement).getByText('leaves while open'));
    const open = triggerOf(canvasElement, 'leaves while open');
    await userEvent.hover(open);
    await waitFor(() => expect(open).toHaveAttribute('aria-describedby'));
    window.dispatchEvent(new CustomEvent(LEAVE, { detail: 'leaves while open' }));
    await waitFor(() => expect(document.querySelectorAll('[role="tooltip"]'), 'the tooltip closes with its trigger gone').toHaveLength(0));
    await userEvent.unhover(canvasElement);
  },
};

/** Answers once the browser has drawn `count` frames. */
const frames = async (count: number) => {
  for (let i = 0; i < count; i += 1) await new Promise((drawn) => requestAnimationFrame(drawn));
};

/**
 * A mark out of view in a box that scrolls sideways, reached by the keyboard: the focus scrolls the box to it, and its tooltip, which
 * React Aria closes on any scroll around its trigger, is drawn once the mark stands still and stays open, as a runs table's Clock reached
 * by its arrows at a phone's width does.
 */
export const ScrolledToByTheFocus: StoryObj<{ short: string }> = {
  args: { short: 'every record' },
  render: ({ short }) => (
    <div style={BOARD}>
      <Beyond>{short}</Beyond>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const mark = triggerOf(canvasElement, 'beyond');
    const box = canvasElement.querySelector<HTMLElement>('[data-case="beyond"] [data-box]')!;
    await tipOf(userEvent, mark);
    await expect(box.scrollLeft, 'the focus scrolled the box to its mark').toBeGreaterThan(0);
    await frames(3);
    await expect(mark, 'the scroll closed nothing: the tooltip still describes the mark').toHaveAttribute('aria-describedby');
    await expect(document.getElementById(mark.getAttribute('aria-describedby') ?? ''), 'and it says the whole').toHaveTextContent(SAID);
  },
};

/** The face the late mark is written in, and what lets its file through: held until the story's play asks for it. */
const LATE = 'Late face';
const late = { arrive: () => {} };

/**
 * A mark focused before its face is in, as on a page just opened: the face lays its text out again at another width, and the tooltip is
 * drawn once it has, and stays open.
 */
export const FaceArrivesLate: StoryObj<{ short: string }> = {
  args: { short: 'every record' },
  tags: ['network'],
  parameters: {
    msw: [
      http.get('/late-face', async () => {
        await new Promise<void>((arrived) => {
          late.arrive = arrived;
        });
        return HttpResponse.arrayBuffer(await (await fetch(michroma)).arrayBuffer());
      }),
    ],
  },
  render: ({ short }) => (
    <div style={BOARD}>
      <Case name="late">
        <span style={{ fontFamily: `'${LATE}', sans-serif` }}>{short}</span>
      </Case>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const mark = triggerOf(canvasElement, 'late');
    const { width } = mark.getBoundingClientRect();
    const face = new FontFace(LATE, 'url(/late-face)');
    document.fonts.add(face);
    await userEvent.tab();
    await expect(mark).toHaveFocus();
    await frames(6);
    late.arrive();
    await face.loaded;
    await waitFor(() => expect(Math.abs(mark.getBoundingClientRect().width - width)).toBeGreaterThan(1));
    await frames(6);
    await expect(mark, 'the tooltip describes the mark as its face laid it out').toHaveAttribute('aria-describedby');
  },
};
