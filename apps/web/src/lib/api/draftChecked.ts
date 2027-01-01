import type { DraftChecked } from '../viewCheck';
import type { JsonObject } from '../viewPreview.ts';
import { WriteRefusal } from './read.ts';

/**
 * The dry run of a draft's save as a form reads it: it would be written, the api refuses it (a 422, with its causes), or it was not
 * judged: the draft is of something changed since it was read (409), or no answer the board reads came.
 * @param asked The dry run, on its way.
 * @param outputsOf The schema each step, or the agent, signs off with, as the dry run's answer holds it, by its name.
 */
export const draftChecked = async <A>(asked: Promise<A>, outputsOf: (answer: A) => Readonly<Record<string, JsonObject>>) => {
  try {
    return { kind: 'clean', outputs: outputsOf(await asked) } satisfies DraftChecked as DraftChecked;
  } catch (error) {
    if (error instanceof WriteRefusal && error.status === 422)
      return { kind: 'refused', message: error.message, causes: error.causes } satisfies DraftChecked as DraftChecked;
    return { kind: 'unread' } satisfies DraftChecked as DraftChecked;
  }
};
