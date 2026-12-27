/**
 * What a try of a step says it asked of a person, as counts (`tryAskedOf`): the `asked` of each try the step read serves. A zero is a
 * claim, made only of a closeout whose questions and asks were read; whatever was not read is null, never none. Pure.
 */
import type { TryAskedOf } from '../../contracts/try-asked.contract.ts';

/**
 * How many questions and things to do a try asked, or null where its closeout, its questions or its asks were not read.
 * @param of What was read of the try: whether its closeout reads, whether its question or ask fields are refused, and the counts decoded.
 */
export const tryAskedOf: TryAskedOf = ({ read, refused, questions, toDo }) => (read && !refused ? { questions, toDo } : null);
