/**
 * The pictures handed to a run, read off its `inputs/` for its first step's filing: each file whose name says it is a picture, its format
 * and sides read off its own header (`headerOf`) and its size off the disk (`handedPictures`); then which the step is shown
 * (`picturesFiled`, by `picturesShown`). A header that does not read reads as no format or no sides, never a throw, so a bad file is held
 * back and the filing goes on.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { HandedRunFolders } from '../filed.ts';
import type { HandedPicture, PictureHeld, PictureType } from '../../../contracts/pictures-shown.contract.ts';
import { declarationOf, isRemoteHarness } from '../../harness/harness.ts';
import { headerOf } from '../../picture-header/picture-header.ts';
import { PICTURES } from '../../start/index.ts';
import { PICTURE_BOUNDS, picturesShown } from './pictures.ts';

/** The bytes of a header read: enough for every format's sides, a JPEG's SOF past its EXIF included. */
const HEAD_BYTES = 256 * 1024;

/**
 * Each picture of the run's inputs folder `dir` among `names` (by its name's extension, `PICTURES`), as its header and the disk say it.
 * A file gone since reads as none of its format.
 * @param dir The run's inputs folder.
 * @param names The files handed, by name in that folder, in their order.
 */
export function handedPictures(dir: string, names: readonly string[]) {
  return names
    .filter((n) => PICTURES.has(path.extname(n).toLowerCase()))
    .map((name) => {
      const at = path.join(dir, name);
      let head = Buffer.alloc(0);
      let bytes = 0;
      try {
        bytes = fs.statSync(at).size;
        const fd = fs.openSync(at, 'r');
        try {
          const buf = Buffer.alloc(Math.min(HEAD_BYTES, bytes));
          head = buf.subarray(0, fs.readSync(fd, buf, 0, buf.length, 0));
        } finally {
          fs.closeSync(fd);
        }
      } catch {
        head = Buffer.alloc(0);
      }
      return { name, bytes, ...headerOf(head) } satisfies HandedPicture;
    });
}

/** What a step's filing does with the run's pictures: those it is shown, as its harness takes them, and each held back with why. */
export type PicturesFiled = {
  readonly pictures: readonly { readonly path: string; readonly mediaType: PictureType }[];
  readonly shown: readonly string[];
  readonly held: readonly PictureHeld[];
};

/**
 * The pictures a step is shown in its first message, and each held back with why, for a step that waits on no other step and is filed a
 * session of its own; undefined for any other step, or a run handed no picture.
 * @param step The step filed: whether it waits on another (`after`), and its harness.
 * @param resumes Whether its session resumes another, which saw them.
 * @param dir The run's inputs folder.
 * @param names The files handed to the run, by name.
 * @param runs The runs it is handed and their folders: the pictures among their inputs come after the run's own, each named `<run>/<file>`.
 */
export function picturesFiled(
  step: { readonly after: readonly string[]; readonly harness?: string | undefined },
  resumes: boolean,
  dir: string,
  names: readonly string[] | undefined,
  runs: readonly HandedRunFolders[] = [],
) {
  if (step.after.length > 0 || resumes) return undefined;
  const own = handedPictures(dir, names ?? []).map((p) => ({ ...p, at: path.join(dir, p.name) }));
  const given = runs.flatMap((r) =>
    r.inputs === undefined
      ? []
      : handedPictures(r.inputs, r.inputFiles ?? []).map((p) => ({
          ...p,
          name: `${r.run}/${p.name}`,
          at: path.join(r.inputs ?? '', p.name),
        })),
  );
  const handed = [...own, ...given];
  if (!handed.length) return undefined;
  const shows = !isRemoteHarness(step.harness) && (declarationOf(step.harness)?.can.includes('pictures') ?? false);
  const { shown, held } = picturesShown(handed, shows, PICTURE_BOUNDS);
  const filed: PicturesFiled = {
    pictures: shown.flatMap((name) => {
      const found = handed.find((p) => p.name === name);
      return found?.type ? [{ path: found.at, mediaType: found.type }] : [];
    }),
    shown,
    held,
  };
  return filed;
}

/** What each reason a picture is held back for says, in a brief. */
const HELD_WORDS: Readonly<Record<PictureHeld['reason'], string>> = {
  harness: "this session's harness shows no picture",
  format: 'its format is none a model takes (PNG, JPEG, GIF or WebP)',
  size: `it is larger than ${PICTURE_BOUNDS.bytes / 1024 / 1024} MiB`,
  sides: `a side is past ${PICTURE_BOUNDS.side} pixels, or did not read`,
  count: `${PICTURE_BOUNDS.count} pictures were shown before it`,
};

/**
 * The line a brief says of the pictures held back from its first message, each with why, and where to open it; undefined where none was.
 * @param held The pictures held back, with why.
 */
export const heldLine = (held: readonly PictureHeld[]) =>
  held.length
    ? `You are shown the pictures given with what was asked for in this first message, but these, which are in the inputs of this run or of a run it is handed, named by run where it is another's: ${held.map((h) => `\`${h.name}\` (${HELD_WORDS[h.reason]})`).join('; ')}. Open one with Read where you need it.`
    : undefined;
