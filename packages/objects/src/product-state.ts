/** The states of a file a step left, as a run, a step and a refusal say them. */

/** The states of a file whose bytes are gone: Nemia removed them (`removed`), or they went and Nemia did not remove them (`lost`). */
export const GONE_STATES = ['removed', 'lost'] as const;

/** One of `GONE_STATES`. */
export type GoneState = (typeof GONE_STATES)[number];

/** Where a file a step left is: its bytes are there (`kept`), or they are gone. */
export type ProductState = 'kept' | GoneState;
