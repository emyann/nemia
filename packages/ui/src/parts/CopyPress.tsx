'use client';

import { Check, Copy, type LucideIcon } from 'lucide-react';
import { IconButton } from '../ds/index.ts';
import { useCopy, type CopySaid } from './useCopy.ts';

/** What the control says once pressed, to a screen reader. */
const SAID: Record<CopySaid, string> = { copy: '', copied: 'Copied', failed: 'Could not copy: select it and copy it' };

/** What is copied, as the control's label says it. */
export const NOUN = {
  run: 'run id',
  card: 'card name',
  file: 'file path',
  path: 'path',
  token: 'token',
  command: 'command',
  commit: 'commit',
  code: 'code',
} as const;

/** What a copy control copies. */
export type CopyOf = keyof typeof NOUN;

/** `Icon` as the kit's icon button takes one, drawn `across` pixels wide whatever size the button hands it. */
const glyphOf = (Icon: LucideIcon, across: number) =>
  function Glyph({ className }: { size?: number; className?: string }) {
    return <Icon data-copy-glyph size={across} className={className} />;
  };

/** The glyph at rest and the one of a moment just copied, `across` pixels wide. */
const glyphs = (across: number) => ({ rest: glyphOf(Copy, across), done: glyphOf(Check, across) });

/**
 * How the control is drawn by what it stands beside. An `id`'s is pulled in around its glyph: three pixels over the id, so the glyph
 * stands seven from it, and eight up and down, so the line that holds it is as tall as the id's own; its box and its target keep their
 * size, and reach over what is around it. A `line`'s alone is `titled`: it says its words on hover too, where an id and a box say none.
 */
const BESIDE = {
  id: { size: 'xsmall', ...glyphs(12), className: '-my-2 -ml-0.75', classNames: undefined, titled: false },
  box: { size: 'small', ...glyphs(14), className: undefined, classNames: undefined, titled: false },
  line: {
    size: 'xsmall',
    ...glyphs(20),
    className: 'w-11',
    classNames: { icon: 'text-on-surface', stateLayer: 'bg-on-surface' },
    titled: true,
  },
} as const;

/** What a copy control is told: what it copies, what that is, and what it stands beside. */
type Pressed = { text: string; of: CopyOf; beside?: keyof typeof BESIDE };

/**
 * The copy control over a copy its caller holds (`useCopy`), for a part that draws the copied moment itself (`CopyText`).
 * @param props.held What `useCopy` answered for `text`.
 * @param props.text The text copied.
 * @param props.of What the text is, for the control's label.
 * @param props.beside What the control stands beside.
 */
export function CopyHeld({ held: { said, copy }, text, of, beside = 'line' }: Pressed & { held: ReturnType<typeof useCopy> }) {
  const { rest, done, titled, ...drawn } = BESIDE[beside];
  return (
    <span title={titled ? SAID[said] || `Copy the ${NOUN[of]}` : undefined} className="inline-flex shrink-0">
      <IconButton
        {...drawn}
        variant="standard"
        icon={said === 'copied' ? done : rest}
        data-copy
        aria-label={`Copy the ${NOUN[of]} ${text}`}
        onPress={copy}
      />
      <span role="status" className="sr-only">
        {SAID[said]}
      </span>
    </span>
  );
}

/**
 * The one copy control: an icon press that copies `text`, and for a moment shows a check and says "Copied" to a screen reader, or says
 * that it could not, so a person selects the text instead. Outside a secure context, where the page has no clipboard, it copies through
 * the selection (`copyAndSay`). Text drawn with its control is `CopyText`.
 * @param props.text The text copied, whole, however it is drawn.
 * @param props.of What the text is, for the control's label.
 * @param props.beside What the control stands beside: an `id` in small type, a `box` of text, or a `line`, which it is where left out.
 */
export function CopyPress({ text, of, beside }: Pressed) {
  return <CopyHeld held={useCopy(text)} text={text} of={of} beside={beside} />;
}
