/**
 * The links of the file system a git of the host may not write through. Git follows a link where it writes: the index, a log, the message
 * of a commit, a folder of refs or of objects. A session writes those files behind the wall and can leave a link in place of one, and git
 * outside the wall would then write whatever file it names. So `host.ts` looks here before it starts a git that writes, and starts none
 * where a link stops it (`gitLinkStops`, `contracts/git-links.contract.ts`).
 *
 * The look lists only the folders a link could stop that git in: the branches and logs of the runs it writes for, never another run's, and
 * what was read of the remotes only before a fetch or a push. It is a generator that yields the folders it wants listed, so one body
 * answers with the thread held (`lookedNow`) or free (`looked`): before a fetch it grows with the branches of the remotes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { GitEntry } from '../../contracts/git-access.contract.ts';
import type { GitLinkStopsOf } from '../../contracts/git-links.contract.ts';
import { filesUnder, folderOf, leadsOf, linkIn, loggedAt, putBack, quoted } from './strays.ts';

/** The commands that write nothing in git's folders as the host types them, its optional locks off. */
const READING: readonly string[] = [
  'status',
  'diff',
  'diff-tree',
  'config',
  'remote',
  'ls-remote',
  'symbolic-ref',
  'worktree list',
  'rev-parse',
  'rev-list',
  'for-each-ref',
  'merge-base',
  'cherry',
  'log',
  'grep',
  'cat-file',
  'hash-object',
  'ls-tree',
  'ls-files',
  'check-ignore',
  'archive',
];

/** The commands that move what was last read of the remotes. */
const REMOTE: readonly string[] = ['fetch', 'push'];

/** The entries the wall mounts by name, where a link is the person's: in either folder, in a worktree's own, and in the shared one. */
const HELD_ANYWHERE: readonly string[] = ['config', 'config.worktree'];
const HELD_OWN: readonly string[] = ['commondir', 'gitdir'];
const HELD_SHARED: readonly string[] = ['hooks', 'info', 'modules', 'remotes', 'branches', 'worktrees', 'objects', 'objects/info'];

/** Whether `name` is the entry `folder` or in it. */
const within = (folder: string, name: string) => name === folder || name.startsWith(folder + '/');

/** Whether `name` is `folder` of refs or the folder of its logs, or in one of the two. */
const ofRefs = (folder: string, name: string) => within(folder, name) || within('logs/' + folder, name);

/**
 * Whether a link at an entry of git's folders stops a git of the host.
 * @param writing The git about to be started: its command, and the folder of the branches of the run it writes for, null for none.
 * @param link The entry the link stands at.
 */
export const gitLinkStops: GitLinkStopsOf = (writing, link) => {
  if (READING.includes(writing.command) || HELD_ANYWHERE.includes(link.name)) return false;
  if (link.folder !== 'shared') return !HELD_OWN.includes(link.name);
  if (HELD_SHARED.includes(link.name)) return false;
  if (ofRefs('refs/remotes', link.name)) return REMOTE.includes(writing.command);
  if (link.name.startsWith('refs/heads/wf/') || link.name.startsWith('logs/refs/heads/wf/'))
    return writing.ours !== null && ofRefs(writing.ours, link.name);
  return true;
};

/** The folders git keeps a repository in as a worktree has them: the shared one, and the worktree's own, the same in a checkout. */
export type GitFolders = { readonly shared: string; readonly own: string };

/** One entry of a folder a look had listed. */
type Listed = { readonly name: string; readonly kind: 'link' | 'folder' | 'other' };

/** A look that answers `A`: it yields folders to list, and is handed what each holds, null for one that could not be listed. */
type Look<A> = Generator<readonly string[], A, readonly (readonly Listed[] | null)[]>;

/** The options git takes before its command that are two words. */
const OF_TWO_WORDS: readonly (string | undefined)[] = ['-c', '-C'];

/**
 * The command of git's arguments `args`, past the options before it, `worktree` with the word after it.
 * @param args The arguments, as git is typed.
 */
export function commandOf(args: readonly string[]) {
  let at = 0;
  while (args[at]?.startsWith('-')) at += OF_TWO_WORDS.includes(args[at]) ? 2 : 1;
  const [command = '', next = ''] = args.slice(at);
  return command === 'worktree' ? `${command} ${next}` : command;
}

/** A branch of a run's named in an argument, by its short name or its whole one, or as what a refspec writes. */
const RUN_BRANCH = /(?:^|[:+])(?:refs\/heads\/)?wf\/([^/]+)\//;

/** The folders of the branches of the runs `said` names: the arguments of a git, and the refs its worktree's `HEAD` leads through. */
const runsOf = (said: readonly string[]) => [
  ...new Set(
    said.flatMap((words) => {
      const run = RUN_BRANCH.exec(words)?.[1];
      return run === undefined ? [] : [`refs/heads/wf/${run}`];
    }),
  ),
];

/** The folders looked in to their end. */
const ENTERED: readonly string[] = ['refs', 'logs', 'rr-cache'];

/** The folders whose own entries alone are looked at: git replaces what is in a folder of objects. */
const LISTED: readonly string[] = ['objects', 'objects/pack'];

/**
 * What a person types to remove the link `file` stands at: a branch, or a folder of them, is put back at the last commit its own log says,
 * since one only removed leaves its commits under no name, and a worktree with no `HEAD` is none.
 */
