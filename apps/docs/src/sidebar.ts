/**
 * The site's pages, grouped as a reader meets them: what starts them, what they learn, what they do, and last how Nemia works inside.
 * The one list of them: Starlight draws the sidebar from it (`astro.config.mjs`), and `built.ts` asks the build for each page it names.
 */

/** The sidebar: its groups, each with its pages by label and path from the site's root, then the glossary, which serves them all. */
export const SIDEBAR = [
  {
    label: 'Start here',
    items: [
      { label: 'What Nemia is', link: '/' },
      { label: 'Getting started', link: '/getting-started/' },
      { label: 'Install', link: '/install/' },
    ],
  },
  {
    label: 'Concepts',
    items: [
      { label: 'Factories', link: '/factories/' },
      { label: 'Workflows', link: '/workflows/' },
      { label: 'Agents', link: '/agents/' },
      { label: 'How a run lives', link: '/how-a-run-lives/' },
      { label: 'Proposals', link: '/proposals/' },
      { label: 'Nemia, the agent', link: '/nemia/' },
    ],
  },
  {
    label: 'Guides',
    items: [
      { label: 'Use sdlc, the built-in template', link: '/sdlc/' },
      { label: 'Host Nemia on a server', link: '/self-hosting/' },
      { label: 'Follow the feed from an agent', link: '/channel/' },
    ],
  },
  {
    label: 'How it works inside',
    items: [
      { label: 'The map', link: '/map/' },
      { label: 'The runtime', link: '/runtime/' },
      { label: 'A2A', link: '/a2a/' },
      { label: 'The model', link: '/model/' },
      { label: 'The database', link: '/database/' },
    ],
  },
  { label: 'Glossary', link: '/glossary/' },
];
