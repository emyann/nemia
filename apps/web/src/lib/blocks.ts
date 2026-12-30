/** The kinds of block the Blocks tab filters by, in the order they are listed. Apart from the tab, whose route reads them too. */
export const BLOCK_KINDS = ['workflow', 'agent', 'skill', 'mcp', 'place'] as const;

/** One of `BLOCK_KINDS`. */
export type BlockKind = (typeof BLOCK_KINDS)[number];
