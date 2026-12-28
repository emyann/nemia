/** What the stories of the parts are drawn on and with: the grounds a part is shown on, and pictures and texts that read no network. */
import type { CSSProperties } from 'react';

/** A card's ground around a part, as a part stands on a card. */
export const ON_CARD: CSSProperties = { display: 'inline-block', padding: 16, background: 'var(--md-sys-color-surface-container-low)' };

/** The page's own ground around a part, with room for a glow. */
export const ON_PLAIN: CSSProperties = { display: 'inline-block', padding: 40, background: 'var(--md-sys-color-background)' };

/** What a card in a frame holds its lines in. */
export const CARD: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 16, padding: '22px 26px 24px' };

/** A picture of `width` by `height` as a data address, so no story reads the network: a black page with `shapes` drawn on it in greys. */
const drawnPicture = (width: number, height: number, shapes: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%"/>${shapes}</svg>`,
  )}`;

/** Three cards in a row of a page 1440 wide. */
const CARDS = [60, 475, 890]
  .map(
    (x) =>
      `<rect x="${x}" y="66" width="372" height="176" fill="white" fill-opacity="0.12" stroke="white" stroke-opacity="0.1" stroke-width="2"/>`,
  )
  .join('');

/** The page's one action, bottom right of its cards. */
const ACTION = '<path d="M1164 324h146l40 28v36h-186z" fill="white" fill-opacity="0.85"/>';

/** A panel that lay over the page before. */
const PANEL =
  '<rect x="250" y="40" width="430" height="560" fill="white" fill-opacity="0.25" stroke="white" stroke-opacity="0.2" stroke-width="2"/>';

/** A page's picture, 1440 by 900. */
export const PAGE_PICTURE = drawnPicture(1440, 900, CARDS + ACTION);

/** The same page before, a panel over it and no action. */
export const PAGE_BEFORE = drawnPicture(1440, 900, CARDS + PANEL);

/** The page after, grown to 1200 tall. */
export const PAGE_GROWN = drawnPicture(
  1440,
  1200,
  `${CARDS}${ACTION}<rect x="60" y="960" width="1320" height="176" fill="white" fill-opacity="0.12" stroke="white" stroke-opacity="0.1" stroke-width="2"/>`,
);

/** A page as a phone draws it, 390 by 844. */
export const PHONE_PICTURE = drawnPicture(
  390,
  844,
  [24, 220, 416]
    .map((y) => `<rect x="20" y="${y}" width="350" height="172" fill="white" fill-opacity="0.12" stroke="white" stroke-opacity="0.2"/>`)
    .join(''),
);

/** An address whose bytes are no picture. */
export const NO_PICTURE = 'data:image/png;base64,AAAA';

/** A markdown note of 214 lines. */
export const LONG_NOTE = [
  '# The empty inbox',
  '',
  'What was tried, and what was kept.',
  '',
  ...Array.from({ length: 210 }, (_, i) =>
    i % 5 === 0 ? `- **Try ${i / 5 + 1}**: the words and the one action.` : `  - Point ${i % 5} of it.`,
  ),
].join('\n');

/** A log of 1,208 lines. */
export const LONG_LOG = Array.from({ length: 1208 }, (_, i) =>
  i === 1207 ? 'done: 1,207 tests passed' : `ok ${String(i + 1).padStart(4, '0')}  test/page-${(i % 37) + 1}.test.ts`,
).join('\n');
