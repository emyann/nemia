/**
 * Whose is the landing's one slot (`slotOf`). The runs of a factory that land one at a time each ask for it, side by side: the program
 * asks this of each before it writes `turn` True. The answer is the run to wait behind, or null where the slot is the asker's.
 *
 * Level-triggered: who holds the slot is read from the conditions the api serves, and from what this process gave and the api does not
 * serve yet, so a program started again answers as the one before it would. The laws speak of one ask; that no two asks at once are both
 * given it is the caller's to keep, by deciding and recording in one turn of the event loop, and a search of the orders of steps holds it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const slotOfSpec = spec<(asker: string, holders: readonly string[], line: readonly string[]) => string | null>({
  ensures: {
    neverGivenWhileAnotherRunHoldsIt: {
      description: 'While another run holds the slot it is given to nobody else, and the run waited behind is one that holds it',
      condition: ({ input: [asker, holders], output }) =>
        !holders.some((one) => one !== asker) || (output !== null && output !== asker && holders.includes(output)),
    },
    keptByTheRunThatHoldsIt: {
      description: 'A run that alone holds the slot is given it again, whoever asks: a program started again takes it from nobody',
      condition: ({ input: [asker, holders], output }) =>
        !(holders.includes(asker) && holders.every((one) => one === asker)) || output === null,
    },
    theFirstInLineGoesFirst: {
      description: 'With the slot free, a run waits behind the first in line where that is another run',
      condition: ({ input: [asker, holders, line], output }) =>
        holders.length !== 0 || line.length === 0 || line.at(0) === asker || output === line.at(0),
    },
    givenWhereNobodyIsAhead: {
      description:
        'With the slot free, the first in line is given it, and so is a run with no line before it: it is never idle while a run asks',
      condition: ({ input: [asker, holders, line], output }) =>
        holders.length !== 0 || (line.length !== 0 && line.at(0) !== asker) || output === null,
    },
  },
});
/** The runs are named: the one that asks, those that hold the slot, and those that ask for it, the one started first ahead of the rest. */
export type SlotOf = Implementation<typeof slotOfSpec>;
