/** Where Nemia's documentation pages are read (`DOCS_PAGES`): the published site, whose address is written in this one place. */

/** The docs on the site. */
const DOCS_BASE = 'https://nemia.run/docs';

/** The page that says what a workflow, an agent and a hire are. */
export const DOCS_PAGES: Readonly<Record<'workflow' | 'agent' | 'hire' | 'catalog', string>> = {
  workflow: `${DOCS_BASE}/workflows/`,
  agent: `${DOCS_BASE}/agents/`,
  hire: `${DOCS_BASE}/factories/#hires`,
  catalog: `${DOCS_BASE}/catalog/`,
};
