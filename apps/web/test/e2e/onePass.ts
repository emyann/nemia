/**
 * The run controller's pass taken one at a time, as the controller is the one writer of the runs' status records: two passes that
 * overlap may write a status read before a hand edit after a pass that read it after, so a list could name a run whose record is gone.
 */

/**
 * `pass` taken one at a time: each call answers a pass that starts after the call and after the pass in flight, if there is one. The
 * calls made while a pass waits to start share it, since it starts after each of them: a burst of reads takes one pass more, not one each.
 * A pass that fails fails the calls that share it, and the next pass starts all the same.
 * @param pass Takes one pass of the run controller over the store.
 */
export const oneAtATime = (pass: () => Promise<void>) => {
  let last: Promise<void> = Promise.resolve();
  let waiting: Promise<void> | undefined;
  return () => {
    if (waiting !== undefined) return waiting;
    const next = last
      .catch(() => undefined)
      .then(() => {
        waiting = undefined;
        return pass();
      });
    waiting = next;
    last = next;
    return next;
  };
};
