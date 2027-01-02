'use client';

import { Body, Focusable, TooltipTrigger } from '../ds/index.ts';
import { HeldTooltip } from './HeldTooltip.tsx';
import { cn, focusRing } from '../ds/utils.ts';
import { ink } from '../facts/meaning.ts';
import { CopyHeld, type CopyOf, NOUN } from './CopyPress.tsx';
import { useCopy } from './useCopy.ts';

/** How an id is drawn: the mono face, quiet, on one line (`WRAPPED_ID`, where the id may break). */
const ID = 'font-mono whitespace-nowrap text-on-surface-variant';

/** How a whole id is drawn where it may wrap: it breaks anywhere inside its line, and the control stays beside its last line. */
const WRAPPED_ID = 'min-w-0 font-mono whitespace-normal text-on-surface-variant [overflow-wrap:anywhere]';

/** How a text in a box is drawn: its lines kept, wrapped in the box, selected whole by one press. */
const BOXED = 'min-w-0 font-mono break-all whitespace-pre-wrap text-on-surface select-all bg-surface-container-high';

/** What each box holds: a command to type, a code to read off the screen, or one line that fills its room and scrolls in it. */
const BOX = {
  box: { size: 'small', line: 'gap-1', text: cn(BOXED, 'px-2 py-1'), beside: 'box', scrolls: false },
  code: { size: 'large', line: 'gap-1', text: cn(BOXED, 'px-3 py-2 tracking-widest'), beside: 'box', scrolls: false },
  line: {
    size: 'small',
    line: 'flex-1 gap-2',
    text: 'min-w-0 flex-1 overflow-x-auto whitespace-nowrap bg-surface-container-highest px-2 py-1 font-mono',
    beside: 'line',
    scrolls: true,
  },
} as const;

/** `text` with each of its words kept on one line that has the room for it: a command breaks between them, never at a hyphen inside one. */
const wordsWhole = (text: string) =>
  text.split(/(\s+)/).map((part, at) =>
    at % 2 === 1 ? (
      part
    ) : (
      // oxlint-disable-next-line react/no-array-index-key -- a part is its place in the text
      <span key={at} className="inline-block max-w-full">
        {part}
      </span>
    ),
  );

/** How an id is drawn, for `CopyText`. */
type IdDrawn = { short?: boolean; room?: number; wrap?: boolean };

/** The id itself: whole, or its last four characters with the whole in a tooltip. */
function Id({ id, short, room, wrap, copied }: IdDrawn & { id: string; copied: boolean }) {
  const style = room ? { minWidth: `${room}ch` } : undefined;
  if (!short)
    return (
      <Body size="small" component="span" data-run-id style={style} className={wrap ? WRAPPED_ID : ID}>
        {wrap ? wordsWhole(id) : id}
      </Body>
    );
  return (
    <TooltipTrigger delay={300}>
      <Focusable>
        <Body
          size="small"
          component="span"
          data-run-id
          role="img"
          aria-label={id.slice(-4)}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard opens the whole id's tooltip by focusing it
          tabIndex={0}
          style={style}
          className={cn(ID, copied && ink.alive, focusRing())}
        >
          {id.slice(-4)}
        </Body>
      </Focusable>
      <HeldTooltip>{id}</HeldTooltip>
    </TooltipTrigger>
  );
}

/**
 * A text in the mono face with the control that copies it (`CopyPress`): a run's id, a card's name, a command, a code. Pressed, it says
 * so for a moment (`data-copied`), or that it could not; what is copied is always the whole text. Drawn as an id, quiet on its line,
 * unless `boxed`. `short` shows the id's last four characters beside a run's title, which take the hue of a session at work for that
 * moment, and the whole id in the kit's tooltip, on hover and on focus. `room` lets ids of different lengths hold their controls, and
 * what follows, at one edge. `wrap` is for a card whose name may be longer than the card is wide; a command breaks between its words.
 *
 * @param props.text - the text, which is what is copied.
 * @param props.of - what the text is, for the control's label.
 * @param props.boxed - draw it in a box: `box` keeps its lines and wraps them, `code` is the same larger, to read off the screen, and
 *   `line` fills its room and scrolls in it.
 * @param props.short - show the id's last four characters alone.
 * @param props.room - how many characters wide the id is drawn at least.
 * @param props.wrap - let the whole id wrap inside its line, the control staying inside beside it.
 */
export function CopyText({
  text,
  of = 'run',
  boxed,
  ...id
}: { text: string; of?: CopyOf } & (({ boxed: keyof typeof BOX } & { [K in keyof IdDrawn]?: never }) | ({ boxed?: never } & IdDrawn))) {
  const held = useCopy(text);
  const copied = held.said === 'copied';
  const box = boxed && BOX[boxed];
  return (
    <span
      data-copy-text={text}
      data-copied={copied || undefined}
      className={box ? cn('flex min-w-0 items-center', box.line) : id.wrap ? 'flex max-w-full items-start' : 'inline-flex items-center'}
    >
      {box ? (
        <Body size={box.size} component="span" className="contents">
          <code
            {...(box.scrolls ? { role: 'group', 'aria-label': `The ${NOUN[of]}` } : {})}
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a box that scrolls is reached by the keyboard
            tabIndex={box.scrolls ? 0 : undefined}
            className={cn(box.text, box.scrolls && focusRing())}
          >
            {text}
          </code>
        </Body>
      ) : (
        <Id id={text} copied={copied} {...id} />
      )}
      <CopyHeld held={held} text={text} of={of} beside={box ? box.beside : 'id'} />
    </span>
  );
}
