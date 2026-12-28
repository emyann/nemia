/**
 * The picture a link to the site is shared with, as each page's head declares it: a chat or a social network draws a link's card from
 * these tags. The docs' pages take them by Starlight's `head`, the home page in its own, and a redirect once it is built
 * (`astro.config.mjs`).
 */

/** The tags that name the picture, its size and what it shows: `public/share.png`, by its whole address, which a card needs. */
export const PICTURE = [
  { property: 'og:image', content: 'https://nemia.run/share.png' },
  { property: 'og:image:width', content: '1200' },
  { property: 'og:image:height', content: '630' },
  { property: 'og:image:alt', content: 'The Nemia home page, with a sample run that waits for a decision' },
];
