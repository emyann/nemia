/**
 * Which answer the board shows of each file of a gate already answered (`lib/gateAnswered.ts`). A try may be answered more than once: a
 * yes to every file, then, the branch having moved, a yes or a no to those that changed. The files of all its answers are listed
 * together, oldest answer first, and a file answered twice is shown by its last answer. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const lastOfEachSpec = spec<(paths: readonly string[]) => readonly number[]>({
  ensures: {
    onlyALastAnswer: {
      description: 'What is shown is an answer given, and no later one is of the same file',
      condition: ({ input: [paths], output }) =>
        output.every((at) => paths.some((path, i) => i === at && !paths.some((later, j) => j > i && later === path))),
    },
    everyFileIsShown: {
      description: 'Every file answered is shown by its last answer',
      condition: ({ input: [paths], output }) =>
        paths.every((path, i) => paths.some((later, j) => j > i && later === path) || output.some((at) => at === i)),
    },
  },
});

/** `lastOfEach`'s type: the places of the answers shown, among the paths of all of them, oldest first. */
export type LastOfEach = Implementation<typeof lastOfEachSpec>;
