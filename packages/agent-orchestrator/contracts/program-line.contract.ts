/**
 * Whether a line a program printed is shown in the log of one factory (agent-orchestrator, src/program/log.ts, `lineShownIn`). A shared
 * program prints what it does for every factory on one stream, each line opened by the factory it is about, `[factory/<name>] `, as
 * `kubectl logs --prefix` opens one by its Pod; the log of a factory leaves out the lines about another, which the reader's role may not
 * reach. A line that opens with no factory is the program's own word, shown in each. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How a line about a factory opens, before its name. */
const OPENS = '[factory/';

const lineShownInSpec = spec<(line: string, factory: string) => boolean>({
  requires: ({ input: [, factory] }) => factory !== '' && !factory.includes(']'),
  ensures: {
    itsOwnIsShown: {
      description: 'A line about the factory is shown in its log',
      condition: ({ input: [line, factory], output }) => !line.startsWith(OPENS + factory + '] ') || output,
    },
    anothersIsNot: {
      description: 'A line about a factory is shown in the log of no other',
      condition: ({ input: [line, factory], output }) => !line.startsWith(OPENS) || line.startsWith(OPENS + factory + '] ') || !output,
    },
    theProgramsOwnIsShownInEach: {
      description: 'A line that opens with no factory is shown in the log of each',
      condition: ({ input: [line], output }) => line.startsWith(OPENS) || output,
    },
  },
});

/** `lineShownIn`'s type, which `src/program/log.ts` takes. */
export type LineShownIn = Implementation<typeof lineShownInSpec>;
