/**
 * A task's mounts: the folders beyond its `cwd` a session may reach, as a Pod's container is given its volume mounts, and the
 * check of their shape every harness shares. A local process sees the disk as it is, so a mount is found where the machine has it, unless
 * its `from` says the machine has it elsewhere, which a wall alone can give. A mount's path is a folder, or a single file.
 */
import path from 'node:path';

/**
 * One folder or file a session may reach beyond its `cwd`: an absolute path, as `path.resolve` gives it, and whether the session may
 * only read it. `readOnly` is required: a mount left unmarked would be writable without anyone having said so.
 */
export type Mount = {
  path: string;
  readOnly: boolean;
  /**
   * Whether the task's own rules alone decide what the session may write there: the harness adds neither the allow it gives a
   * writable mount nor the deny it gives a read-only one. Absent: the harness's rule for its mode. Refused beside `readOnly: true`.
   */
  ruled?: true;
  /**
   * Whether the mount is the backend's alone: the system that runs the session gives it at its mode, and the harness is told nothing of
   * it, so it adds no folder, no allow and no deny (`harnessMounts`). For what the programs a session starts need and its own tools do
   * not. Refused beside `ruled`, which speaks of the harness's rules.
   */
  backendOnly?: true;
  /**
   * Where this machine has what the session finds at `path`, as a Pod's `hostPath` stands beside a `mountPath`. Absent: at `path`. Given
   * by bubblewrap alone: on macOS the start is refused, and with no wall the session finds what the machine has at `path`. Refused without
   * `backendOnly`, since a harness's own tools and rules name what the machine has.
   */
  from?: string;
};

/** The keys a mount has: a key beside them is a misspelling or a field no harness reads. */
const MOUNT_KEYS: readonly string[] = ['path', 'readOnly', 'ruled', 'backendOnly', 'from'];

/** Why the mount at `at` cannot be the backend's alone as it says, or `undefined`. */
const backendOnlyRefusalOf = (at: string, ruled: unknown, backendOnly: unknown) => {
  if (backendOnly !== undefined && backendOnly !== true) {
    return `\`mounts\` holds ${at} with \`backendOnly: ${JSON.stringify(backendOnly)}\`. Give \`backendOnly: true\` to give the folder to the backend and tell the harness nothing of it, or leave it out.`;
  }
  if (backendOnly === true && ruled === true) {
    return `\`mounts\` holds ${at} both \`backendOnly\` and \`ruled\`: the harness is told nothing of a mount that is the backend's alone, so no rule of the task's is about it. Keep one of the two.`;
  }
  return undefined;
};

/** Whether `p` is an absolute path as `path.resolve` gives it, with no NUL. */
const isResolved = (p: unknown) =>
  typeof p === 'string' && !p.includes(String.fromCharCode(0)) && path.isAbsolute(p) && path.resolve(p) === p;

/** Why the mount at `at` cannot be found `from` where it says, or `undefined`. */
const fromRefusalOf = (at: string, from: unknown, backendOnly: unknown) => {
  if (from === undefined) return undefined;
  if (!isResolved(from)) {
    return `\`mounts\` holds ${at} with \`from: ${JSON.stringify(from)}\`, which is not an absolute path. Name where this machine has it as \`path.resolve\` gives it, like "/srv/repo", or leave it out where that is the mount's own path.`;
  }
  if (backendOnly !== true) {
    return `\`mounts\` holds ${at} with \`from\` and without \`backendOnly: true\`: a harness's own tools read what the machine has at the path, and not what the session finds there. Give \`backendOnly: true\`, or leave \`from\` out.`;
  }
  return undefined;
};

/** Why one entry of `config.mounts` is not a mount, or `undefined`. */
const mountRefusalOf = (mount: unknown) => {
  if (typeof mount !== 'object' || mount === null || Array.isArray(mount)) {
    return `\`mounts\` holds ${JSON.stringify(mount)}, which is not a mount. Give an object, like { "path": "/srv/repo", "readOnly": true }.`;
  }
  const stray = Object.keys(mount).find((key) => !MOUNT_KEYS.includes(key));
  if (stray)
    return `\`mounts\` holds a mount with \`${stray}\`, which a mount does not have. A mount has \`path\`, \`readOnly\`, \`ruled\`, \`backendOnly\` and \`from\` alone.`;
  const { path: at, readOnly, ruled, backendOnly, from } = mount as Partial<Mount>;
  if (typeof at !== 'string' || !isResolved(at)) {
    return `\`mounts\` holds the path ${JSON.stringify(at)}, which is not an absolute path. Name the folder or file by its absolute path, as \`path.resolve\` gives it, like "/srv/repo".`;
  }
  if (typeof readOnly !== 'boolean') {
    return `\`mounts\` holds ${at} with \`readOnly: ${JSON.stringify(readOnly)}\`. Say whether the session may only read it: true, or false to let it write there.`;
  }
  if (ruled !== undefined && ruled !== true) {
    return `\`mounts\` holds ${at} with \`ruled: ${JSON.stringify(ruled)}\`. Give \`ruled: true\` to let the task's own rules alone decide its writes there, or leave it out.`;
  }
  if (ruled === true && readOnly) {
    return `\`mounts\` holds ${at} read-only and ruled by the task's own rules: a read-only mount is held by the harness's deny. Give \`readOnly: false\` with \`ruled: true\`, or leave \`ruled\` out.`;
  }
  return backendOnlyRefusalOf(at, ruled, backendOnly) ?? fromRefusalOf(at, from, backendOnly);
};

/**
 * Why a task's `config.mounts` cannot be handed to a harness — or `undefined`. Refuses a value that is not a list, an entry that
 * is not an object of a mount's keys alone, a path that is not absolute and resolved or holds a NUL, a `readOnly` that is
 * not true or false, a `ruled` or a `backendOnly` that is not true or is given beside the other, a `from` that is no such path or
 * is given without `backendOnly`, and a path given twice, whose two modes
 * no harness could hold at once.
 * @param mounts The task's `config.mounts` as filed, of any shape; undefined where it is left out, which is no refusal.
 */
export const mountsRefusalOf = (mounts: unknown) => {
  if (mounts === undefined) return undefined;
  if (!Array.isArray(mounts)) {
    return `\`mounts: ${JSON.stringify(mounts)}\` is not a list of mounts. Give a list, like [{ "path": "/srv/repo", "readOnly": true }], or leave it out.`;
  }
  for (const mount of mounts) {
    const refused = mountRefusalOf(mount);
    if (refused) return refused;
  }
  const paths = (mounts as Mount[]).map((m) => m.path);
  const twice = paths.find((at, i) => paths.indexOf(at) !== i);
  return twice === undefined ? undefined : `\`mounts\` names ${twice} twice. Give each folder once, with the one mode it is mounted in.`;
};
