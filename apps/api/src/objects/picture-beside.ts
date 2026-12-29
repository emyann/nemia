/** The other picture of a pair, found by the address the api gave it (`?beside=`), so a preview is made at one size with it. */
import { BASE_FILE, GATE_FILE, isRefusal, refusedPath, STEP_FILE, typeOf } from 'agent-orchestrator';
import { BadRequest, STEP_FILE_FROM } from 'objects';
import type { Served } from '../layer.ts';

/** A file by its media type, and its bytes. */
export type TypedFile = { readonly mediaType: string; readonly file: Uint8Array };

/** The addresses a run's file is read at: at its base, under a step's own folders, or at a commit its step's gate compared. */
const SERVED = /^\/api\/runs\/([^/?]+)\/(?:base|steps\/([^/?]+)(\/gate)?)\/files\/([^/?]+)(?:\?(.*))?$/;

/** One part of an address decoded, or null where it is not encoded as one. */
const decoded = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
};

/** Where the address `beside` reads, or null where it is no address of a run's file. */
const placeOf = (beside: string) => {
  const [, run, step, gate, file, query] = SERVED.exec(beside) ?? [];
  if (run === undefined || file === undefined) return null;
  const [runId, name, stepName] = [decoded(run), decoded(file), step === undefined ? undefined : decoded(step)];
  if (runId === null || name === null || stepName === null) return null;
  const kind = stepName === undefined ? 'base' : gate === undefined ? 'step' : 'gate';
  return refusedPath(name, kind) ? null : { runId, name, step: stepName, gate: kind === 'gate', query: new URLSearchParams(query) };
};

/** The bytes at `place`, undefined where nothing was read. */
const readAt = async (s: Pick<Served, 'inRequest'>, { runId, name, step, gate, query }: NonNullable<ReturnType<typeof placeOf>>) => {
  if (step === undefined) {
    const read = await s.inRequest(BASE_FILE.handler({ name: runId, file: name }));
    return 'unheard' in read ? undefined : read.file;
  }
  if (gate) {
    const read = await s.inRequest(GATE_FILE.handler({ name: runId, step, file: name, at: query.get('at') ?? '' }));
    return 'unheard' in read ? undefined : read.file;
  }
  const from = STEP_FILE_FROM.find((one) => one === query.get('from'));
  return (await s.inRequest(STEP_FILE.handler({ runId, step, name, ...(from === undefined ? {} : { from }) }))).file;
};

/**
 * The file at the address `beside`, or null where it is not there or was not heard: its own read says why, and the picture asked is made
 * alone. `BadRequest` for what is no address of a run's file.
 * @param s The request's services.
 * @param beside The address, as the api gave it.
 */
export const pictureBeside = async (s: Pick<Served, 'inRequest'>, beside: string) => {
  const place = placeOf(beside);
  if (place === null)
    throw new BadRequest({
      message: `\`beside\` is ${JSON.stringify(beside)}, which is no address of a run's file: send the other picture's \`url\` as the api gave it, or leave it out.`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.beside' }] },
    });
  try {
    const file = await readAt(s, place);
    return file ? ({ mediaType: typeOf(place.name).type, file } satisfies TypedFile) : null;
  } catch (err) {
    if (isRefusal(err)) return null;
    throw err;
  }
};
