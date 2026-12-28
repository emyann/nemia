/**
 * `runs.baseFile`: one file of a run's repository as it was at the run's base (`BASE_FILE`), its path refused as the step's file route
 * refuses one, and its bytes served as that route serves them (`servedAs`): asked again each time,
 * since the base moves as a later one is merged into the run.
 */
import { BASE_FILE, refusedPath } from 'agent-orchestrator';
import { BadRequest, ReadFailed } from 'objects';
import { answered } from '../objects/refused.ts';
import { type PictureAsked, servedAs } from '../objects/served-as.ts';

/**
 * The file at `file` of the repository of the run `name` at its base. `BadRequest` for a path `refusedPath` refuses, before the place is
 * asked; `ReadFailed` where the place was not heard; the entry's own refusals otherwise.
 * @param name The run's id.
 * @param file The file's path from the repository's root.
 * @param asked What to answer of it: a small picture, or none for the file.
 */
export const baseFileOf = (name: string, file: string, asked: PictureAsked) =>
  answered(async (s) => {
    const refused = refusedPath(file, 'base');
    if (refused) throw new BadRequest({ message: refused, details: { causes: [{ reason: 'FieldValueInvalid', field: 'params.file' }] } });
    const read = await s.inRequest(BASE_FILE.handler({ name, file }));
    if ('unheard' in read)
      throw new ReadFailed({
        message: `Could not read '${file}' at the base of run '${name}': ${read.unheard}. Nothing is known of the file: ask again.`,
        details: { kind: 'Run', name },
      });
    return servedAs(s, file, read.file, asked, 'private, no-cache');
  });
