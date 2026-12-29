/** The receipts of a run, in its page's order: apart from the page, since its route reads them off the address. */
export const RECEIPTS = ['ask', 'timeline', 'checks', 'specs', 'tokens', 'skills', 'where'] as const;

/** One of `RECEIPTS`. */
export type Receipt = (typeof RECEIPTS)[number];
