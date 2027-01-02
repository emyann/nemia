import type { RunTranscripts } from 'objects';
import { snackbar } from 'ui/ds';
import { copyAndSay } from 'ui/parts';

/** A write whose thing leaves the page once it succeeds: a run removed, pruned or held, a card filed, a proposal declined. */
type Written = 'removed' | 'pruned' | 'held' | 'filed' | 'started' | 'declined';

/** What each write says once it succeeded, naming the thing it wrote. */
const WRITTEN: Record<Written, (name: string) => string> = {
  removed: (run) => `Run ${run} removed`,
  pruned: (run) => `Run ${run} pruned`,
  held: (run) => `Run ${run} held`,
  filed: (card) => `Card ${card} filed`,
  started: (card) => `Card ${card} will start`,
  declined: (proposal) => `Proposal ${proposal} declined`,
};

/**
 * Say in the kit's snackbar, which the frame hosts (`routes/__root.tsx`) so it outlives the page that wrote, that a write succeeded and
 * what it wrote left the page. No Undo is offered: a refusal stays inline beside its form, never here.
 * @param written Which write succeeded.
 * @param name The run's id, the card's or the proposal's name.
 * @param open Opens the thing's page, offered as Open; none where it has no page to go to.
 * @param note A sentence said after it, where the write came with a warning: a card filed without a label its factory requires.
 */
export function sayWritten(written: Written, name: string, open?: () => void, note?: string) {
  const said = note === undefined ? WRITTEN[written](name) : `${WRITTEN[written](name)}. ${note}`;
  snackbar(said, open ? { action: { label: 'Open', onPress: open } } : {});
}

/**
 * Copy `text` from a press that leaves nothing on the page to say so, a menu's item, and say in the snackbar what came of it: that it
 * copied, or that it could not, so a person selects it there instead. The rest after it says nothing.
 * @param text The text to copy, short enough to be said whole: a card's name, a command.
 */
export const copyAndTell = (text: string) =>
  copyAndSay(text, (said) => {
    if (said === 'copied') snackbar(`Copied ${text}`);
    if (said === 'failed') snackbar(`Could not copy ${text}: select it and copy it`);
  });

/**
 * Say that a run was removed, and how many transcripts stay where they are, as one in the person's own harness folder does: said until it
 * is put away, with a press that copies their paths.
 * @param id The run's id.
 * @param transcripts What became of its transcripts, as the api answers it.
 */
export function sayRemoved(id: string, transcripts: RunTranscripts) {
  const { left, waiting = 0 } = transcripts;
  if (left.length === 0 && waiting === 0) return sayWritten('removed', id);
  if (left.length === 0) return snackbar('Run removed. A session still ending may leave its transcript.', { close: true });
  const own = left.every((one) => one.reason === 'UsersOwn') ? ' in your own folder' : '';
  snackbar(`${left.length === 1 ? 'A transcript stays' : `${left.length} transcripts stay`}${own}.`, {
    action: {
      label: left.length === 1 ? 'Copy path' : 'Copy paths',
      onPress: () => {
        const paths = left.map((one) => one.path).join('\n');
        copyAndSay(paths, (said) => {
          if (said !== 'copy') snackbar(said === 'copied' ? 'Copied' : `Not copied: ${paths}`);
        });
      },
    },
    close: true,
  });
}
