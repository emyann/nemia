/**
 * Approves the board's candidate pictures: `node test/e2e/stories/approve.ts [<candidate path>…]`, from the workspace's root or
 * `apps/web`. Each argument is a candidate a review named, `apps/web/test/candidates/<picture>.png` (from either folder). The
 * approval is all or nothing (`approvalOf`, `.storybook/approved.ts`): when every candidate the tree holds is named and every name
 * is a candidate or already in place, each candidate is copied over its approved picture, `test/approved/<picture>.png`, and
 * removed, and the empty candidates folder with them; otherwise nothing moves, exit 1, naming each name that answers to neither and
 * each candidate left unnamed. A name is already in place where the tree holds no candidate of it and its approved picture's bytes are
 * those of the candidate git last held at its path, so an approval run again, once committed or not, moves nothing and passes. With
 * no argument it approves nothing where the tree holds a candidate. A candidate no review named never reaches an approved picture.
 */
import { execFileSync } from 'node:child_process';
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
 * The bytes the candidate of `name` last held in git at `web`: its file at the last commit that added or changed it, none where git
 * holds no such commit or `web` is in no repository.
 * @param web The board's folder.
 * @param name The picture's name under `CANDIDATES`.
 */
const committedCandidate = (web: string, name: string) => {
  const file = `${CANDIDATES}/${name}.png`;
  const git = (args: readonly string[]) => execFileSync('git', args, { cwd: web, stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const commit = git(['log', '-1', '--format=%H', '--diff-filter=AM', '--', file]).toString('utf8').trim();
    return commit ? git(['show', `${commit}:./${file}`]) : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Of `names`, those already in place at `web`: no candidate held, and the approved picture's bytes those of the candidate git last held.
 * @param web The board's folder.
 * @param names The picture names the review named that the tree holds no candidate of.
 */
const inPlaceOf = (web: string, names: readonly string[]) =>
  names.filter((name) => {
    const approved = path.join(web, APPROVED, `${name}.png`);
    if (!fs.existsSync(approved)) return false;
    const candidate = committedCandidate(web, name);
    return candidate !== undefined && candidate.equals(fs.readFileSync(approved));
  });

/**
 * Approves `named` over the approved pictures of the board at `web`, all or nothing; the exit code, 0 or 1, what it moved and the
 * names already in place.
 * @param web The board's folder.
 * @param named The candidate paths a review named.
 */
export const approveIn = (web: string, named: readonly string[]) => {
  const names = named.map(nameOf);
  const candidates = held(web);
  const approval = approvalOf(
    names,
    candidates,
    inPlaceOf(
      web,
      names.filter((name) => !candidates.includes(name)),
    ),
  );
  if (approval.kind === 'refused') {
    const fix =
      'name every candidate the review approves, and only candidates or pictures an earlier approval put in place: ls apps/web/test/candidates, then node apps/web/test/e2e/stories/approve.ts <paths>';
    const unknown = approval.unknown.length
      ? `no candidate, nor a picture already in place, answers to ${approval.unknown.join(', ')}; `
      : '';
    const unnamed = approval.unnamed.length ? `candidates left unnamed: ${approval.unnamed.join(', ')}; ` : '';
    console.error(`approve: nothing moved. ${unknown}${unnamed}${fix}`);
    return { code: 1, moved: [] as string[], settled: [] as string[] };
  }
  for (const name of approval.move) {
    const from = path.join(web, CANDIDATES, `${name}.png`);
    const to = path.join(web, APPROVED, `${name}.png`);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    fs.rmSync(from);
  }
  fs.rmSync(path.join(web, CANDIDATES), { recursive: true, force: true });
  return { code: 0, moved: [...approval.move], settled: [...approval.settled] };
};

if (import.meta.main) {
  const { code, moved, settled } = approveIn(WEB, process.argv.slice(2));
  if (code === 0)
    console.log(
      `approve: ${moved.length} candidate${moved.length === 1 ? '' : 's'} moved over the approved pictures, ${settled.length} already in place`,
    );
  process.exitCode = code;
}
