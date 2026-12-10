/**
 * Approves the board's candidate pictures: `node test/e2e/stories/approve.ts [<candidate path>…]`, from the workspace's root or
 * `apps/web`. Each argument is a candidate a review named, `apps/web/test/candidates/<picture>.png` (from either folder). The
 * approval is all or nothing (`approvalOf`, `.storybook/approved.ts`): when every candidate the tree holds is named and every name
 * is a candidate, each is copied over its approved picture, `test/approved/<picture>.png`, and removed, and the empty candidates
 * folder with them; otherwise nothing moves, exit 1, naming each name no candidate answers to and each candidate left unnamed. With
 * no argument it approves nothing where the tree holds a candidate. A candidate no review named never reaches an approved picture.
 */
import fs from 'node:fs';
import path from 'node:path';
import { APPROVED, CANDIDATES, approvalOf } from '../../../.storybook/approved.ts';

/** The board's folder. */
const WEB = path.resolve(import.meta.dirname, '..', '..', '..');

/** The candidate pictures `web` holds, each by its name under `CANDIDATES` with no extension, in path order. */
const held = (web: string) => {
  const folder = path.join(web, CANDIDATES);
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.png'))
    .map((file) => file.slice(0, -'.png'.length).split(path.sep).join('/'))
    .sort();
};

/**
 * The picture name a candidate path answers to: what follows `test/candidates/` with no extension, or the path itself where it is
 * no candidate's.
 * @param file A path the review named.
 */
const nameOf = (file: string) => {
  const at = file.indexOf(`${CANDIDATES}/`);
  return at < 0 || !file.endsWith('.png') ? file : file.slice(at + CANDIDATES.length + 1, -'.png'.length);
};

/**
 * Approves `named` over the approved pictures of the board at `web`, all or nothing; the exit code, 0 or 1, and what it moved.
 * @param web The board's folder.
 * @param named The candidate paths a review named.
 */
export const approveIn = (web: string, named: readonly string[]) => {
  const approval = approvalOf(named.map(nameOf), held(web));
  if (approval.kind === 'refused') {
    const fix =
      'name every candidate the review approves, and only candidates: ls apps/web/test/candidates, then node apps/web/test/e2e/stories/approve.ts <paths>';
    const unknown = approval.unknown.length ? `no candidate answers to ${approval.unknown.join(', ')}; ` : '';
    const unnamed = approval.unnamed.length ? `candidates left unnamed: ${approval.unnamed.join(', ')}; ` : '';
    console.error(`approve: nothing moved. ${unknown}${unnamed}${fix}`);
    return { code: 1, moved: [] as string[] };
  }
  for (const name of approval.move) {
    const from = path.join(web, CANDIDATES, `${name}.png`);
    const to = path.join(web, APPROVED, `${name}.png`);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    fs.rmSync(from);
  }
  fs.rmSync(path.join(web, CANDIDATES), { recursive: true, force: true });
  return { code: 0, moved: [...approval.move] };
};

if (import.meta.main) {
  const { code, moved } = approveIn(WEB, process.argv.slice(2));
  if (code === 0) console.log(`approve: ${moved.length} candidate${moved.length === 1 ? '' : 's'} moved over the approved pictures`);
  process.exitCode = code;
}
