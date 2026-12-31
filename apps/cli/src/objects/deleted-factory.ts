/**
 * `nemia delete factories/<name>` past its ask: the api answers at once and the daemon goes on, so the client reads the delete until it is
 * over (`deletedFactory`), says each run it waits on, and why it stopped, once on stderr, and ends with one line: the runs removed, the
 * files kept and where they are listed, and the transcripts left and where. It never sends the delete again, which could reach a new
 * factory of the name.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { bytesWords, type FactoryDeletion } from 'objects';
import { asked } from '../objects.ts';

/** How often the delete is read while it goes on. */
const READ_EVERY_MS = 1000;

/** `n` of `word`, in words. */
const some = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What a person is told who interrupts the wait: the delete is the daemon's, and goes on. */
const goesOn = (name: string) =>
  `the delete of ${name} goes on in the daemon: type nemia delete factories/${name} again to follow it, until nemia get factories no longer lists it\n`;

/** What the delete kept, where it is listed and who may read it there. */
const keptWords = ({ kept, keptIn, keptLine }: FactoryDeletion) =>
  keptIn === undefined
    ? ''
    : `kept ${some(kept.files, 'file')} (${bytesWords(kept.bytes)}), now listed in ${keptIn}, for whoever may read its files: ${keptLine ?? ''}`;

/** The transcripts it left, and where. */
const transcriptWords = ({ transcripts: { left, folders } }: FactoryDeletion) =>
  left === 0 ? '' : `left ${some(left, 'transcript')} in ${folders.join(', ')}`;

/**
 * The one line of a factory deleted: its runs, what was kept and what was left.
 * @param deletion The delete as the api answers it once it is over.
 */
export const deletedFactoryLine = (deletion: FactoryDeletion) =>
  [`factories/${deletion.name} deleted: ${some(deletion.runs.removed, 'run')} removed`, keptWords(deletion), transcriptWords(deletion)]
    .filter(Boolean)
    .join('; ');

/**
 * What holds a delete that is under way: each run it waits on with why, then why the last pass stopped.
 * @param deletion The delete as the api answers it.
 */
export const heldLines = (deletion: FactoryDeletion) => [
  ...deletion.waiting.map(({ run, why }) => `waiting on ${run}: ${why}\n`),
  ...(deletion.message === undefined ? [] : [`stopped, and tried again: ${deletion.message}\n`]),
];

/**
 * The delete `first` read until it is over: what holds it said once, and again where the reason changes.
 * @param first The delete as its ask answered it.
 */
export async function deletedFactory(first: FactoryDeletion) {
  const { name } = first;
  const said = new Set<string>();
  const interrupted = () => {
    process.stderr.write(goesOn(name));
    process.exit(130);
  };
  process.once('SIGINT', interrupted);
  try {
    let now = first;
    while (now.state === 'removing') {
      for (const line of heldLines(now)) {
        if (!said.has(line)) process.stderr.write(line);
        said.add(line);
      }
      await sleep(READ_EVERY_MS);
      now = await asked('delete', (c) => c.factories.deletion({ params: { name } }));
    }
    return now;
  } finally {
    process.off('SIGINT', interrupted);
  }
}
