/**
 * The site's pages, grouped as a reader meets them: what starts them, what they meet each day, what they learn, what they make their own,
 * what they do, what they look up, and last how Nemia works inside.
 * The one list of them: Starlight draws the sidebar from it (`astro.config.mjs`), and `built.ts` asks the build for each page it names.
 */

/** The sidebar: its groups, each with its pages by label and path from the site's root, then the glossary, which serves them all. */
export const SIDEBAR = [
  {
    label: 'Start here',
    items: [
      { label: 'What Nemia is', link: '/docs/' },
      { label: 'Getting started', link: '/docs/getting-started/' },
      { label: 'Install', link: '/docs/install/' },
    ],
  },
  {
    label: 'Day to day',
    items: [
      { label: 'Nodes', link: '/docs/nodes/' },
      { label: 'Gates', link: '/docs/gates/' },
      { label: 'Checks', link: '/docs/checks/' },
      { label: 'Conditions', link: '/docs/conditions/' },
      { label: 'Closeouts', link: '/docs/closeouts/' },
      { label: 'Cards', link: '/docs/cards/' },
      { label: 'The inbox', link: '/docs/inbox/' },
      { label: 'Landing', link: '/docs/landing/' },
      { label: 'Budgets', link: '/docs/budgets/' },
      { label: 'Stats', link: '/docs/stats/' },
      { label: 'Roles', link: '/docs/roles/' },
    ],
  },
  {
    label: 'Concepts',
    items: [
      { label: 'Factories', link: '/docs/factories/' },
      { label: 'Templates and add-ons', link: '/docs/packages/' },
      { label: "Nemia's catalog", link: '/docs/catalog/' },
      { label: 'Workflows', link: '/docs/workflows/' },
      { label: 'How a run lives', link: '/docs/how-a-run-lives/' },
      { label: 'Proposals', link: '/docs/proposals/' },
      { label: 'Nemia, the agent', link: '/docs/nemia/' },
    ],
  },
  {
    label: 'Customization',
    items: [
      { label: 'Customize a factory', link: '/docs/customize/' },
      { label: 'Agents', link: '/docs/agents/' },
      { label: 'Closeout views', link: '/docs/closeout-views/' },
      { label: 'View catalog', link: '/docs/view-catalog/' },
      { label: 'Skills', link: '/docs/skills/' },
      { label: 'Attach an add-on', link: '/docs/attach-an-add-on/' },
    ],
  },
  {
    label: 'Guides',
    items: [
      { label: 'Use sdlc, the built-in template', link: '/docs/sdlc/' },
      { label: 'Write a program', link: '/docs/write-a-program/' },
      { label: 'Host Nemia on a server', link: '/docs/self-hosting/' },
      { label: 'Follow the feed from an agent', link: '/docs/channel/' },
      { label: 'Operate through MCP', link: '/docs/operate-through-mcp/' },
      { label: 'Move a factory', link: '/docs/move-a-factory/' },
    ],
  },
  {
    label: 'Reference',
    items: [
      { label: 'Commands', link: '/docs/cli/' },
      { label: 'Workflow files', link: '/docs/workflow-files/' },
      { label: 'Secrets', link: '/docs/secrets/' },
      { label: 'Agent files', link: '/docs/agent-files/' },
      { label: 'Skill sources', link: '/docs/skill-sources/' },
      { label: 'Factory file', link: '/docs/factory-file/' },
      { label: 'Triggers', link: '/docs/triggers/' },
      { label: 'Run and step events', link: '/docs/events/' },
      { label: 'sdlc settings', link: '/docs/sdlc-settings/' },
      { label: 'sdlc upgrades', link: '/docs/sdlc-upgrades/' },
      { label: 'This machine', link: '/docs/machine/' },
      { label: 'Server', link: '/docs/server/' },
    ],
  },
  {
    label: 'How it works inside',
    items: [
      { label: 'The map', link: '/docs/map/' },
      { label: 'The runtime', link: '/docs/runtime/' },
      { label: 'A2A', link: '/docs/a2a/' },
      { label: 'The model', link: '/docs/model/' },
      { label: 'The database', link: '/docs/database/' },
    ],
  },
  { label: 'Glossary', link: '/docs/glossary/' },
];
