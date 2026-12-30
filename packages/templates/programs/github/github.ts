/**
 * The program `github`: lands each change of the factory on GitHub, and answers the five conditions the implement and land steps wait on.
 * It pushes a round's commit and opens its pull request (`pushed`), reads CI at its head (`ci`), gives the landing's turn (`turn`),
 * merges the run's own green pull request (`landed`), and reads CI at the merge (`base-ci`). Runs are answered side by side, so a slow
 * command of one holds up no other; what one hook does at a time is said by `landing/in-turn.ts` and `landing/slot.ts`.
 *
 * Everything is read afresh for each answer, from the api, GitHub and git: a pull request already merged, by this program before a restart
 * or by a person, reads as landed, and nothing lands twice.
 */
import { program } from '@nemia/sdk';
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
  settings: SETTINGS,
});

let slot: Slot | undefined;

/** The factory's one slot, made by the first hook that needs it. */
const slotFor = (call: Parameters<typeof unfinishedOf>[0]) => (slot ??= slotAmong(unfinishedOf(call)));

github.condition('pushed', { states: STATES.pushed }, (call) => pushedOf(call, givenOf(call.settings)));
github.condition('ci', { states: STATES.ci, revisit: true }, (call) => ciFor(call, givenOf(call.settings)));
github.condition('turn', { states: STATES.turn }, (call) => turnOf(call, givenOf(call.settings), slotFor(call)));
github.condition('landed', { states: STATES.landed }, (call) => landedOf(call, givenOf(call.settings), slotFor(call)));
github.condition('base-ci', { states: STATES['base-ci'] }, (call) => baseCiOf(call, givenOf(call.settings)));

export default github;
