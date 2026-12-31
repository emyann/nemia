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

/** What a repository aside is set to, whatever the files it includes say: bare, serving every object, and tidying nothing up. */
const ASIDE_CONFIG = `[core]
\tbare = true
[uploadpack]
\tallowFilter = true
\tallowAnySHA1InWant = true
[gc]
\tauto = 0
[maintenance]
\tauto = false
`;

/**
 * The empty folder `at` made a repository aside of the one whose top is `top` and shared folder `shared`; or the git that failed. Each
 * file of configuration git reads there and not here is included in the order git reads them, but one an earlier of them includes by
 * itself: read twice, a key with several values would have each twice.
 */
async function madeAside(top: string, shared: string, at: string) {
  const format = (await run('git', ['rev-parse', '--show-object-format'], top)).out.trim();
  const init = ['init', '--quiet', '--bare', '--template=', ...(format ? [`--object-format=${format}`] : []), at];
  const made = await run('git', init, at, at);
  if (made.status !== 0) return made;
  fs.mkdirSync(path.join(at, 'objects', 'info'), { recursive: true });
  fs.writeFileSync(path.join(at, 'objects', 'info', 'alternates'), `${path.join(shared, 'objects')}\n`);
  const shallow = path.join(shared, 'shallow');
  if (fs.existsSync(shallow)) fs.copyFileSync(shallow, path.join(at, 'shallow'));
  const config = path.join(at, 'config');
  const there = await run('git', ORIGINS, top);
  if (there.status !== 0) return there;
  let here = await run('git', ORIGINS, top, at);
  for (const file of filesOf(there.out, top)) {
    if (here.status !== 0) return here;
    if (filesOf(here.out, top).includes(file)) continue;
    fs.appendFileSync(config, `[include]\n\tpath = ${quoted(file)}\n`);
    here = await run('git', ORIGINS, top, at);
  }
  fs.appendFileSync(config, ASIDE_CONFIG);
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

/** Whether a pattern of a refspec, with one `*` at most, names `ref`: what the `*` stands for, empty where it has none; else undefined. */
const starOf = (pattern: string, ref: string) => {
  const [before = '', after] = pattern.split('*');
  if (after === undefined) return ref === pattern ? '' : undefined;
  const isLong = ref.length >= before.length + after.length;
  return isLong && ref.startsWith(before) && ref.endsWith(after) ? ref.slice(before.length, ref.length - after.length) : undefined;
};

/** What `origin` is fetched by: its refspecs, and which of its tags are followed (`remote.origin.tagOpt`), empty where it says none. */
type Fetches = { readonly refspecs: readonly string[]; readonly tags: string };

/**
 * Whether each ref a refspec asks of the remote, which `has` its refs, stands `here` where it stands there. One this cannot tell of is
 * taken not to: one written nowhere here, one that names no whole ref, and one the remote no longer has, whose fetch says so.
 */
const isRead = (refspecs: readonly string[], has: readonly (readonly [string, string])[], here: ReadonlyMap<string, string>) => {
  const left = refspecs.filter((spec) => spec.startsWith('^')).map((spec) => spec.slice(1));
  const asked = refspecs.filter((spec) => !spec.startsWith('^')).map((spec) => spec.replace(/^\+/, '').split(':'));
  return (
    asked.length > 0 &&
    asked.every(([from = '', to = '']) => {
      const named = has.filter(([ref]) => starOf(from, ref) !== undefined && left.every((pattern) => starOf(pattern, ref) === undefined));
      const isKnown = from.startsWith('refs/') && to.startsWith('refs/') && (from.includes('*') || named.length > 0);
      return isKnown && named.every(([ref, at]) => here.get(to.replace('*', () => starOf(from, ref) ?? '')) === at);
    })
  );
};

/**
 * Whether a fetch of `origin` would bring nothing, the remote `says` its refs so. A tag missing here counts where git would bring it: not
 * where no tag is followed, and else, but where all are asked, only one of a commit that is here. That is asked with no download, which a
 * partial clone would make of a commit it lacks.
 */
async function isCurrent(cwd: string, says: string, { refspecs, tags }: Fetches) {
  const listed = await run('git', ['for-each-ref', '--format=%(refname)%09%(objectname)'], cwd);
  if (listed.status !== 0) return false;
  const here = new Map(listed.out.split('\n').map((line) => line.split('\t') as [string, string]));
  const has = says
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').reverse() as [string, string]);
  const refs = has.filter(([ref]) => !ref.endsWith('^{}'));
  if (!isRead(refspecs, refs, here)) return false;
  const missing = has.filter(([ref]) => ref.startsWith('refs/tags/') && !here.has(ref.replace(/\^\{\}$/, '')));
  if (missing.length === 0 || tags === '--no-tags') return true;
  if (tags === '--tags') return false;
  const commits = missing.map(([, at]) => at);
  const found = await run('git', ['rev-list', '--no-walk', '--ignore-missing', '--missing=allow-any', ...commits], cwd);
  return found.status === 0 && found.out.trim() === '';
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
  const [refspecs, [address = 'origin'], tagOpt] = [await config('fetch'), await config('url'), await config('tagOpt')];
  const says = await run('git', ['ls-remote', '--quiet', 'origin'], cwd);
  if (says.status !== 0 || (await isCurrent(cwd, says.out, { refspecs, tags: tagOpt.at(-1) ?? '' }))) return { ...says, out: '' };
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
