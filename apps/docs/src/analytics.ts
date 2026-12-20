/**
 * How the site counts its visits: Cloudflare Web Analytics, a script on each page that keeps no cookie. GitHub Pages counts none, and
 * Cloudflare serves only the site's names, so nothing else sees a visit.
 */

/** The site as Cloudflare names it: public, since every page carries it. */
const COUNTED_SITE = 'e9729f3462324154869a2fb5307b72d8';

/** The attributes of the script each page carries. */
export const COUNTER = {
  defer: true,
  src: 'https://static.cloudflareinsights.com/beacon.min.js',
  'data-cf-beacon': JSON.stringify({ token: COUNTED_SITE }),
};
