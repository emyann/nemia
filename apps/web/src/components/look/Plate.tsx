import type { CSSProperties, ReactNode } from 'react';
import { filled } from '@/lib/meaning';
import { cn } from '@/components/ui/ds/utils';
import { Headline, Label, Title } from '@/components/ui/ds';

/** Bars of the plate's own ink, `widths` in pixels, an inked bar and a gap in turn, repeated along the barcode. */
function bars(widths: readonly number[]) {
  let at = 0;
  const stops = widths.map((width, i) => {
    const from = at;
    at += width;
    return `${i % 2 === 0 ? 'currentColor' : 'transparent'} ${from === 0 ? '0' : `${from}px`} ${at}px`;
  });
  return { backgroundImage: `repeating-linear-gradient(90deg, ${stops.join(', ')})` };
}

/** Each plate's own barcode, read by nobody: no two hues carry the same. */
const BARCODE: Record<PlateHue, CSSProperties> = {
  yours: bars([2, 1, 1, 3, 3, 2]),
  alive: bars([1, 2, 3, 1, 1, 3]),
  grey: bars([3, 1, 1, 3, 2, 3]),
};

/** The label face drawn wide, as the look's counts and headings are. */
const WIDE: CSSProperties = { fontStretch: '125%' };

/** The ground a plate is drawn on: what waits on a person, a session at work, or `grey`, what is at rest. */
export type PlateHue = 'yours' | 'alive' | 'grey';

/**
 * The look's plate, a section's heading: its `count` large, its `title` as an `h2`, its `hue`'s barcode, on its ground under a
 * label's grain. `quiet` is the plate of a section that holds nothing: in grey whatever its hue, and with no barcode;
 * so is one with no `count`, its read not in, which is its title alone, as tall, since a figure would say what nobody knows yet.
 */
export function Plate({
  count,
  title,
  hue = 'yours',
  quiet: empty = false,
}: {
  count?: number;
  title: string;
  hue?: PlateHue;
  quiet?: boolean;
}) {
  const quiet = empty || count === undefined;
  return (
    <div
      data-plate={quiet ? 'quiet' : 'loud'}
      data-plate-hue={quiet ? 'grey' : hue}
      data-grain="label"
      className={cn('inline-flex min-h-12 items-center gap-3 rounded-sticker px-3.5 py-2', quiet ? filled.grey : filled[hue])}
    >
      {count !== undefined && (
        <span data-plate-count className="font-label text-[30px] leading-8 font-extrabold tracking-[-0.02em]" style={WIDE}>
          {count}
        </span>
      )}
      <Label size="large" component="h2" className="m-0 font-label font-extrabold uppercase" style={WIDE}>
        {title}
      </Label>
      {!quiet && <span aria-hidden="true" data-plate-barcode className="ml-1.5 h-[26px] w-[54px] flex-none" style={BARCODE[hue]} />}
    </div>
  );
}

/** The rule under a page's name, a hairline the whole width of the `h1`. */
const HAIRLINE: CSSProperties = { backgroundColor: 'var(--md-sys-color-outline-variant)' };

/** The rule's lit part, under the name alone, in the name's own ink: it says no meaning, so it takes no hue. */
const LIT: CSSProperties = { backgroundColor: 'var(--md-sys-color-on-surface)' };

/**
 * A page's name in the look: the brand face in capitals, as the page's `h1`, 18 pixels over its rule; a display's size in a page's column
 * of 512 pixels or more, a headline's in a narrower one, the column beside a factory's pane at 768 among them, so a long name stays in it.
 * The rule is a line of its own nobody reads, under the name, so the name keeps a ground a contrast measure can read: lit in the name's own
 * ink exactly as wide as the name, whatever its length, and a hairline on to the end of the `h1`. In the frame's head, one line tall, a
 * name of several words is `inHead`: it never wraps, and is a title's size in a head under 448 pixels, a phone's, so it is read whole.
 */
export function PageName({ inHead = false, children }: { inHead?: boolean; children: ReactNode }) {
  const name = (
    <>
      <span aria-hidden="true" data-page-rule className="absolute inset-x-0 bottom-0 h-px" style={HAIRLINE} />
      <span data-page-name-text className="relative block w-fit">
        {children}
        <span aria-hidden="true" data-page-rule-lit className="absolute inset-x-0 -bottom-4.5 h-px" style={LIT} />
      </span>
    </>
  );
  if (inHead)
    return (
      <Title
        size="medium"
        component="h1"
        colorRole="on-surface"
        data-page-name
        className="relative m-0 pb-4.5 font-brand whitespace-nowrap uppercase @md/head:text-headline-small @md/head:font-headline-small"
      >
        {name}
      </Title>
    );
  return (
    <Headline
      size="small"
      component="h1"
      colorRole="on-surface"
      data-page-name
      className="relative m-0 pb-4.5 font-brand uppercase @lg/page:text-display-small @lg/page:font-display-small"
    >
      {name}
    </Headline>
  );
}
