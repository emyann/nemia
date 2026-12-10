/**
 * The candidate pictures' files, the Node side of the stories project (`vitest.config.ts`): `npm run stories -- --candidates` draws a story
 * that differs from its approved picture into `test/candidates/<picture>.png`, beside the approved one and never over it (`approved.ts`).
 * Vitest, told to update nothing, leaves a mismatch's actual picture, or a missing reference's, under its attachments folder; the
 * browser command `candidate` copies that file to the candidate, and clears a candidate of a story that now matches its approved
 * picture. Outside a drawing run a story is compared against its candidate where one is held, so a branch that holds a candidate
 * passes CI with it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { defineBrowserCommand } from '@vitest/browser-playwright';
import { APPROVED, CANDIDATES, pictureFile } from './approved.ts';

/** What the story's picture did in this run: it matched what it is compared against, or it differs from it. */
export type PictureOutcome = 'matched' | 'differs';

/**
 * Writes or clears the candidate of the picture compared under `name`.
 * @param root The board's folder.
 * @param attachments The folder Vitest leaves a failed picture's files in, from `root` (`.vitest/attachments`).
 * @param name The name the picture was compared under (`pictureName`).
 * @param outcome Whether the picture matched what it is compared against or differs from it.
 */
export const candidateOf = (root: string, attachments: string, name: string, outcome: PictureOutcome) => {
  const target = path.join(root, CANDIDATES, `${pictureFile(name)}.png`);
  if (outcome === 'matched') {
    if (!fs.existsSync(target)) return 'none' as const;
    fs.rmSync(target);
    return 'cleared' as const;
  }
  const left = [`-actual`, `-reference`]
    .map((kind) => path.join(root, attachments, 'approved', `${pictureFile(name)}${kind}.png`))
    .find((file) => fs.existsSync(file));
  if (left === undefined) return 'none' as const;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(left, target);
  return 'drawn' as const;
};

/** The browser command `candidate`: `candidateOf` in the project's folder and attachments folder. */
export const candidate = defineBrowserCommand<[string, PictureOutcome]>(({ project }, name, outcome) =>
  candidateOf(project.config.root, path.relative(project.config.root, project.config.attachmentsDir), name, outcome),
);

/**
 * The file a story's picture is compared against.
 * @param root The board's folder.
 * @param name The name the picture is compared under (`pictureName`).
 * @param ext The picture's extension, a dot first.
 * @param drawing Whether this run draws candidates, which compares against the approved picture alone.
 */
export const referencePath = (root: string, name: string, ext: string, drawing: boolean) => {
  const candidateFile = path.join(root, CANDIDATES, `${pictureFile(name)}${ext}`);
  return !drawing && fs.existsSync(candidateFile) ? candidateFile : path.join(root, APPROVED, `${pictureFile(name)}${ext}`);
};
