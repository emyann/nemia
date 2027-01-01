/**
 * Asks made one after the other: each starts once the one before it has ended, however it ended, and one aborted while it waited for its
 * turn is never made.
 */
export const oneAtATime = () => {
  let last: Promise<unknown> = Promise.resolve();
  return <A>(ask: () => Promise<A>, signal: AbortSignal) => {
    const mine = last.then(() => {
      signal.throwIfAborted();
      return ask();
    });
    last = mine.catch(() => undefined);
    return mine;
  };
};
