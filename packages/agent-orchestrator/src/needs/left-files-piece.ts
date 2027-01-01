/** The doctor's pieces for the files of a store nothing reads: what earlier releases moved aside, and Markdown put in the inbox. */
import type { ReadinessPiece } from 'objects';

/** What both pieces are: of the machine, met whatever they say, since no run waits on them. */
const LEFT = { area: 'machine', cost: 'server', state: 'met', fixes: [] } as const;

/**
 * The pieces, each only where there is something to say.
 * @param imported What is said of the files earlier releases moved aside (`importedSaid`): undefined where there are none.
 * @param inbox How many Markdown files are in the inbox's folder, which file no card.
 */
export const leftFilesPieces = (imported: string | undefined, inbox: number) =>
  [
    ...(imported === undefined ? [] : [{ ...LEFT, name: 'imported-files', message: imported }]),
    ...(inbox === 0
      ? []
      : [
          {
            ...LEFT,
            name: 'inbox-files',
            message: `${inbox} Markdown ${inbox === 1 ? 'file is' : 'files are'} in the store's inbox/ folder, which Nemia does not read: to file one as a card, give it to nemia inbox add`,
          },
        ]),
  ] satisfies ReadinessPiece[];
