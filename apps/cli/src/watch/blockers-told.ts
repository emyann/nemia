/** What stops a waiting step, as the channel tells it to a session: in an Event's own notice, and in the one that says the api is back. */
import type { Event } from 'objects';

/**
 * What blocks, under an event's message: each reason whole, and the name of its fix where there is one. Empty where nothing blocks.
 * @param blockers What the Event says blocks, or undefined where it says none.
 */
export const blockersTold = (blockers: Event['blockers'] = []) =>
  blockers.map(({ message, remedy }) => `\n\n${message}${remedy === undefined ? '' : `\nFix: ${remedy}`}`).join('');
