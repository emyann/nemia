/**
 * Where a press of a fix starts (apps/web, src/lib/pressFrom.ts, `pressFrom`): the place of the first of its commands to send. A
 * press sends them in order and stops at the first refused; pressed again, a command the api already took is not sent twice, unless what
 * the person chose has changed it, and then it and every one after it are sent again, since each may rest on the one before.
 *
 * A command is told by the request it makes, whole, as one text: two that make the same request are the same.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const pressFromSpec = spec<(asks: readonly string[], taken: readonly string[]) => number>({
  ensures: {
    aPlaceAmongThem: {
      description: 'A press starts at one of the commands, or past the last where none is left to send',
      condition: ({ input: [asks], output }) => Number.isInteger(output) && output >= 0 && output <= asks.length,
    },
    onlyWhatWasTakenIsSkipped: {
      description: 'Every command before the start was taken by the api, in its place, just as it would be sent now',
      condition: ({ input: [asks, taken], output }) => asks.every((ask, at) => at >= output || taken.at(at) === ask),
    },
    whatWasTakenIsNotSentTwice: {
      description: 'The command a press starts at was not taken as it would be sent now',
      condition: ({ input: [asks, taken], output }) => asks.every((ask, at) => at !== output || at >= taken.length || taken.at(at) !== ask),
    },
  },
});

/** `pressFrom`'s type, which src/lib/pressFrom.ts takes. */
export type PressFrom = Implementation<typeof pressFromSpec>;
