/**
 * What a run of the stories does with their approved pictures (`storiesRunOf`, proved by `contracts/stories-run.contract.ts`): what
 * `pinned.ts` asks before it starts anything. Pure: what is asked, the place, CI and the files named are read by the caller.
 */
import type { StoriesRunOf } from '../../../contracts/stories-run.contract.ts';

/**
 * Whether a run compares the stories, runs them with no comparison or redraws the approved pictures in place, or why it is refused.
 * @param ask What the run is asked to draw, and where it stands.
 */
export const storiesRunOf: StoriesRunOf = (ask) => {
  if (ask.draws === 'in-place') {
    if (ask.ci) return { kind: 'refused', because: 'ci-writes' };
    if (!ask.pinned) return { kind: 'refused', because: 'unpinned' };
    return ask.named ? { kind: 'redraw' } : { kind: 'refused', because: 'unnamed' };
  }
  if (ask.pinned) return { kind: 'compare' };
  return ask.ci ? { kind: 'refused', because: 'unpinned' } : { kind: 'uncompared' };
};
