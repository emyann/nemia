/**
 * A command as the api serves it, for the fixtures that write a fix (`remedies.ts`, `join.ts`): a file of its own, since every card of the
 * Design System artifact holds whole each fixture its stories reach.
 */
import { ACT_WORDS, actServed, type Act } from 'objects';

/** The namespace every fix here acts in. */
export const NAMESPACE = 'acme';

/**
 * `act` as the api serves it.
 * @param act The command and its arguments.
 */
export const served = (act: Act) => {
  const one = actServed(ACT_WORDS, act, NAMESPACE);
  if (one === null) throw new Error(`no command serves ${act.command}`);
  return one;
};
