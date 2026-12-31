/**
 * The program `github`: lands each change of the factory on GitHub, and answers the five conditions the implement and land steps wait on.
 * It pushes a round's commit and opens its pull request (`pushed`), reads CI at its head (`ci`), gives the landing's turn (`turn`),
 * merges the run's own green pull request (`landed`), and reads CI at the merge (`base-ci`). Runs are answered side by side, so a slow
 * command of one holds up no other; what one hook does at a time is said by `landing/in-turn.ts` and `landing/slot.ts`.
 *
 * Everything is read afresh for each answer, from the api, GitHub and git: a pull request already merged, by this program before a restart
 * or by a person, reads as landed, and nothing lands twice.
 *
 * One process serves every factory of the same version (`shared`): what it keeps between two answers is one factory's alone, its slot,
 * its locks (`landing/in-turn.ts`) and its seats (`landing/command.ts`).
 */
import { type ConditionCall, type Nemia, program } from '@nemia/sdk';
import { unfinishedOf } from '../landing/unfinished.ts';
import { type Slot, slotAmong } from '../landing/slot.ts';
import { baseCiOf } from './base-ci.ts';
import { ciFor } from './ci.ts';
import { SETTINGS, givenOf } from './given.ts';
import { landedOf } from './landed.ts';
import { pushedOf } from './pushed.ts';
import { STATES } from './states.ts';
import { turnOf } from './turn.ts';

const github = program({
  name: 'github',
  description: 'Pushes each change, opens its pull request, watches its CI and merges it.',
  shared: true,
  settings: SETTINGS,
});

/** The one slot of each factory served, by the calls of Nemia made with its access: a factory that left and came back starts again. */
const slots = new WeakMap<Nemia, Slot>();

/**
 * The slot of a hook's factory, made by the first hook of it that needs one.
 * @param call Which factory, and the calls of Nemia its runs are read by.
 */
export const slotFor = (call: Parameters<typeof unfinishedOf>[0]) => {
  const slot = slots.get(call.nemia) ?? slotAmong(unfinishedOf(call));
  slots.set(call.nemia, slot);
  return slot;
};

type Asked = ConditionCall<typeof SETTINGS>;

/** The hook that answers each condition, by the condition's name. */
export const hooks = {
  pushed: (call: Asked) => pushedOf(call, givenOf(call.settings)),
  ci: (call: Asked) => ciFor(call, givenOf(call.settings)),
  turn: (call: Asked) => turnOf(call, givenOf(call.settings), slotFor(call)),
  landed: (call: Asked) => landedOf(call, givenOf(call.settings), slotFor(call)),
  'base-ci': (call: Asked) => baseCiOf(call, givenOf(call.settings)),
};

github.condition('pushed', { states: STATES.pushed }, hooks.pushed);
github.condition('ci', { states: STATES.ci, revisit: true }, hooks.ci);
github.condition('turn', { states: STATES.turn }, hooks.turn);
github.condition('landed', { states: STATES.landed }, hooks.landed);
github.condition('base-ci', { states: STATES['base-ci'] }, hooks['base-ci']);

export default github;
