/** The states of a file a step left, as a run, a step and a refusal say them. */

/** The states of a file whose bytes are gone: Nemia removed them (`removed`), or they went and Nemia did not remove them (`lost`). */
export const GONE_STATES = ['removed', 'lost'] as const;

/** One of `GONE_STATES`. */
export type GoneState = (typeof GONE_STATES)[number];

/** Where a file a step left can be: its bytes are there (`kept`), or they are gone. */
export const PRODUCT_STATES = ['kept', ...GONE_STATES] as const;

/** One of `PRODUCT_STATES`. */
export type ProductState = (typeof PRODUCT_STATES)[number];
