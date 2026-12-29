/**
 * The most a queued task may ask, in bytes, and still start beside the memory held for the waiters ahead of it: 64Mi, what a step that
 * runs one short command asks. A bigger waiter ahead is judged first on every pass, so tasks this small delay it only by the memory they
 * have at work, their pool's ceiling times this: 256Mi at a ceiling of four. The next sizes up are left out on purpose, since both could
 * keep a big waiter out: 128Mi is asked by tasks that never end, in a pool with no ceiling, and 256Mi by every check that names no amount,
 * which may start in the memory kept for a person's turn.
 */
export const SMALL_NEED_BYTES = 67_108_864;
