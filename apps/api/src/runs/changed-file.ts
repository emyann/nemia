/**
 * `runs.changedFile`: one picture a branch of a run's result changed, as it is at one of the two commits its change lies between
 * (`CHANGED_FILE`), its path refused as the step's file route refuses one, and its bytes, or a small picture of them, served as that route
 * serves them (`servedAs`), but for a day: the address names a commit, so what it reads never changes.
 */
import { CHANGED_FILE, refusedPath } from 'agent-orchestrator';
import { BadRequest, ReadFailed } from 'objects';
import { answered } from '../objects/refused.ts';
import { type PictureAsked, servedAs } from '../objects/served-as.ts';

/**
 * The picture at `file` that a branch of the run `name` changed, at the commit `at`. `BadRequest` for a path `refusedPath` refuses,
 * before the place is asked; `ReadFailed` where the place was not heard; the entry's own refusals otherwise.
 * @param name The run's id.
 * @param file The picture's path from the repository's root.
 * @param at The commit it is read at, one of the two its branch lies between.
 * @param asked What to answer of it: a small picture, or none for the file.
 */
export const changedFileOf = (name: string, file: string, at: string, asked: PictureAsked) =>
  answered(async (s) => {
    const refused = refusedPath(file, 'changed');
    if (refused) throw new BadRequest({ message: refused, details: { causes: [{ reason: 'FieldValueInvalid', field: 'params.file' }] } });
    const read = await s.inRequest(CHANGED_FILE.handler({ name, file, at }, { changed: s.memo.changed }));
    if ('unheard' in read)
      throw new ReadFailed({
        message: `Could not read '${file}' at ${at} for run '${name}': ${read.unheard}. Nothing is known of the picture: ask again.`,
        details: { kind: 'Run', name },
      });
    return servedAs(s, file, read.file, asked, 'private, max-age=86400, immutable');
  });
