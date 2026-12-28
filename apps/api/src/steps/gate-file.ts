/**
 * `steps.gateFile`: one file a step's gate asks a yes for, as it is at one of the two commits the gate compared (`GATE_FILE`), its path
 * refused as the step's file route refuses one, and its bytes, or a small picture of them, served as that route serves them (`servedAs`),
 * but for a day: the address names a commit, so what it reads never changes.
 */
import { GATE_FILE, refusedPath } from 'agent-orchestrator';
import { BadRequest, ReadFailed } from 'objects';
import { answered } from '../objects/refused.ts';
import { type PictureAsked, servedAs } from '../objects/served-as.ts';

/**
 * The file at `file` that the gate of `step` lists, at the commit `at`. `BadRequest` for a path `refusedPath` refuses, before the place is
 * asked; `ReadFailed` where the place was not heard; the entry's own refusals otherwise.
 * @param name The run's id.
 * @param step The gated step.
 * @param file The file's path from the repository's root.
 * @param at The commit it is read at, one of the two the gate names.
 * @param asked What to answer of it: a small picture, or none for the file.
 */
export const gateFileOf = (name: string, step: string, file: string, at: string, asked: PictureAsked) =>
  answered(async (s) => {
    const refused = refusedPath(file, 'gate');
    if (refused) throw new BadRequest({ message: refused, details: { causes: [{ reason: 'FieldValueInvalid', field: 'params.file' }] } });
    const read = await s.inRequest(GATE_FILE.handler({ name, step, file, at }));
    if ('unheard' in read)
      throw new ReadFailed({
        message: `Could not read '${file}' at ${at} for the gate of step '${step}' of run '${name}': ${read.unheard}. Nothing is known of the file: ask again.`,
        details: { kind: 'Run', name },
      });
    return servedAs(s, file, read.file, asked, 'private, max-age=86400, immutable');
  });
