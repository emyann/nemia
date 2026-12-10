/**
 * The names a person reads for the parts of a run, in the form the CLI names objects by (`nemia get runs/<id>`) and the part's path
 * under its run: `runs/<id>`, `runs/<id>/asks/<name>`, `runs/<id>/cancelled`, `cards/<card>/claim`. What the Run door answers for where
 * an ask is and for the rows `forget` removed. Pure.
 */
import type { AskKey, AskOf } from '../record/record.ts';

/** Each kind of ask by the word its name begins with, as its file was named. */
export const ASK_WORDS: Record<AskOf, string> = { try: 'retry', round: 'round', gate: 'approve', loop: 'accept', base: 'merge' };

/**
 * The name of an ask, given which it is: its kind's word, its step and its number.
 * @param key Which ask: its kind, its step and its number.
 */
export const askName = (key: AskKey) => `${ASK_WORDS[key.of]}-${key.step}-${key.n}`;

/**
 * The name of a run's row.
 * @param id The run's id.
 */
export const runNamed = (id: string) => `runs/${id}`;

/**
 * The name of a part kept beside a run's row: a marker, or a word said to its steps (`said/<n>`).
 * @param id The run's id.
 * @param part The part's path under the run.
 */
export const runPartNamed = (id: string, part: string) => `${runNamed(id)}/${part}`;

/**
 * The name of a run's waiting ask.
 * @param id The run's id.
 * @param name The ask's name.
 */
export const askNamed = (id: string, name: string) => runPartNamed(id, `asks/${name}`);

/**
 * The name of a run's spent ask.
 * @param id The run's id.
 * @param name The ask's name among the run's spent asks.
 */
export const spentAskNamed = (id: string, name: string) => runPartNamed(id, `asks/done/${name}`);

/**
 * The name of the claim a run's workflow node holds on the run it started: one child per node, or per part of the list a `forEach:` node
 * started a run for.
 * @param parent The id of the run the node is in.
 * @param node The workflow node's name.
 * @param part The name of the part the run was started for; absent for a node that starts one run.
 */
export const childClaimNamed = (parent: string, node: string, part?: string) =>
  runPartNamed(parent, `started/${node}${part === undefined ? '' : `/${part}`}`);

/**
 * The name of the claim a run holds on the card it was started from.
 * @param card The card's name.
 */
export const cardClaimNamed = (card: string) => `cards/${card}/claim`;