function removal({ shared }: GitFolders, { folder, name }: GitEntry, file: string) {
  const removed = `rm ${quoted(file)}`;
  if (name === 'HEAD') return `${removed} && echo 'ref: refs/heads/<its branch>' > ${quoted(file)}`;
  if (folder !== 'shared' || !name.startsWith('refs/heads/')) return removed;
  const logs = path.join(shared, 'logs');
  const back = [...filesUnder(path.join(logs, name))].flatMap((log) => {
    const ref = path.relative(logs, log);
    const commit = loggedAt(shared, path.join(shared, ref));
    return commit === undefined ? [] : [putBack(shared, ref, commit)];
  });
  return [removed, ...back].join(' && ');
}

/** The words of the refusal over the link `file`. */
const linkWords = (kept: GitFolders, entry: GitEntry, file: string) =>
  `${file} is a link to ${JSON.stringify(fs.readlinkSync(file))}, and git would write there in its place: a session may have left it. Read what it leads to, then remove it (${removal(kept, entry, file)}), then ask again`;

/** The words of the refusal over the folder `dir`, which could hold such a link and could not be listed. */
const unlistedWords = (dir: string) =>
  `${dir} could not be listed, so git might write through a link in it: a session may have closed it. Open it (chmod u+rwx ${quoted(dir)}), then ask again`;

/** The entry `leaf` of the folder `under`. */
const entryIn = ({ folder, name }: GitEntry, leaf: string) =>
  ({ folder, name: name === '' ? leaf : `${name}/${leaf}` }) satisfies GitEntry as GitEntry;

/**
 * The folders of `kept` a look starts in, one set in a checkout: the two tops, and each folder under them that git opens, by the name git
 * opens it by. A disk that takes `LOGS` for `logs` lists the first and gives git the second.
 */
const topsOf = ({ shared, own }: GitFolders) =>
  [
    ...['', ...ENTERED, ...LISTED].map((name) => ({ folder: 'shared', name }) as const),
    ...(own === shared ? [] : ['', ...ENTERED].map((name) => ({ folder: 'own', name }) as const)),
  ] satisfies GitEntry[] as readonly GitEntry[];

/** The link a commit would write through at a ref of `leads` or at its log, by the names git opens; undefined where there is none. */
function linkOnTheWay(kept: GitFolders, leads: readonly string[]) {
  for (const ref of leads) {
    const folder = folderOf(ref);
    for (const name of [ref, `logs/${ref}`]) {
      const link = linkIn(kept[folder], path.join(kept[folder], name));
      if (link) return { folder, name: path.relative(kept[folder], link) } satisfies GitEntry as GitEntry;
    }
  }
  return undefined;
}

/**
 * Why git may not be started for a link in the folders it would write, in words that name the link and what removes it; undefined where
 * it may.
 * @param kept The folders git keeps the repository in, as the worktree it is typed in has them.
 * @param args Its arguments.
 */
export function* linkLook(kept: GitFolders, args: readonly string[]) {
  const command = commandOf(args);
  if (READING.includes(command)) return undefined;
  const leads = leadsOf(kept);
  const runs = [null, ...runsOf([...leads, ...args])];
  const stops = (entry: GitEntry) => runs.some((ours) => gitLinkStops({ command, ours }, entry));
  const enters = (entry: GitEntry) => entry.name.includes('/') && ENTERED.includes(entry.name.split('/')[0] ?? '') && stops(entry);
  const at = (entry: GitEntry) => path.join(kept[entry.folder], entry.name);
  const onTheWay = linkOnTheWay(kept, leads);
  if (onTheWay) return linkWords(kept, onTheWay, at(onTheWay));
  let folders = topsOf(kept);
  while (folders.length > 0) {
    const all: readonly (readonly Listed[] | null)[] = yield folders.map(at);
    const found = folders.flatMap((under, i) => (all[i] ?? []).map(({ name, kind }) => ({ kind, entry: entryIn(under, name) })));
    const link = found.find(({ kind, entry }) => kind === 'link' && stops(entry));
    if (link) return linkWords(kept, link.entry, at(link.entry));
    const closed = folders.find((_, i) => !all[i]);
    if (closed) return unlistedWords(at(closed));
    folders = found.filter(({ kind, entry }) => kind === 'folder' && enters(entry)).map(({ entry }) => entry);
  }
  return undefined;
}

/** The entries read of a folder, each with what it is, no link followed. */
const listedOf = (entries: readonly fs.Dirent[]) =>
  entries.map(
    (e) => ({ name: e.name, kind: e.isSymbolicLink() ? 'link' : e.isDirectory() ? 'folder' : 'other' }) satisfies Listed as Listed,
  );

/** What a folder that could not be read holds: nothing where it is gone, as a branch's folder goes with it, else what nobody knows. */
const unread = (err: unknown) => {
  const { code } = err as NodeJS.ErrnoException;
  return code === 'ENOENT' || code === 'ENOTDIR' ? [] : null;
};

/** What `dir` holds, read now. */
const listNow = (dir: string) => {
  try {
    return listedOf(fs.readdirSync(dir, { withFileTypes: true }));
  } catch (err) {
    return unread(err);
  }
};

/**
 * What `look` answers, the folders it asks for listed with the thread held.
 * @param look The look.
 */
export function lookedNow<A>(look: Look<A>) {
  let at = look.next();
  while (!at.done) at = look.next(at.value.map(listNow));
  return at.value;
}

/**
 * What `look` answers, the thread free while each folder is listed.
 * @param look The look.
 */
export const looked = <A>(look: Look<A>) =>
  Effect.gen(function* () {
    let at = look.next();
    while (!at.done) {
      const dirs = at.value;
      at = look.next(
        yield* Effect.promise(() =>
          Promise.all(dirs.map((dir) => fs.promises.readdir(dir, { withFileTypes: true }).then(listedOf, unread))),
        ),
      );
    }
    return at.value;
  });
