/** The tabs of a step's page, in order; Overview opens by default and is left out of the address. */
export const STEP_TABS = ['overview', 'agent', 'skills', 'mcp', 'tools', 'file'] as const;

/** One of `STEP_TABS`. */
export type StepTab = (typeof STEP_TABS)[number];

/**
 * The tab a step's address names: `?tab=agent`, and none for Overview or a word that is no tab.
 * @param search The address's search.
 */
export const stepTabSearch = (search: Record<string, unknown>) => {
  const tab = STEP_TABS.find((one) => one === search.tab);
  return (tab === undefined || tab === 'overview' ? {} : { tab }) satisfies { tab?: StepTab } as { tab?: StepTab };
};
