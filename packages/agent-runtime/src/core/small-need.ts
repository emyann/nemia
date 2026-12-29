/**
 * The most a queued task may ask, in bytes, and still start beside the memory held for the waiters ahead of it: 64Mi, what a task that
 * runs one short command asks. A bigger waiter ahead is judged first on every pass, so tasks this small delay it only by the memory they
 * have at work. That grows with their pool's ceiling, 64Mi for each place: 256Mi at a ceiling of 4, 3.1Gi at one of 50 were every place
 * taken by one. The ceiling is therefore not what keeps the delay short: such tasks are few, and each ends as its short command does,
 * giving its memory back. The next sizes up are left out on purpose, since neither is so: 128Mi is asked by tasks that never end, in a
 * pool with no ceiling, and 256Mi by every check that names no amount, which are many, may run long, and may start in the memory kept for
 * a person's turn. A long or a common task that asks 64Mi or less would break that reason, and ask for this bound to be looked at again.
 */
export const SMALL_NEED_BYTES = 67_108_864;
