/**
 * A read a story holds, so its part is drawn while it waits. Story files share one page, and a request still to send when its story
 * ends is answered, or refused as a stray, by the next story's handlers: so the play waits until the story's own handler has the
 * request (`reached`), and what is held is let go once the story has been drawn and judged (`beforeEach`).
 */
import { expect, waitFor } from 'storybook/test';

/** A hold of a story's own, which its handler waits on, its play watches and its `beforeEach` ends. */
export const holding = () => {
  let waiting: (() => void)[] = [];
  const letGo = () => {
    for (const go of waiting) go();
    waiting = [];
  };
  return {
    /** Waits in a handler until the request is let go. */
    wait: () => new Promise<void>((resolve) => waiting.push(resolve)),
    /** Lets go of every request held so far. */
    letGo,
    /** Waits in a play until a request is held. */
    reached: () => waitFor(() => expect(waiting.length).toBeGreaterThan(0)),
    /** The story's `beforeEach`: Storybook runs what it returns once the story is over. */
    beforeEach: () => letGo,
  };
};
