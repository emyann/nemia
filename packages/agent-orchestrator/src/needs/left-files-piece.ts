/** The doctor's pieces for the files of a store nothing reads: what earlier releases moved aside, and Markdown put in the inbox. */
import type { ReadinessPiece } from 'objects';

/** What each piece is: of the machine, met whatever they say, since no run waits on them. */
const LEFT = { area: 'machine', cost: 'server', state: 'met', fixes: [] } as const;

/**
 * The pieces, each only where there is something to say.
 * @param imported What is said of the files earlier releases moved aside (`importedSaid`): undefined where there are none.
 * @param journals What is said of the runtime's old journals the upgrade could not move there (`importedJournalsSaid`): undefined where there
 * are none.
 * @param inbox How many Markdown files are in the inbox's folder, which file no card.
 */
export const leftFilesPieces = (imported: string | undefined, journals: string | undefined, inbox: number) =>
  [
    ...(imported === undefined ? [] : [{ ...LEFT, name: 'imported-files', message: imported }]),
    ...(journals === undefined ? [] : [{ ...LEFT, name: 'imported-journals', message: journals }]),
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
