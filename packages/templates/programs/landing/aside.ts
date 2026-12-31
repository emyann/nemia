/**
 * A git that speaks to the remote, in a repository aside. Behind the wall (`wall.ts`) nothing of the home is written and, on Linux, ssh
 * refuses a configuration that includes a file of root's. So the git that signs in runs bare, in a repository made for it in the program's
 * own state, which no session reaches: it borrows the objects of the real one and includes the configuration git reads there. The git place
 * of Nemia makes its own the same way (`packages/agent-orchestrator/place/git/aside.ts`): a change to one is a change to both.
 */
import fs from 'node:fs';
import path from 'node:path';
import { type Ran, refuseLinked, run, topOf } from './command.ts';
import { stateFolder } from './here.ts';

/** How a repository aside is named in its folder, before what makes it its own. */
const NAMED = 'aside-';

/** How old a repository aside is before it is one a stopped git left, in milliseconds: past the longest a git may take here. */
const LEFT_MS = 24 * 60 * 60 * 1_000;

/** What git lists its configuration by, each key after the file that sets it. */
const ORIGINS = ['config', '--list', '--show-origin', '--name-only', '-z'];

/** The files `listed` names, as `ORIGINS` printed it in `cwd`, each once and in the order git read them. */
const filesOf = (listed: string, cwd: string) => [
  ...new Set(
    listed
      .split('\0')
      .filter((entry) => entry.startsWith('file:'))
      .map((entry) => path.resolve(cwd, entry.slice('file:'.length))),
  ),
];

/** `file` as the value of a key in a file of git's configuration. */
const quoted = (file: string) => `"${file.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/** The repositories aside that a git stopped before its end left in `folder`, taken away. */
function swept(folder: string) {
  for (const name of fs.readdirSync(folder)) {
    const at = path.join(folder, name);
    const made = name.startsWith(NAMED) ? fs.statSync(at, { throwIfNoEntry: false })?.mtimeMs : undefined;
    if (made !== undefined && Date.now() - made > LEFT_MS) fs.rmSync(at, { recursive: true, force: true });
  }
}

/** The empty folder `at` made a repository aside of the one whose top is `top` and shared folder `shared`; or the git that failed. */
async function madeAside(top: string, shared: string, at: string) {
  const format = (await run('git', ['rev-parse', '--show-object-format'], top)).out.trim();
  const init = ['init', '--quiet', '--bare', '--template=', ...(format ? [`--object-format=${format}`] : []), at];
  const made = await run('git', init, at, at);
  if (made.status !== 0) return made;
  fs.mkdirSync(path.join(at, 'objects', 'info'), { recursive: true });
  fs.writeFileSync(path.join(at, 'objects', 'info', 'alternates'), `${path.join(shared, 'objects')}\n`);
  const shallow = path.join(shared, 'shallow');
  if (fs.existsSync(shallow)) fs.copyFileSync(shallow, path.join(at, 'shallow'));
  const there = await run('git', ORIGINS, top);
  const here = await run('git', ORIGINS, top, at);
  const failed = [there, here].find((ran) => ran.status !== 0);
  if (failed) return failed;
  const read = filesOf(here.out, top);
  fs.appendFileSync(
    path.join(at, 'config'),
    [
      '[include]',
      ...filesOf(there.out, top).flatMap((file) => (read.includes(file) ? [] : [`\tpath = ${quoted(file)}`])),
      '[core]\n\tbare = true',
      '[uploadpack]\n\tallowFilter = true\n\tallowAnySHA1InWant = true',
      '[gc]\n\tauto = 0\n[maintenance]\n\tauto = false\n',
    ].join('\n'),
  );
  return undefined;
}

/**
 * What `work` answers, given a repository aside of the one of `cwd`, which is taken away after; or the git that failed to make it. What
 * a git said there never names the folder.
 * @param cwd A folder of the repository, or of a worktree of it.
 * @param shared The folder git keeps the repository in.
 * @param work What is done with it: its folder, and the top git is typed at, which a relative address is read from.
 */
export async function inAside(cwd: string, shared: string, work: (at: string, top: string) => Promise<Ran>) {
  const folder = stateFolder();
  swept(folder);
  const at = fs.realpathSync(fs.mkdtempSync(path.join(folder, NAMED)));
  const top = topOf(cwd);
  try {
    const ran = (await madeAside(top, shared, at)) ?? (await work(at, top));
    return { ...ran, err: ran.err.replaceAll(at, 'the remote') };
  } finally {
    fs.rmSync(at, { recursive: true, force: true });
  }
}

/** What a refspec reads of the remote, written onto itself; one that leaves refs out as it is. */
const ontoItself = (refspec: string) => {
  if (refspec.startsWith('^')) return refspec;
  const [source = ''] = refspec.replace(/^\+/, '').split(':');
  return `+${source}:${source}`;
};

/** The one refspec a clone is given, whose refs `isCurrent` can compare by name. */
const EVERY_BRANCH = '+refs/heads/*:refs/remotes/origin/*';

/** Whether each branch the remote `says` it has stands here where it stands there, and no tag of it is missing. */
async function isCurrent(cwd: string, says: string) {
  const listed = await run('git', ['for-each-ref', '--format=%(objectname)%09%(refname)', 'refs/remotes/origin', 'refs/tags'], cwd);
  if (listed.status !== 0) return false;
  const here = new Map(listed.out.split('\n').map((line) => line.split('\t').reverse() as [string, string]));
  return says.split('\n').every((line) => {
    const [at, ref = ''] = line.split('\t');
    if (ref.startsWith('refs/heads/')) return here.get(ref.replace('refs/heads/', 'refs/remotes/origin/')) === at;
    return !ref.startsWith('refs/tags/') || ref.endsWith('^{}') || here.has(ref);
  });
}

/**
 * `origin` fetched in two halves, as `git fetch origin` does it: what it has is read into a repository aside, bare, then written into the
 * repository from there, behind the wall. Nothing is made where all it has is here already. A link in the way is refused naming it,
 * there before or put there while git ran.
 * @param cwd A folder of the repository, or of a worktree of it.
 * @param shared The folder git keeps the repository in.
 */
export async function fetchedAside(cwd: string, shared: string) {
  await refuseLinked(cwd, ['fetch']);
  const config = async (key: string) =>
    (await run('git', ['config', '--get-all', `remote.origin.${key}`], cwd)).out.split('\n').filter(Boolean);
  const [refspecs, [address = 'origin']] = [await config('fetch'), await config('url')];
  if (refspecs.length === 1 && refspecs[0] === EVERY_BRANCH) {
    const says = await run('git', ['ls-remote', '--quiet', 'origin'], cwd);
    if (says.status !== 0 || (await isCurrent(cwd, says.out))) return { ...says, out: '' };
  }
  return await inAside(cwd, shared, async (at, top) => {
    const quiet = ['--no-write-fetch-head', 'origin'];
    const read = await run('git', ['fetch', '--refmap=', ...quiet, ...refspecs.map(ontoItself)], top, at);
    if (read.status !== 0) return read;
    const stands = [`url.${at}.insteadOf=${address}`, 'protocol.file.allow=always', 'remote.origin.uploadpack=git-upload-pack'];
    const wrote = await run('git', [...stands.flatMap((pair) => ['-c', pair]), 'fetch', ...quiet], cwd);
    if (wrote.status !== 0) await refuseLinked(cwd, ['fetch']);
    return wrote;
  });
}
