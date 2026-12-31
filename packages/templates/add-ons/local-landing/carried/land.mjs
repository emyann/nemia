import { createRequire as nemiaRequire } from 'node:module';
const require = nemiaRequire(import.meta.url);

// land.ts
import fs7 from "node:fs";

// ../../../sdk/src/error.ts
var NemiaError = class extends Error {
  name = "NemiaError";
  /** The HTTP status of the refusal; 0 where nothing answered. */
  code;
  /** Why, as a code: `Forbidden`, `NotFound`, `Conflict`; `Unreachable` where nothing answered. */
  reason;
  /**
   * @param code The HTTP status of the refusal, 0 where nothing answered.
   * @param reason Why, as a code.
   * @param message What a person reads.
   * @param options The error under it, as its cause.
   */
  constructor(code, reason, message, options) {
    super(message, options);
    this.code = code;
    this.reason = reason;
  }
};

// ../../../sdk/src/program.ts
var SAID = /* @__PURE__ */ Symbol.for("@nemia/sdk said");
var NAME = /^[a-z][a-z0-9-]*$/;
var named = (what, name) => {
  if (!NAME.test(name))
    throw new TypeError(
      `${JSON.stringify(name)} is no name of a ${what}: write lower-case letters, digits and dashes, opening on a letter`
    );
};
function program(says) {
  named("program", says.name);
  const events = [];
  const conditions = [];
  const duties = [];
  const answers = (name) => {
    named("condition", name);
    if ([...conditions, ...duties].some((one) => one.name === name))
      throw new TypeError(`${name} has a hook already in the program ${says.name}: a condition or a duty is answered by one`);
  };
  const made = {
    on: (event, ...rest) => {
      const [narrowed, hook] = rest.length === 1 ? [{}, rest[0]] : rest;
      events.push({ event, narrowed, hook });
    },
    condition: (name, ...rest) => {
      answers(name);
      const [says2, hook] = rest.length === 1 ? [{}, rest[0]] : rest;
      conditions.push({ name, states: says2.states, revisit: says2.revisit ?? false, hook });
    },
    duty: (name, asked2, hook) => {
      answers(name);
      duties.push({ name, phase: asked2.phase, optional: asked2.optional ?? false, states: asked2.states, hook });
    },
    [SAID]: {
      name: says.name,
      description: says.description,
      shared: says.shared ?? false,
      settings: says.settings ?? {},
      env: says.env ?? {},
      events,
      conditions,
      duties
    }
  };
  return made;
}
var saidOf = (value) => typeof value === "object" && value !== null && SAID in value ? value[SAID] : void 0;

// ../landing/command.ts
import { spawn as spawn2 } from "node:child_process";
import fs5 from "node:fs";
import path5 from "node:path";

// ../landing/here.ts
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";
var place = new AsyncLocalStorage();
var here = () => {
  const at = place.getStore();
  if (at === void 0) throw new Error("no hook is at work here: call this within one (`within`)");
  return at;
};
var stateFolder = () => {
  const folder = path.join(here().stateDirectory, "git");
  fs.mkdirSync(folder, { recursive: true, mode: 448 });
  return fs.realpathSync(folder);
};
var within = (at, work) => place.run(at, work);
var toItsEnd = (work) => within({ ...here(), signal: new AbortController().signal }, work);

// ../landing/links.ts
import fs3 from "node:fs";
import path3 from "node:path";

// ../landing/strays.ts
import fs2 from "node:fs";
import path2 from "node:path";
var unlessGone = (read) => {
  try {
    return read();
  } catch (err) {
    if (err.code === "ENOENT") return void 0;
    throw err;
  }
};
function targetOf(file) {
  if (!fs2.statSync(file, { throwIfNoEntry: false })?.isFile()) return void 0;
  const named2 = /^ref:\s*(.*?)\s*$/m.exec(unlessGone(() => fs2.readFileSync(file, "utf8")) ?? "")?.[1];
  return named2 === void 0 ? void 0 : path2.posix.normalize(named2).replace(/^refs\/heads\//i, "refs/heads/");
}
var isLink = (at) => fs2.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
function linkOn(root, file) {
  for (let at = file; at !== root && path2.dirname(at) !== at; at = path2.dirname(at)) if (isLink(at)) return at;
  return void 0;
}

// ../landing/links.ts
var READING = [
  "status",
  "diff",
  "config",
  "remote",
  "ls-remote",
  "symbolic-ref",
  "worktree list",
  "rev-parse",
  "rev-list",
  "for-each-ref",
  "merge-base",
  "cherry",
  "log",
  "cat-file",
  "ls-tree",
  "ls-files"
];
var REMOTE = ["fetch", "push"];
var HELD = {
  either: ["config", "config.worktree"],
  own: ["commondir", "gitdir"],
  shared: ["hooks", "info", "modules", "remotes", "branches", "worktrees", "objects", "objects/info"]
};
var ofRefs = (folder, name) => [folder, `logs/${folder}`].some((at) => name === at || name.startsWith(`${at}/`));
function stops(command, ours, { folder, name }) {
  const held3 = [...HELD.either, ...HELD[folder]];
  if (held3.includes(name)) return false;
  if (folder === "own") return true;
  if (ofRefs("refs/remotes", name)) return REMOTE.includes(command);
  if (/^(?:logs\/)?refs\/heads\/wf\//.test(name)) return ours !== null && ofRefs(ours, name);
  return true;
}
function commandOf(args) {
  let at = 0;
  while (args[at]?.startsWith("-")) at += args[at] === "-c" || args[at] === "-C" ? 2 : 1;
  const [command = "", next = ""] = args.slice(at);
  return command === "worktree" ? `${command} ${next}` : command;
}
var RUN_BRANCH = /(?:^|[:+])(?:refs\/heads\/)?wf\/([^/]+)\//;
function runsOf(said) {
  const runs2 = said.flatMap((words) => RUN_BRANCH.exec(words)?.[1] ?? []);
  return [...new Set(runs2)].map((run3) => `refs/heads/wf/${run3}`);
}
var MOST_LEADS = 10;
var folderOf = (ref) => ref.startsWith("refs/") && !/^refs\/(?:bisect|rewritten|worktree)\//.test(ref) ? "shared" : "own";
function leadsOf(kept) {
  const leads = [];
  for (let at = path3.join(kept.own, "HEAD"); leads.length < MOST_LEADS; ) {
    const target = targetOf(at);
    if (target === void 0) break;
    leads.push(target);
    at = path3.join(kept[folderOf(target)], target);
  }
  return leads;
}
function linkOnTheWay(kept, leads) {
  for (const ref of leads) {
    const root = kept[folderOf(ref)];
    const link = linkOn(root, path3.join(root, ref)) ?? linkOn(root, path3.join(root, "logs", ref));
    if (link) return link;
  }
  return void 0;
}
var ENTERED = ["refs", "logs", "rr-cache"];
var LISTED = ["objects", "objects/pack"];
var listed = async (dir) => {
  try {
    return await fs3.promises.readdir(dir, { withFileTypes: true });
  } catch (err) {
    const { code } = err;
    return code === "ENOENT" || code === "ENOTDIR" ? [] : null;
  }
};
var entryIn = ({ folder, name }, leaf) => ({ folder, name: name === "" ? leaf : `${name}/${leaf}` });
var topsOf = ({ shared, own }) => [
  ...["", ...ENTERED, ...LISTED].map((name) => ({ folder: "shared", name })),
  ...own === shared ? [] : ["", ...ENTERED].map((name) => ({ folder: "own", name }))
];
async function linkedIn(kept, args) {
  const command = commandOf(args);
  if (READING.includes(command)) return void 0;
  const leads = leadsOf(kept);
  const onTheWay = linkOnTheWay(kept, leads);
  if (onTheWay) return { file: onTheWay, is: "link" };
  const runs2 = [null, ...runsOf([...leads, ...args])];
  const stopped = (entry) => runs2.some((ours) => stops(command, ours, entry));
  const enters = (entry) => entry.name.includes("/") && ENTERED.includes(entry.name.split("/")[0] ?? "") && stopped(entry);
  const at = (entry) => path3.join(kept[entry.folder], entry.name);
  let folders = topsOf(kept);
  while (folders.length > 0) {
    const all = await Promise.all(folders.map(async (under) => ({ under, held: await listed(at(under)) })));
    const found = all.flatMap(({ under, held: held3 }) => (held3 ?? []).map((it) => ({ it, entry: entryIn(under, it.name) })));
    const link = found.find(({ it, entry }) => it.isSymbolicLink() && stopped(entry));
    if (link) return { file: at(link.entry), is: link.entry.name === "HEAD" ? "head" : "link" };
    const closed = all.find(({ held: held3 }) => held3 === null);
    if (closed) return { file: at(closed.under), is: "unlisted" };
    folders = found.filter(({ it, entry }) => it.isDirectory() && enters(entry)).map(({ entry }) => entry);
  }
  return void 0;
}

// ../landing/remedies.ts
var LINK = /^(?=.{1,2048}$)https?:\/\/\S+$/;
var given = (value) => ({ value });
var rechecked = ({ id, step }) => ({ command: "retry", args: { runId: given(id), step: given(step), mode: given("recheck") } });
var recheck = (at, name = "Check again") => ({ name, acts: [rechecked(at)] });
function mended(at, { name, hint, once, link }) {
  const done = link !== void 0 && LINK.test(link) ? { name, hint, link } : { name, hint };
  const next = once === void 0 ? { name: "End the run", acts: [{ command: "cancel", args: { runId: given(at.id) } }] } : recheck(at, `Check again once ${once}`);
  return [done, next];
}
function sendBack(at, words) {
  const base = { runId: given(at.id), base: given(true) };
  const back = { command: "refresh", args: words ? { ...base, message: { open: "what to fix" } } : base };
  return [{ name: "Send the work back", acts: [back] }, recheck(at, "Check again once it is mended")];
}
var repositoryOf = (url) => url.replace(/\/pull\/\d+$/, "");
var pullsPage = (url, head) => `${repositoryOf(url)}/pulls?q=${encodeURIComponent(`is:pr head:${head}`)}`;
var ENDED = "Then end the run: a card or a run that waits on it stays held until `nemia release <run>` lets it go.";
var quoted = (text) => `'${text.replaceAll("'", "'\\''")}'`;
var MENDS = {
  /** No `gh` on the machine. */
  noGh: () => ({
    name: "Install the GitHub CLI",
    hint: "Install `gh` on the machine Nemia runs on, then sign in with `gh auth login`.",
    once: "`gh` is signed in",
    link: "https://cli.github.com"
  }),
  /** `gh` signed out. */
  signedOut: () => ({
    name: "Sign in to GitHub",
    hint: "Run `gh auth login` on the machine Nemia runs on, as the user it runs as.",
    once: "`gh` is signed in",
    link: "https://cli.github.com/manual/gh_auth_login"
  }),
  /** The repository in `folder` has no `origin`. */
  noOrigin: (folder) => ({
    name: "Add the remote",
    hint: `In ${folder}, run \`git remote add origin <address>\`.`,
    once: "it has an `origin`"
  }),
  /** A rule of `pullRequestLabels` that is none. */
  labelRule: () => ({
    name: "Fix the label rules",
    hint: "Write each rule of the factory's setting `pullRequestLabels` as `<key>=<value>:<label>`, its `<key>=<value>` a label `nemia label` takes: `work=fix:bug` labels `bug` the pull request of a run labelled work=fix.",
    once: "the rules are fixed"
  }),
  /** The repository, at `page` where its address is known, lacks `labels`. */
  missingLabels: (labels, page) => ({
    name: labels.length === 1 ? "Create the label on GitHub" : "Create the labels on GitHub",
    hint: `Create ${labels.map((label) => `\`${label}\``).join(", ")} in the repository, or take it out of the factory's setting \`pullRequestLabels\`.`,
    once: "the repository has it",
    ...page ? { link: `${page}/labels` } : {}
  }),
  /** Several pull requests of the run, one merged at most, whose head is `head` or under it, `one` among them. */
  several: (one, head) => ({
    name: "Leave the run one pull request",
    hint: "Close each open pull request of the run but the one to land. Where one is merged already, close every open one.",
    once: "one is left",
    link: pullsPage(one.url, head)
  }),
  /** Several pull requests of the run merged, whose head is under `head`, `one` among them: a landing reads one merge, so none passes. */
  severalMerged: (one, head, onto) => ({
    name: "See that the work is on the base",
    hint: `A landing reads one merge, so this run cannot land. See that \`${onto}\` holds all its work, and merge by hand what it lacks. ${ENDED}`,
    once: void 0,
    link: pullsPage(one.url, head)
  }),
  /** A draft. */
  draft: (pr) => ({
    name: "Mark the pull request ready",
    hint: `Mark #${pr.number} ready for review.`,
    once: "it is ready",
    link: pr.url
  }),
  /** A pull request based on a branch that is not `onto`. */
  otherBase: (pr, onto) => ({
    name: "Change the base of the pull request",
    hint: `Edit #${pr.number} and choose \`${onto}\` as its base.`,
    once: "its base is changed",
    link: pr.url
  }),
  /** A head whose branch `branch` this checkout lacks. */
  noBranch: (pr, branch) => ({
    name: "Fetch the branch",
    hint: `In the repository's checkout, run \`git fetch origin ${branch}:${branch}\`.`,
    once: "the branch is here",
    link: pr.url
  }),
  /** A head and a branch here that hold different commits. */
  apart: (pr, branch) => ({
    name: "Bring the branch and its remote together",
    hint: `Merge \`origin/${branch}\` into \`${branch}\` in the run's worktree.`,
    once: "the branch holds both",
    link: pr.url
  }),
  /** A merged pull request with no merge commit named. */
  noMergeCommit: (pr) => ({
    name: "Read the merge on GitHub",
    hint: `Open #${pr.number} and see how it was merged: a landing reads its merge commit.`,
    once: "GitHub names the commit",
    link: pr.url
  }),
  /** A pull request squashed or rebased onto `onto`. */
  squashed: (pr, onto) => ({
    name: "See that the work is on the base",
    hint: `A landing reads a merge commit, and #${pr.number} left none, so this run cannot land. See that \`${onto}\` holds all its work. ${ENDED} Turn off squash and rebase merging, so the next run lands whole.`,
    once: void 0,
    link: pr.url
  }),
  /** No open pull request of the run. */
  noPull: () => ({
    name: "Reopen the pull request",
    hint: "Reopen the run's pull request on GitHub.",
    once: "it is open"
  }),
  /** Commits `left`, said by branch, that the merge of `pr` left out. */
  leftOutMerged: (pr, left) => ({
    name: "Settle the commits left out",
    hint: `Land ${left} by hand where the work is wanted. Then remove those branches here.`,
    once: "the branches are settled",
    link: pr.url
  }),
  /** Commits `left`, said by branch, that merging `pr` would leave out. */
  leftOut: (pr, left, head) => ({
    name: "Merge the commits left out",
    hint: `Merge ${left} into \`${head}\`, and push it.`,
    once: "the branch holds them",
    link: pr.url
  }),
  /** A pull request GitHub took out of the merge queue. */
  ejected: (pr, head) => ({
    name: "Fix what the merge queue refused",
    hint: `Read why on #${pr.number}: a check of its merge group, or a conflict with the pull requests ahead. Fix it on \`${head}\`.`,
    once: "it is fixed",
    link: pr.url
  }),
  /** A merge queue of `onto` that squashes or rebases. */
  queueMethod: (pr, onto) => ({
    name: "Set the merge queue to merge commits",
    hint: `In the rules of \`${onto}\`, set the merge method of its merge queue to Merge.`,
    once: "the queue merges",
    link: `${repositoryOf(pr.url)}/settings/rules`
  }),
  /** A merge, or a place in the queue, GitHub declined. */
  declined: (pr) => ({
    name: "Settle what GitHub asks",
    hint: `Open #${pr.number} and settle what stops its merge: a rule of the branch, a review, or a right the sign-in of \`gh\` lacks.`,
    once: "it can be merged",
    link: pr.url
  }),
  /** CI cancelled, or red with a re-run nobody could ask, at `page`. */
  rerun: (page) => ({
    name: "Re-run the jobs on GitHub",
    hint: "Re-run the jobs that did not pass.",
    once: "they have run",
    link: page
  }),
  /** The base `onto` red, its checks at `page`. */
  baseRed: (onto, page) => ({
    name: "Land a fix",
    hint: `Read which checks of \`${onto}\` failed. Land a fix, or re-run the jobs where CI failed on its own account.`,
    once: "the base is green",
    link: page
  }),
  /** A push to `branch` its remote declined. */
  pushDeclined: (branch) => ({
    name: "Settle what the remote asks",
    hint: `Read why the remote declined \`${branch}\`. Where it holds commits the branch here lacks, merge \`origin/${branch}\` into it.`,
    once: "it can be pushed"
  }),
  /** The link `file` in place of a worktree's `HEAD`, without which the worktree is none. */
  linkedHead: (file) => ({
    name: "Put the worktree back on its branch",
    hint: `Read what ${file} leads to, then run \`rm ${quoted(file)} && echo 'ref: refs/heads/<its branch>' > ${quoted(file)}\`, with the name of the worktree's branch.`,
    once: "it is back"
  }),
  /** The link `file`, in the folders git writes. */
  linked: (file) => ({
    name: "Remove the link",
    hint: `Read what ${file} leads to, then run \`rm ${quoted(file)}\`. Where it stood for a branch, put the branch back at its last commit, which its file under \`logs\` names.`,
    once: "it is removed"
  }),
  /** What `mend` mends, then the end of the merge it left in progress in the worktree `at`. */
  leftMerging: (mend, at) => ({ ...mend, hint: `${mend.hint} Then run \`git -C ${quoted(at)} merge --abort\`.` }),
  /** The folder `dir` of git's, which could not be listed. */
  unlisted: (dir) => ({
    name: "Open the folder",
    hint: `Run \`chmod u+rwx ${quoted(dir)}\`: it is one git writes, and nobody could read what is in it.`,
    once: "it is open"
  }),
  /** A ref kept in `file` that leads to a branch it should not. */
  stray: (file) => ({
    name: "Remove the ref",
    hint: `Remove ${file}: it is a name git follows to another branch, and the work it hides is on that branch.`,
    once: "it is removed"
  }),
  /** The branch that lands, kept in `file` of the folder `shared`, is another name of one, or a link: it goes back to its reviewed tip. */
  strayBranch: (file, shared, branch, tip) => ({
    name: "Put the branch back",
    hint: `Run \`rm ${quoted(file)} && git --git-dir=${quoted(shared)} update-ref --no-deref ${quoted(`refs/heads/${branch}`)} ${tip}\`, which puts the branch back at the commit that was reviewed.`,
    once: "it is back"
  }),
  /** The worktree `at`, whose `HEAD` is `file`, was left off the branch that lands: `linked` where that file is a link. */
  strayHead: (file, at, branch, linked) => ({
    name: "Put the worktree back on its branch",
    hint: `Where ${at} is still there, run \`${linked ? `rm ${quoted(file)} && echo ${quoted(`ref: refs/heads/${branch}`)} > ${quoted(file)}` : `git -C ${quoted(at)} switch ${quoted(branch)}`}\`. What the factory installs or refreshes with moved it, and does again until that is corrected.`,
    once: "it is back"
  }),
  /** Repositories `nested` inside the run's worktree. */
  nested: (nested) => ({
    name: "Move the inner repository away",
    hint: `Move ${nested} out of the run's worktree.`,
    once: "it is moved"
  }),
  /** A worktree `folder` with changes, or a merge, left in it. */
  unclean: (folder) => ({
    name: "Clean the worktree",
    hint: `In ${folder}, commit the changes or put them aside. End a merge left in progress with \`git merge --abort\`.`,
    once: "it is clean"
  }),
  /**
   * A command of the factory's, its setting `setting`, that failed on the base merged in, nothing installed if `bare`: where to `see` it
   * fail, the base `onto` merged in the checkout `at`, or undefined where that merge conflicts, which nobody is sent to make by hand.
   */
  commandFailed: (setting, see, bare = false) => ({
    name: "Fix what the command names",
    hint: `Fix the factory's setting \`${setting}\`, or what it reads on the branch and the base.` + (see ? ` To see it fail, run it in ${see.at} after \`git merge --no-ff --no-commit origin/${see.onto}\`.` : "") + (bare ? " Where it needs a dependency the base added, set `landingInstall`." : ""),
    once: "it passes"
  }),
  /** An install or a refresh that left files out of the index. */
  unstaged: () => ({
    name: "Fix the factory's commands",
    hint: "`landingInstall` changes no tracked file, and `landingRefresh` adds each file it derives with `git add`.",
    once: "they are fixed"
  }),
  /** A refresh that changed files outside the paths it derives. */
  outside: () => ({
    name: "Fix the factory's refresh",
    hint: "Have `landingRefresh` change only the paths `landingDerives` names, or name those files there.",
    once: "it is fixed"
  }),
  /** Anything git refused in the checkout `at`, a folder or the words for one. */
  git: (at) => ({
    name: "Mend what git says",
    hint: `Mend what git names in ${at}.`,
    once: "it is mended"
  })
};

// ../landing/wall.ts
import { spawn } from "node:child_process";
import fs4 from "node:fs";
import path4 from "node:path";
var SEATBELT = "/usr/bin/sandbox-exec";
var PROBES = {
  bwrap: ["--ro-bind", "/", "/", "--dev", "/dev", "true"],
  seatbelt: ["-p", "(version 1)(allow default)", "true", "wall-probe"]
};
var PROBE_MS = 5e3;
var ASK_AGAIN_MS = 1e4;
var runs = (program2, args) => new Promise((resolve) => {
  const child = spawn(program2, args, { stdio: "ignore", timeout: PROBE_MS, killSignal: "SIGKILL" });
  child.on("error", () => resolve(false));
  child.on("close", (status) => resolve(status === 0));
});
async function asked() {
  if (process.platform === "darwin") return await runs(SEATBELT, PROBES.seatbelt) ? SEATBELT : void 0;
  const onPath = (process.env.PATH ?? "").split(path4.delimiter).map((dir) => path4.join(dir, "bwrap"));
  const bwrap = onPath.find((file) => path4.isAbsolute(file) && fs4.existsSync(file));
  return process.platform === "linux" && bwrap !== void 0 && await runs(bwrap, PROBES.bwrap) ? bwrap : void 0;
}
var last;
var wallProgram = async () => {
  last ??= { program: asked(), at: performance.now() };
  if (await last.program === void 0 && performance.now() - last.at > ASK_AGAIN_MS) last = { program: asked(), at: performance.now() };
  return await last.program;
};
function treesOf(cwd, args) {
  if (!["worktree add", "worktree remove"].includes(commandOf(args))) return void 0;
  let at = args.indexOf("worktree") + 2;
  while (args[at]?.startsWith("-")) at += args[at] === "-b" || args[at] === "-B" ? 2 : 1;
  return path4.dirname(path4.resolve(cwd, args[at] ?? "."));
}
var holds = (folder, file) => file === folder || file.startsWith(`${folder}/`);
function granted(kept, trees, state) {
  const { shared, top } = kept;
  const real = (files) => files.flatMap((file) => file && fs4.existsSync(file) ? [fs4.realpathSync(file)] : []);
  const reads = real([path4.join(shared, "config"), path4.join(shared, "hooks")]);
  const writes = real([shared, path4.join(shared, "objects"), top, trees, state]).filter((file) => !reads.includes(file));
  return [.../* @__PURE__ */ new Set([...writes, ...reads])].sort().map((file) => ({ file, read: reads.includes(file) }));
}
var quoted2 = (file) => `"${file.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
var profileOf = (paths) => {
  const around = paths.filter((it) => !it.read && paths.some((one) => one.read && holds(it.file, one.file)));
  return [
    "(version 1)",
    "(allow default)",
    "(deny file-write*)",
    '(allow file-write* (literal "/dev/null") (literal "/dev/tty") (subpath "/dev/fd"))',
    ...paths.map(({ file, read }) => `(${read ? "deny" : "allow"} file-write* (subpath ${quoted2(file)}))`),
    ...around.map(({ file }) => `(deny file-write-unlink (literal ${quoted2(file)}))`)
  ].join("\n");
};
async function startOf(args, cwd, worksIn, kept, state) {
  const bare = { cmd: "git", args, walled: false };
  if (READING.includes(commandOf(args))) return bare;
  const program2 = await wallProgram();
  if (program2 === void 0) return bare;
  const paths = granted(kept ?? { shared: worksIn, own: worksIn, top: null }, treesOf(worksIn, args), state);
  if (process.platform === "darwin") return { cmd: program2, args: ["-p", profileOf(paths), "git", ...args], walled: true };
  const binds = paths.flatMap(({ file, read }) => [read ? "--ro-bind" : "--bind", file, file]);
  const walled2 = ["--ro-bind", "/", "/", "--dev", "/dev", ...binds, "--chdir", cwd, "--", "git", ...args];
  return { cmd: program2, args: walled2, walled: true };
}
var REFUSED_WRITE = process.platform === "darwin" ? /Operation not permitted/ : /Read-only file system/;
var KEPT_WORDS = "git may write only this repository and its worktrees, and was stopped writing elsewhere: a link in the repository leads out of it, which a session may have left, or a program your git configuration names writes in another folder.";
var wallSaid = (said) => REFUSED_WRITE.test(said) ? `${said}
${KEPT_WORDS}` : said;

// ../landing/command.ts
var Refusal = class extends Error {
  mend;
  constructor(message, mend) {
    super(message);
    this.mend = mend;
  }
};
var Unread = class extends Refusal {
};
var LinkLeft = class extends Refusal {
};
var saidWhole = ({ message, mend }) => mend === void 0 ? message : `${message} ${mend.hint}`;
var NotRun = class extends Unread {
};
var BOUND = 12e4;
var OUTPUT_BYTES = 64 * 1024 * 1024;
var GIT_CONFIG = [
  ["core.hooksPath", "/dev/null"],
  ["core.fsmonitor", "false"],
  ["submodule.recurse", "false"],
  ["fetch.recurseSubmodules", "false"],
  ["gc.packRefs", "false"],
  ["maintenance.pack-refs.enabled", "false"]
];
var ENTERS_NONE = "--ignore-submodules=dirty";
var keepsRepository = (dir) => ["HEAD", "objects", "refs"].every((name) => fs5.existsSync(path5.join(dir, name)));
var asOne = (dir) => ({ shared: dir, own: dir });
function keptAt(dir) {
  const at = path5.join(dir, ".git");
  const found = fs5.statSync(at, { throwIfNoEntry: false });
  if (found?.isDirectory() && keepsRepository(at)) return { ...asOne(at), top: dir };
  if (!found?.isFile()) return keepsRepository(dir) ? { ...asOne(dir), top: null } : void 0;
  const named2 = /^gitdir: (.+)$/m.exec(fs5.readFileSync(at, "utf8"))?.[1];
  if (named2 === void 0) return void 0;
  const own = path5.resolve(dir, named2);
  const shared = path5.dirname(path5.dirname(own));
  const linked = path5.basename(path5.dirname(own)) === "worktrees" && keepsRepository(shared);
  return { ...linked ? { shared, own } : asOne(own), top: dir };
}
function keptFor(cwd) {
  for (let at = path5.resolve(cwd); ; at = path5.dirname(at)) {
    const kept = keptAt(at);
    if (kept !== void 0 || path5.dirname(at) === at) return kept;
  }
}
function workedIn(args, cwd) {
  let at = cwd;
  for (let i = 0; args[i] === "-C"; i += 2) at = path5.resolve(at, args[i + 1] ?? ".");
  return at;
}
async function gitEnv(cmd, args, cwd, kept) {
  const shared = kept?.shared;
  const planted = shared && path5.join(shared, "commondir");
  if (planted && fs5.lstatSync(planted, { throwIfNoEntry: false }))
    throw new Refusal(
      `${planted} is there, which sends git to another folder for its configuration, and git makes no such file: a session may have left it. No git is run there: read what it names, remove it, and the landing goes on.`
    );
  if (cmd === "git" && kept) await refuseLinkedIn(kept, args);
  const from = Number(process.env.GIT_CONFIG_COUNT) || 0;
  const pairs = GIT_CONFIG.flatMap(([key, value], i) => [
    [`GIT_CONFIG_KEY_${from + i}`, key],
    [`GIT_CONFIG_VALUE_${from + i}`, value]
  ]);
  return {
    ...process.env,
    ...shared && !keepsRepository(cwd) ? { GIT_COMMON_DIR: shared } : {},
    ...Object.fromEntries(pairs),
    GIT_CONFIG_COUNT: String(from + GIT_CONFIG.length),
    GIT_OPTIONAL_LOCKS: "0"
  };
}
async function refuseLinkedIn(kept, args) {
  const linked = await linkedIn(kept, args);
  if (linked === void 0) return;
  const { file, is } = linked;
  if (is === "unlisted")
    throw new LinkLeft(
      `${file} could not be listed, so git might write through a link in it. A session may have closed it. Nothing is written there.`,
      MENDS.unlisted(file)
    );
  throw new LinkLeft(
    `${file} is a link to ${JSON.stringify(fs5.readlinkSync(file))}, and git would write there in its place. A session may have left it. Nothing is written there.`,
    is === "head" ? MENDS.linkedHead(file) : MENDS.linked(file)
  );
}
var SEATS = 8;
var held = /* @__PURE__ */ new Map();
var seated = async (factory, work) => {
  const seats = held.get(factory) ?? { free: SEATS, waiting: [] };
  held.set(factory, seats);
  if (seats.free > 0) seats.free -= 1;
  else await new Promise((resolve) => seats.waiting.push(resolve));
  try {
    return await work();
  } finally {
    const next = seats.waiting.shift();
    if (next === void 0) seats.free += 1;
    else next();
    if (seats.free === SEATS) held.delete(factory);
  }
};
var STOP_GRACE_MS = 5e3;
function signalled(leader, sent) {
  if (leader === void 0) return;
  try {
    process.kill(-leader, sent);
  } catch (err) {
    if (err.code !== "ESRCH") throw err;
  }
}
var spawned = (cmd, args, cwd, timeout, env, signal) => new Promise((resolve) => {
  const child = spawn2(cmd, args, { stdio: ["ignore", "pipe", "pipe"], cwd, env, detached: true });
  const ends = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
  let killed;
  const stop = (why) => {
    failed ??= why;
    if (killed !== void 0) return;
    killed = setTimeout(() => signalled(child.pid, "SIGKILL"), STOP_GRACE_MS);
    signalled(child.pid, "SIGTERM");
  };
  const ended = () => stop(ends.reason);
  const said = { stdout: [], stderr: [] };
  let bytes = 0;
  let failed;
  for (const name of ["stdout", "stderr"])
    child[name].on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes <= OUTPUT_BYTES) return void said[name].push(chunk);
      stop(new Error(`it printed more than ${OUTPUT_BYTES / 1024 / 1024} MiB`));
    });
  if (ends.aborted) ended();
  else ends.addEventListener("abort", ended, { once: true });
  child.on("error", (err) => failed ??= err);
  child.on("close", (code) => {
    ends.removeEventListener("abort", ended);
    clearTimeout(killed);
    resolve({
      status: failed === void 0 ? code : null,
      out: Buffer.concat(said.stdout).toString("utf8"),
      err: Buffer.concat(said.stderr).toString("utf8").trim() || (failed?.message ?? ""),
      missing: failed?.code === "ENOENT"
    });
  });
});
var run = async (cmd, args, cwd = here().cwd, aside) => {
  const { signal, factory } = here();
  return seated(factory, async () => {
    const worksIn = workedIn(args, cwd);
    const kept = aside === void 0 ? keptFor(worksIn) : void 0;
    const env = await gitEnv(cmd, args, worksIn, kept);
    if (aside !== void 0) return await spawned(cmd, args, cwd, BOUND, { ...env, GIT_DIR: aside }, signal);
    if (cmd === "gh") return await spawned(cmd, args, cwd, BOUND, env, signal);
    const state = stateFolder();
    const start2 = await startOf(args, cwd, worksIn, kept, state);
    if (!start2.walled) return await spawned(cmd, args, cwd, BOUND, env, signal);
    const ran = await spawned(start2.cmd, start2.args, cwd, BOUND, { ...env, TMPDIR: state }, signal);
    return ran.status === 0 ? ran : { ...ran, err: wallSaid(ran.err) };
  });
};
async function agentStarted(cwd) {
  const config = async (...args) => (await run("git", ["config", ...args], cwd)).out.trim();
  if (await config("--type=bool", "--get", "commit.gpgSign") !== "true" || await config("--get", "gpg.format") === "ssh") return;
  await spawned("gpgconf", ["--launch", "gpg-agent"], cwd, BOUND, process.env, here().signal);
}
var START_SECONDS = 10;
var HELD_SECONDS = 600;
async function walled(id, folder, line, secs, room = {}) {
  const { nemia } = here();
  const asking = room.memory && room.setting ? `, asking ${room.memory} (${room.setting})` : "";
  const why = (said2) => `\`${line}\` was not run to its end in ${folder}${asking}, so it is asked again: ${said2}`;
  const startedIn = async (startTimeoutSeconds) => {
    try {
      return await nemia.exec(id, line, {
        workdir: folder,
        timeoutSeconds: Math.max(1, Math.ceil(secs)),
        startTimeoutSeconds,
        ...room.memory ? { memoryRequest: room.memory } : {}
      });
    } catch (err) {
      if (!(err instanceof NemiaError)) throw err;
      throw err.code === 0 ? new Unread(why(err.message)) : new NotRun(why(err.message));
    }
  };
  let ended = await startedIn(START_SECONDS);
  if (ended.reason === "NotAdmitted") {
    await room.held?.(ended.message ?? "waits for room on the machine");
    ended = await startedIn(HELD_SECONDS);
  }
  const said = ended.message ?? `it ended ${ended.reason}`;
  if (ended.reason === "NotAdmitted") throw new Unread(why(said));
  if (ended.reason !== "Exited" && ended.reason !== "DeadlineExceeded") throw new NotRun(why(said));
  const status = ended.reason === "Exited" ? ended.exitCode : null;
  return { status, out: ended.stdout, err: ended.stderr.trim(), missing: false };
}
async function git(what, ...args) {
  const ran = await run("git", args);
  if (ran.status !== 0) throw new Refusal(`cannot tell ${what}, since \`git ${args.join(" ")}\` failed: ${ran.err}`);
  return ran.out.trim();
}
function seconds(name, fallback) {
  const said = Number(process.env[name]);
  return Number.isFinite(said) && said >= 0 ? said : fallback;
}

// ../landing/aside.ts
var LEFT_MS = 24 * 60 * 60 * 1e3;

// ../landing/in-turn.ts
var held2 = /* @__PURE__ */ new Map();
var inTurn = async ({ kind, of }, work, order = "") => {
  const key = `${here().factory} ${kind} ${of}`;
  const waiting = held2.get(key);
  if (waiting === void 0) held2.set(key, []);
  else
    await new Promise((go) => {
      const at = waiting.findIndex((one) => one.order > order);
      waiting.splice(at === -1 ? waiting.length : at, 0, { order, go });
    });
  try {
    return await work();
  } finally {
    const next = held2.get(key)?.shift();
    if (next === void 0) held2.delete(key);
    else next.go();
  }
};

// ../landing/landing.ts
async function leftOut(named2, head) {
  const each = named2.map(async ({ branch, tip }) => ({
    branch,
    commits: (await git(`what of \`${branch}\` ${short(head)} has no patch of`, "cherry", head, tip)).split("\n").filter((line) => line.startsWith("+ ")).map((line) => line.slice(2, 14))
  }));
  return (await Promise.all(each)).filter((it) => it.commits.length > 0);
}
async function mergeOf(named2, onto) {
  const tipsNamed = named2.map((it) => it.tip);
  const merges = await git(`the merges of \`${onto}\``, "log", "--first-parent", "--merges", "--format=%H %P", onto, "--not", ...tipsNamed);
  return merges.split("\n").map((line) => line.split(" ")).find(([, , ...brought]) => brought.some((parent) => tipsNamed.includes(parent)))?.[0];
}
var short = (sha) => sha.slice(0, 12);
async function tips(id) {
  const listed2 = await git(
    `the result branches of ${id}`,
    "for-each-ref",
    "--format=%(refname:short) %(objectname)",
    `refs/heads/wf/${id}/`
  );
  return listed2.split("\n").filter(Boolean).map((line) => {
    const [branch, tip] = line.split(" ");
    return { branch, tip };
  });
}
async function descends(head, tip) {
  return await ancestry(head, tip) === "descends";
}
async function ancestry(head, tip) {
  const failed = (cmd, ran2) => new Refusal(
    `cannot tell how ${tip.slice(0, 12)} stands to ${head.slice(0, 12)}, since \`git ${cmd}\` ended with status ${ran2.status ?? "none"}: ${ran2.err}`
  );
  const known = await run("git", ["cat-file", "-e", head]);
  if (known.status === 1) return "absent";
  if (known.status !== 0) throw failed("cat-file -e", known);
  const ran = await run("git", ["merge-base", "--is-ancestor", head, tip]);
  if (ran.status === 0) return "descends";
  if (ran.status === 1) return "diverged";
  throw failed("merge-base --is-ancestor", ran);
}

// ../landing/accepted.ts
function gatesBefore(run3, land2) {
  const before = /* @__PURE__ */ new Set();
  const waiting = [land2];
  for (let at = waiting.pop(); at !== void 0; at = waiting.pop())
    for (const name of run3.spec.steps.find((step) => step.name === at)?.after ?? [])
      if (!before.has(name)) {
        before.add(name);
        waiting.push(name);
      }
  return run3.status.steps.flatMap(
    ({ name, current, gate }) => before.has(name) && current !== null && gate?.files ? [{ step: name, files: gate.files }] : []
  );
}
var owedIn = (gates) => gates.flatMap(({ files }) => files.items.filter((it) => !it.accepted).map((it) => it.path));
var unheldBy = async ({ files }, named2) => {
  const { head } = files;
  if (head === null) return [...named2];
  const held3 = await Promise.all(named2.map(async ({ tip }) => await descends(tip, head)));
  return named2.filter((_, i) => !held3[i]);
};
var acceptedHere = async (gates, named2) => (await unheldOf(gates, named2)).length === 0 && owedIn(gates).length === 0;
var unheldOf = async (gates, named2) => [
  ...new Set((await Promise.all(gates.map(async (gate) => await unheldBy(gate, named2)))).flat().map((it) => it.branch))
];
var differing = async (from, to) => (await git(`what differs between ${from.slice(0, 12)} and ${to.slice(0, 12)}`, "diff", "--name-only", "--no-renames", "-z", from, to)).split("\0").filter(Boolean);
async function blendedWith(gates, onto, head) {
  const asked2 = [...new Set(gates.flatMap(({ files }) => [...files.items, ...files.kept ?? []].map((it) => it.path)))];
  if (asked2.length === 0) return [];
  const fork = await git(`where ${head.slice(0, 12)} forked from ${onto}`, "merge-base", onto, head);
  const read = await Promise.all([differing(fork, onto), differing(fork, head), differing(onto, head)]);
  const [theirs, ours, apart] = read.map((paths) => new Set(paths));
  return asked2.filter((path8) => theirs?.has(path8) && ours?.has(path8) && apart?.has(path8)).sort();
}
var NAMED = 10;
var filesSaid = (paths) => `${paths.slice(0, NAMED).join(", ")}${paths.length > NAMED ? ` and ${paths.length - NAMED} more` : ""}`;
async function awaitingFiles(id, gates, named2) {
  const owed = owedIn(gates);
  const steps = gates.map(({ step }) => step).join(", ");
  if (owed.length)
    return {
      reason: "AwaitingFiles",
      owed: true,
      message: `${owed.length} ${owed.length === 1 ? "file waits" : "files wait"} for a yes at the gate of ${steps}: ${filesSaid(owed)}. Nothing lands until each is accepted: nemia decide ${id}`
    };
  const unheld = await unheldOf(gates, named2);
  return {
    reason: "AwaitingFiles",
    owed: false,
    message: `the gate of ${steps} has not read ${unheld.map((it) => `\`${it}\``).join(", ") || "the head that would land"} as it is now: Nemia's next pass reads the branch it asks about, and a person merges any other branch of the run into that one`
  };
}

// ../landing/hook.ts
import fs6 from "node:fs";

// ../landing/served.ts
var servedOf = (run3) => run3;
var SENT_BACK = "SentBack";
var checksOf = (step) => step.checks ?? (step.check ? [step.check] : []);
var waitOn = (step, name) => checksOf(step).find((c) => c.condition?.name === name);
var decidedIn = (was) => was?.status === "True" || was?.status === "False";
var landStepOf = (r) => r.status.steps.find((s) => waitOn(s, "landed") !== void 0)?.name ?? "land";
var landingOf = (r) => r.status.steps.find((s) => s.status === "checking" && waitOn(s, "landed") !== void 0 && !decidedIn(waitOn(s, "landed")?.condition));
var ageOf = (r) => `${r.status.startedAt ?? "~"} ${r.metadata.name}`;

// ../landing/hook.ts
var saysAs = (was, said) => was.status === said.status && ["reason", "message", "subject", "link"].every((field) => (was[field] ?? "") === (said[field] ?? ""));
var logged = (of, what) => here().log(`${of}: ${what}`);
var orNotRun = async (work) => {
  try {
    return await work();
  } catch (err) {
    if (err instanceof NotRun || err instanceof LinkLeft)
      return { status: "Unknown", reason: "NotRun", message: saidWhole(err) };
    throw err;
  }
};
var answered = async (name, call, folder, judge) => {
  const { factory, stateDirectory, nemia, signal, log: log2, step, try: tried, was } = call;
  if (was.status === "Unknown" && was.reason === SENT_BACK) return void 0;
  const served = servedOf(call.run);
  const id = served.metadata.name;
  const path8 = ["namespaces", factory, "runs", id, "steps", step.name, "conditions", name].map(encodeURIComponent).join("/");
  const put = (said) => nemia.request("PUT", `/api/${path8}`, { ...said, try: tried });
  let told = false;
  const held3 = async (message) => {
    try {
      await put({ status: "Unknown", reason: "AwaitingRoom", message });
    } catch (err) {
      throw new Unread(
        `that a command waits for the machine's room could not be written: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    told = true;
  };
  try {
    const cwd = folder(served);
    if (!cwd || !fs6.existsSync(cwd)) throw new Unread(`the folder ${cwd ?? "(none)"} to read the repository in does not exist`);
    const said = await within(
      { cwd, signal, nemia, factory, stateDirectory, log: log2 },
      () => judge({ served, step: step.name, tried, was, held: held3 })
    );
    if (told && said !== void 0 && saysAs(was, said)) await put(said);
    return said;
  } catch (err) {
    if (!(err instanceof Refusal) && !(err instanceof NemiaError)) throw err;
    log2(`${id} ${step.name} ${name}: ${err.message}`);
    return void 0;
  }
};

// ../landing/land-write.ts
var localWrite = (r) => {
  if (r.checkout === "ours") return "abort";
  if (r.onBase) return "pass";
  if (r.checkout !== "ready" || !r.accepted) return "wait";
  return r.blended ? "sendBack" : "merge";
};
var SEND_BACKS = 2;
var sendBackWrite = (r) => r.cause !== "other" && r.sent < SEND_BACKS ? "send" : "refuse";

// ../landing/send-back.ts
async function readAt(path8) {
  try {
    return await here().nemia.request("GET", path8);
  } catch (err) {
    if (!(err instanceof NemiaError)) throw err;
    throw new Refusal(`${err.message}, so the merges asked of this run are unknown`);
  }
}
async function triesOf(id, step) {
  const said = await readAt(`/api/runs/${encodeURIComponent(id)}/steps/${encodeURIComponent(step)}?include=tries`);
  const tries = said?.tries;
  if (!Array.isArray(tries)) throw new Refusal(`the step ${step} of ${id} names no tries, so the merges asked of this run are unknown`);
  return tries;
}
var sentSoFar = async (id, step) => sentOf(await triesOf(id, step));
var sentOf = (tries) => tries.filter((t) => t?.cause === "merge" && t.sentBack?.by?.kind !== "user");
var triedSaid = (sent) => sent.map(
  (t) => typeof t?.sentBack?.message === "string" ? t.sentBack.message.split("\n")[0].replace(/\.$/, "") : "a conflict with the base"
).join("; ");
async function mergeAsked(id, words) {
  const { nemia, factory } = here();
  try {
    const path8 = `/api/namespaces/${encodeURIComponent(factory)}/runs/${encodeURIComponent(id)}/refresh`;
    await nemia.request("POST", path8, { base: true, ...words === void 0 ? {} : { message: words } });
    return void 0;
  } catch (err) {
    if (!(err instanceof NemiaError)) throw err;
    return err.reason === "Raced" ? void 0 : err.message;
  }
}
async function sentBack(id, step, met, refused) {
  const sent = await sentSoFar(id, step);
  const person = (message, remedies) => ({ status: "False", message, unblock: "person", reason: refused.reason, remedies });
  if (sendBackWrite({ cause: met.cause, sent: sent.length }) === "refuse")
    return person(
      `${refused.message}
The landing sent this run back ${sent.length} times already, the most: ${triedSaid(sent)}.`,
      sendBack({ id, step }, met.said !== void 0)
    );
  const refusal2 = await mergeAsked(id, met.said);
  if (refusal2 !== void 0) return person(`${refused.message}
Sending the work back was refused: ${refusal2}`, [recheck({ id, step })]);
  return {
    status: "Unknown",
    reason: SENT_BACK,
    message: `${metSaid(met)}: sent back to the implementer (${sent.length + 1} of ${SEND_BACKS}), and review reads what changed, before the landing tries again`
  };
}
var metSaid = (met) => met.cause === "red" || met.said !== void 0 ? (met.said ?? "").split("\n")[0].replace(/\.$/, "") : `the work conflicts with the base${met.conflicts.length ? ` in ${met.conflicts.join(", ")}` : ""}`;

// land.ts
var LANDED = [
  "Merged",
  "Busy",
  "SentBack",
  "AwaitingFiles",
  "Conflicting",
  "Unstarted",
  "Failed",
  "Uncommitted",
  "AwaitingRoom",
  "NotRun"
];
var CHECK_SECONDS = 1800;
var personal = (message, reason, remedies) => ({
  status: "False",
  message,
  unblock: "person",
  reason,
  remedies
});
var subjectsOf = async (named2, onto) => {
  const each = named2.map(
    (it) => git(`the commits of ${it.branch}`, "log", "--no-merges", "--reverse", "--format=- %s", `${onto}..${it.branch}`)
  );
  return (await Promise.all(each)).filter(Boolean).join("\n");
};
async function checkoutOf(repo, onto, named2) {
  const inIt = async (...args) => await run("git", args, repo);
  const heads = (await inIt("rev-parse", "-q", "--verify", "MERGE_HEAD")).status === 0 ? await readHeads(repo) : [];
  if (heads.length) {
    const ours = heads.every((head) => named2.some((it) => it.tip === head));
    return { checkout: ours ? "ours" : "busy", why: ours ? "" : "a merge of something else is in progress in it" };
  }
  const on = (await inIt("symbolic-ref", "--short", "HEAD")).out.trim();
  if (on !== onto) return { checkout: "busy", why: `it is on \`${on || "no branch"}\`, not on the base branch \`${onto}\`` };
  const dirty = (await inIt("status", "--porcelain", "--untracked-files=no", ENTERS_NONE)).out.trim();
  if (dirty) return { checkout: "busy", why: `it has uncommitted changes:
${dirty}` };
  return { checkout: "ready", why: "" };
}
async function readHeads(repo) {
  const file = (await run("git", ["rev-parse", "--git-path", "MERGE_HEAD"], repo)).out.trim();
  const path8 = file.startsWith("/") ? file : `${repo}/${file}`;
  return fs7.existsSync(path8) ? fs7.readFileSync(path8, "utf8").split("\n").filter(Boolean) : [];
}
var taken = (repo) => toItsEnd(async () => {
  await run("git", ["merge", "--abort"], repo);
  await run("git", ["reset", "-q", "--hard"], repo);
});
async function judged(id, repo, command, given2, held3) {
  try {
    const ran = await walled(id, repo, command, seconds("WF_LAND_CHECK_SECONDS", CHECK_SECONDS), {
      memory: given2.localCheckMemory,
      setting: "landingCheckMemoryRequest",
      held: (words) => held3(`the local check (\`${command}\`) ${words}`)
    });
    const said = `${ran.out}${ran.err}`.trim().split("\n").slice(-30).join("\n");
    return { ok: ran.status === 0, status: ran.status, said };
  } catch (err) {
    await taken(repo);
    throw err;
  }
}
async function mergedHere(served, repo, onto, named2, given2, held3) {
  const id = served.metadata.name;
  const at = { id, step: landStepOf(served) };
  const subject = served.spec.brief.split("\n")[0].trim() || `Land ${id}`;
  const body = await subjectsOf(named2, onto);
  const staged = await run("git", ["merge", "-q", "--no-ff", "--no-commit", ...named2.map((it) => it.tip)], repo);
  if ((await run("git", ["rev-parse", "-q", "--verify", "MERGE_HEAD"], repo)).status !== 0)
    return personal(
      `Not merged into ${onto}: \`git merge\` of ${named2.map((it) => it.branch).join(", ")} did not start in ${repo}: ${staged.err}`,
      "Unstarted",
      mended(at, MENDS.git(repo))
    );
  const conflicts = (await run("git", ["diff", "--name-only", "--diff-filter=U", ENTERS_NONE], repo)).out.trim();
  if (conflicts || staged.status !== 0) {
    await taken(repo);
    if (conflicts)
      return await sentBack(
        id,
        at.step,
        { cause: "conflict", conflicts: conflicts.split("\n") },
        {
          message: `Not merged into ${onto}: the work conflicts with it in ${conflicts.split("\n").join(", ")}. The merge is taken back.`,
          reason: "Conflicting"
        }
      );
    return personal(
      `Not merged into ${onto}: \`git merge\` failed in ${repo}: ${staged.err}
The merge is taken back.`,
      "Conflicting",
      mended(at, MENDS.git(repo))
    );
  }
  if (given2.localCheck) {
    const checked = await judged(id, repo, given2.localCheck, given2, held3);
    if (!checked.ok) {
      await taken(repo);
      return personal(
        `Not merged into ${onto}: the local check (\`${given2.localCheck}\`) ${checked.status === null ? "did not finish" : `exited ${checked.status}`} on the merged tree. The merge is taken back. It said:
${checked.said}`,
        "Failed",
        sendBack(at, true)
      );
    }
    await run("git", ["checkout", "-q", "--", "."], repo);
  }
  await agentStarted(repo);
  const made = await run("git", ["commit", "-q", "--no-verify", "-m", subject, ...body ? ["-m", body] : []], repo);
  if (made.status !== 0) {
    await taken(repo);
    return personal(
      `Not merged into ${onto}: \`git commit\` failed in ${repo}: ${made.err}
The merge is taken back.`,
      "Uncommitted",
      mended(at, MENDS.git(repo))
    );
  }
  const landed = short((await run("git", ["rev-parse", "HEAD"], repo)).out.trim());
  logged(id, `the result is merged into ${onto} in ${repo} as ${landed}`);
  return { status: "True", reason: "Merged", subject: landed, message: `Merged into ${onto}` };
}
async function awaitingHere(id, gates, named2) {
  const { owed: _, ...files } = await awaitingFiles(id, gates, named2);
  return { status: "Unknown", ...files };
}
async function blendedBack(served, onto, blended) {
  const id = served.metadata.name;
  const what = `\`${onto}\` changed ${blended.length === 1 ? "an accepted file" : "accepted files"} too: ${filesSaid(blended)}`;
  return await sentBack(
    id,
    landStepOf(served),
    {
      cause: "conflict",
      conflicts: blended,
      said: `${what}.
Merge \`${onto}\`, keep both meanings in each file named, and change nothing else: a person accepts what the merge makes of it.`
    },
    {
      message: `${what}. Merged as they stand, they would land with a content nobody accepted, so nothing is merged.`,
      reason: "Conflicting"
    }
  );
}
async function landedHere({ served, held: held3 }, given2, repo, onto) {
  const id = served.metadata.name;
  const named2 = await tips(id);
  if (named2.length === 0)
    throw new Unread(
      `${repo} has no branch under \`wf/${id}/\`: fetch the run's result branches into it, \`git fetch origin "+refs/heads/wf/${id}/*:refs/heads/wf/${id}/"\``
    );
  const on = (await leftOut(named2, onto)).length === 0;
  const { checkout, why } = await checkoutOf(repo, onto, named2);
  const gates = gatesBefore(served, landStepOf(served));
  const accepted = await acceptedHere(gates, named2);
  const blended = on ? [] : [...new Set((await Promise.all(named2.map((it) => blendedWith(gates, onto, it.tip)))).flat())];
  const act = localWrite({ onBase: on, checkout, accepted, blended: blended.length > 0 });
  if (act === "abort") {
    await taken(repo);
    logged(id, `took back a merge a stopped landing left staged in ${repo}`);
    return void 0;
  }
  if (act === "pass") {
    const merge = await mergeOf(named2, onto);
    logged(id, `every commit of \`wf/${id}/\` is on ${onto} in ${repo}, by its patch${merge ? `, merged as ${short(merge)}` : ""}`);
    return {
      status: "True",
      reason: "Merged",
      ...merge ? { subject: short(merge) } : {},
      message: `Merged into ${onto}`
    };
  }
  if (act === "wait" && checkout === "ready") return await awaitingHere(id, gates, named2);
  if (act === "sendBack") return await blendedBack(served, onto, blended);
  if (act === "wait")
    return {
      status: "Unknown",
      reason: "Busy",
      message: `Waiting to merge into ${onto}: the checkout ${repo} is in use. Commit or stash what is there and run \`git switch ${onto}\`, and the landing goes on. What holds it: ${why}`
    };
  return await mergedHere(served, repo, onto, named2, given2, held3);
}
var stillAsked = async ({ served, tried }) => {
  const now = servedOf(await here().nemia.run(served.metadata.name));
  return landingOf(now)?.current?.try === tried;
};
var landedOf = (call, given2) => answered(
  "landed",
  call,
  ({ spec }) => spec.repo ?? void 0,
  async (judging) => {
    const { metadata, spec } = judging.served;
    const { repo, branch } = spec;
    if (!repo || !branch) throw new Unread(`${metadata.name} names no repository or base branch to land in`);
    const work = async () => await stillAsked(judging) ? await landedHere(judging, given2, repo, branch) : void 0;
    return await inTurn({ kind: "checkout", of: repo }, () => orNotRun(work), ageOf(judging.served));
  }
);
var SETTINGS = { localCheck: "string", landingCheckMemoryRequest: "string" };
var land = program({
  name: "land",
  description: "Lands the factory's runs one at a time in the repository's own checkout, once each change is judged there.",
  shared: true,
  settings: SETTINGS
});
var hooks = {
  landed: (call) => landedOf(call, { localCheck: call.settings.localCheck.trim(), localCheckMemory: call.settings.landingCheckMemoryRequest.trim() })
};
land.condition("landed", { states: LANDED }, hooks.landed);
var land_default = land;

// ../../../sdk/src/clock.ts
import { setTimeout as after } from "node:timers/promises";
var LONGEST = 2147483647;
var CLOCK = {
  now: () => Math.round(performance.now()),
  sleep: (ms, signal) => after(Math.min(ms, LONGEST), void 0, { signal }).catch((err) => {
    if (!signal.aborted) throw err;
  })
};

// ../../../sdk/src/declaration.ts
var filled = (fields) => Object.fromEntries(
  Object.entries(fields).filter(([, value]) => value !== void 0 && !(Array.isArray(value) && value.length === 0))
);
var declarationOf = (said) => {
  const answered2 = [...said.conditions, ...said.duties];
  const states = answered2.flatMap(({ name, states: words }) => words === void 0 ? [] : [[name, words]]);
  return {
    apiVersion: "nemia.dev/v1alpha1",
    kind: "Program",
    metadata: { name: said.name, description: said.description },
    spec: {
      run: `node "$WF_CARRIED_FILES/${said.name}.mjs"`,
      ...filled({
        shared: said.shared || void 0,
        writes: answered2.map(({ name }) => name),
        states: states.length === 0 ? void 0 : Object.fromEntries(states),
        listens: said.events.map(({ event, narrowed: { workflow, step, labels } }) => filled({ event, workflow, step, labels })),
        duties: said.duties.map(({ name, phase, optional }) => filled({ condition: name, phase, optional: optional || void 0 })),
        settings: Object.keys(said.settings),
        env: Object.keys(said.env).length === 0 ? void 0 : said.env
      })
    }
  };
};

// ../../../sdk/src/serving.ts
import fs9 from "node:fs";
import path7 from "node:path";

// ../../../sdk/src/answering.ts
import { isDeepStrictEqual } from "node:util";

// ../../../sdk/src/asks.ts
var BACKSTOP_MS = 3e4;
var LEAST_MS = 1e3;
var LONGEST_THROW_MS = 3e5;
var decided = (q) => q.status === "True" || q.status === "False" && q.kind === "condition";
var onChecks = (reason) => {
  if (reason === "Checking" || reason === "AwaitingCondition") return "waits";
  return reason === "CheckFailed" ? "refused" : "neither";
};
var reached = (checking, ahead) => checking && ahead.every((passed2) => passed2);
var askDue = (q) => (decided(q) ? q.revisit : q.asked) && !q.calling && q.now >= q.notBefore;
var askAgainAfter = (ended) => {
  if (ended.kind === "answered") {
    if (ended.again === null) return BACKSTOP_MS;
    return ended.again >= LEAST_MS ? ended.again : LEAST_MS;
  }
  if (ended.throws === 1) return 5e3;
  if (ended.throws === 2) return 2e4;
  if (ended.throws === 3) return 6e4;
  return ended.throws === 4 ? 18e4 : LONGEST_THROW_MS;
};
var sameWord = (a, b) => (a ?? "") === (b ?? "");
var writeDue = (was, said, sameRemedies) => !(sameRemedies && was.status === said.status && sameWord(was.reason, said.reason) && sameWord(was.message, said.message) && sameWord(was.subject, said.subject) && sameWord(was.link, said.link));

// ../../../sdk/src/questions.ts
var NOTHING = { status: null, reason: null, message: null, subject: null, link: null };
var ANSWERED = { pending: null, done: "True", failed: "False" };
var conditionAsked = (run3, { name, revisit }) => run3.status.steps.flatMap((step) => {
  const checks = step.checks ?? (step.check === null ? [] : [step.check]);
  const at = checks.findIndex((check) => check.condition?.name === name);
  const condition = checks[at]?.condition;
  if (condition === void 0) return [];
  const { status, message, subject, link, try: tried } = condition;
  const stands = onChecks(step.reason);
  return [
    {
      kind: "condition",
      key: JSON.stringify(["condition", step.name, name, tried]),
      name,
      try: tried,
      asked: reached(
        stands === "waits",
        checks.slice(0, at).map((check) => check.verdict?.result === "passed")
      ),
      revisit: revisit && stands !== "neither",
      status,
      was: { status, reason: condition.reason, message, subject, link },
      remedies: condition.remedies ?? [],
      step
    }
  ];
});
var dutyAsked = (run3, { name, phase }) => {
  const duties = phase === "setup" ? run3.status.setup : run3.status.teardown?.duties;
  const duty = duties?.find((one) => one.name === name);
  if (duty?.asked === void 0) return [];
  const message = duty.asked.message ?? null;
  const status = ANSWERED[duty.state] ?? (message === null ? null : "Unknown");
  return [
    {
      kind: "duty",
      key: JSON.stringify(["duty", name, duty.asked.try]),
      name,
      try: duty.asked.try,
      asked: true,
      revisit: false,
      status,
      was: { ...NOTHING, status, message },
      remedies: [],
      step: void 0
    }
  ];
};

// ../../../sdk/src/settings.ts
var settingsFor = (asked2, served) => {
  const values = {};
  for (const [name, type] of Object.entries(asked2)) {
    const setting = served.find((one) => one.name === name);
    if (setting === void 0) return { wrong: `the factory declares no setting ${name}` };
    const value = setting.value ?? setting.default;
    if (value === null) return { wrong: `the setting ${name} has no value and no default: set it in the factory's settings` };
    if (typeof value !== type) return { wrong: `the setting ${name} is a ${typeof value}, and the program reads a ${type}` };
    values[name] = value;
  }
  return { values };
};

// ../../../sdk/src/working.ts
var UNREAD_MS = 5e3;
var REOPEN_MS = 2e3;
var messageOf = (err) => err instanceof Error ? err.message : String(err);
var callFor = async ({ said, factory, stateDirectory, api, signal, log: log2 }, about) => {
  try {
    const read = Object.keys(said.settings).length === 0 ? { values: {} } : settingsFor(said.settings, await api.settings());
    if (read.wrong === void 0)
      return { factory, settings: read.values, stateDirectory, nemia: api.nemia, log: log2, signal };
    log2(`${about}: not called: ${read.wrong}`);
  } catch (err) {
    if (!signal.aborted) log2(`${about}: not called: ${messageOf(err)}`);
  }
  return null;
};
var start = ({ atWork, failed }, work) => {
  const going = work().catch(failed).finally(() => atWork.delete(going));
  atWork.add(going);
};
var outage = ({ log: log2, signal }, what) => {
  let said = false;
  return {
    well: () => {
      said = false;
    },
    ended: (why) => {
      if (!said && !signal.aborted) log2(`${what} cannot be followed (${why}): trying again`);
      said = true;
    }
  };
};

// ../../../sdk/src/answering.ts
var BACKSTOP_MS2 = 3e4;
var sourcesOf = (conditions, duties) => {
  const unfinished = {
    selector: "status.state!=finished",
    runs: /* @__PURE__ */ new Map(),
    asked: (run3) => conditions.flatMap(
      (hook) => conditionAsked(run3, hook).map(({ step, ...asked2 }) => ({
        ...asked2,
        step,
        call: (handed, now, was) => hook.hook({ ...handed, run: now, step, try: asked2.try, was })
      }))
    )
  };
  const owed = duties.map(
    (hook) => ({
      selector: `status.owes=${hook.name}`,
      runs: /* @__PURE__ */ new Map(),
      asked: (run3) => dutyAsked(run3, hook).map((asked2) => ({
        ...asked2,
        call: (handed, now, was) => hook.hook({ ...handed, run: now, try: asked2.try, was })
      }))
    })
  );
  return [...conditions.length === 0 ? [] : [unfinished], ...owed];
};
var isEarlierTry = (err) => err instanceof NemiaError && err.code === 409;
var againOf = (answer) => answer && "again" in answer && answer.again !== void 0 ? Math.round(answer.again * 1e3) : null;
var bodyOf = (answer, tried) => {
  const { again: _again, ...said } = answer;
  return { ...said, try: tried, message: said.message ?? "" };
};
var write = async ({ api, log: log2 }, name, asking, memory, answer, about) => {
  const body = bodyOf(answer, asking.try);
  const { wrote } = memory;
  const served = wrote !== void 0 && asking.kind === "duty" && wrote.status === asking.was.status ? { ...wrote, message: asking.was.message } : asking.was;
  if (!writeDue(served, body, isDeepStrictEqual(asking.remedies, body.remedies ?? []))) return;
  if (asking.step === void 0) await api.writeDuty(name, asking.name, body);
  else await api.writeCondition(name, asking.step.name, asking.name, body);
  memory.wrote = body;
  log2(`${about}: ${body.status}${body.reason === void 0 ? "" : ` (${body.reason})`}`);
};
var ask = async (working, name, run3, asking, memory) => {
  const { clock, log: log2, signal } = working;
  const about = `${name}${asking.step === void 0 ? "" : ` ${asking.step.name}`} ${asking.name}, try ${asking.try}`;
  const rest = (ended) => {
    memory.throws = ended.kind === "threw" ? ended.throws : 0;
    memory.notBefore = clock.now() + askAgainAfter(ended);
  };
  const handed = await callFor(working, about);
  if (handed === null) {
    memory.notBefore = clock.now() + UNREAD_MS;
    return;
  }
  try {
    const answer = await asking.call(handed, run3, asking.was);
    if (answer !== void 0 && answer !== null) await write(working, name, asking, memory, answer, about);
    rest({ kind: "answered", again: againOf(answer) });
  } catch (err) {
    if (signal.aborted) return;
    if (isEarlierTry(err)) log2(`${about}: skipped: ${messageOf(err)}`);
    else log2(`${about}: ${messageOf(err)}`);
    rest(isEarlierTry(err) ? { kind: "answered", again: null } : { kind: "threw", throws: memory.throws + 1 });
  }
};
var askerOf = (working, sources) => {
  const { clock, failed, signal } = working;
  const kept = /* @__PURE__ */ new Map();
  const calling = /* @__PURE__ */ new Set();
  const wakes = /* @__PURE__ */ new Map();
  const keptOf = (run3, key) => {
    const ofRun = kept.get(run3) ?? /* @__PURE__ */ new Map();
    kept.set(run3, ofRun);
    const one = ofRun.get(key) ?? { notBefore: 0, throws: 0, wrote: void 0 };
    ofRun.set(key, one);
    return one;
  };
  const askingsOf = (name) => sources.flatMap(({ runs: runs2, asked: asked2 }) => {
    const run3 = runs2.get(name);
    return run3 === void 0 ? [] : asked2(run3).map((asking) => {
      const memory = keptOf(name, asking.key);
      const wrote = memory.wrote?.status;
      const ended = wrote === "True" || wrote === "False" && asking.kind === "condition";
      return { run: run3, asking, memory, status: ended ? wrote : asking.status };
    });
  });
  const wakeAt = (name, at) => {
    const set = wakes.get(name);
    if (set !== void 0 && set.at <= at) return;
    set?.off.abort();
    const off = new AbortController();
    wakes.set(name, { at, off });
    void clock.sleep(Math.max(0, at - clock.now()), AbortSignal.any([signal, off.signal])).then(() => {
      if (off.signal.aborted || signal.aborted) return;
      wakes.delete(name);
      look(name);
    }).catch(failed);
  };
  const look = (name) => {
    if (signal.aborted || calling.has(name)) return;
    const now = clock.now();
    const open = askingsOf(name).map((one) => ({
      ...one,
      due: (at) => askDue({ ...one.asking, status: one.status, calling: false, now: at, notBefore: one.memory.notBefore })
    })).filter(({ due }) => due(Infinity)).sort((a, b) => a.memory.notBefore - b.memory.notBefore);
    const next = open[0];
    if (next === void 0) return;
    if (!next.due(now)) return wakeAt(name, next.memory.notBefore);
    calling.add(name);
    start(working, async () => {
      await ask(working, name, next.run, next.asking, next.memory);
      calling.delete(name);
      if (!sources.some(({ runs: runs2 }) => runs2.has(name))) kept.delete(name);
      look(name);
    });
  };
  const gone = ({ runs: runs2 }, name) => {
    runs2.delete(name);
    if (calling.has(name) || sources.some((one) => one.runs.has(name))) return;
    kept.delete(name);
    wakes.get(name)?.off.abort();
    wakes.delete(name);
  };
  return { look, gone };
};
var follow = async (working, source, { look, gone }) => {
  const { api, clock, signal } = working;
  const { runs: runs2, selector } = source;
  const { well, ended } = outage(working, `the runs (${selector})`);
  let moved = /* @__PURE__ */ new Set();
  const list = async () => {
    moved = /* @__PURE__ */ new Set();
    const { items, version } = await api.runs(selector);
    const held3 = new Set(items.map((run3) => run3.metadata.name));
    for (const run3 of items) if (!moved.has(run3.metadata.name)) runs2.set(run3.metadata.name, run3);
    for (const name of runs2.keys()) if (!held3.has(name) && !moved.has(name)) gone(source, name);
    for (const name of runs2.keys()) look(name);
    return version;
  };
  const watch = async (version) => {
    for await (const { type, object } of api.watchRuns(selector, version)) {
      well();
      if (type === "BOOKMARK") continue;
      const { name } = object.metadata;
      moved.add(name);
      if (type === "DELETED") gone(source, name);
      else {
        runs2.set(name, object);
        look(name);
      }
    }
    return "the watch closed";
  };
  while (!signal.aborted) {
    try {
      const version = await list();
      const over = new AbortController();
      const watched2 = watch(version).catch(messageOf).finally(() => over.abort());
      while (!over.signal.aborted && !signal.aborted) {
        await clock.sleep(BACKSTOP_MS2, AbortSignal.any([signal, over.signal]));
        if (!over.signal.aborted && !signal.aborted) await list().catch((err) => ended(messageOf(err)));
      }
      ended(await watched2);
    } catch (err) {
      ended(messageOf(err));
    }
    await clock.sleep(REOPEN_MS, signal);
  }
};
var answering = async (working) => {
  const sources = sourcesOf(working.said.conditions, working.said.duties);
  const asker = askerOf(working, sources);
  await Promise.all(sources.map((source) => follow(working, source, asker)));
};

// ../../../sdk/src/api.ts
var REQUESTS = {
  runs: { method: "GET", path: "/api/namespaces/:namespace/runs", query: ["fieldSelector", "continue", "watch", "resourceVersion"] },
  run: { method: "GET", path: "/api/namespaces/:namespace/runs/:name", query: [] },
  step: { method: "GET", path: "/api/runs/:runId/steps/:step", query: ["include", "fields"] },
  condition: { method: "PUT", path: "/api/namespaces/:namespace/runs/:name/steps/:step/conditions/:condition", query: [] },
  duty: { method: "PUT", path: "/api/namespaces/:namespace/runs/:name/conditions/:condition", query: [] },
  exec: { method: "POST", path: "/api/namespaces/:namespace/runs/:name/exec", query: [] },
  events: { method: "GET", path: "/api/namespaces/:namespace/events", query: ["labelSelector", "limit", "watch", "resourceVersion"] },
  factory: { method: "GET", path: "/api/factories/:name", query: ["include"] }
};
var BOUND_MS = 3e4;
var codeOf = (reason) => typeof reason === "string" && /^[A-Z]/.test(reason) ? reason : "Refused";
var refusal = (what, code, said) => {
  const status = typeof said === "object" && said !== null ? said : {};
  const message = typeof status.message === "string" ? status.message : `the api answered ${code}`;
  return new NemiaError(code, codeOf(status.reason), `${what}: ${message}`);
};
var jsonOf = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return void 0;
  }
};
var blockOf = (block) => {
  const lines = block.split("\n");
  const of = (key) => lines.filter((line) => line.startsWith(`${key}:`)).map((line) => line.slice(key.length + 1).replace(/^ /, ""));
  return { event: of("event").join(""), data: of("data").join("\n") };
};
async function* blocksOf(body) {
  const decoder = new TextDecoder();
  let text = "";
  for await (const chunk of body) {
    const blocks = (text + decoder.decode(chunk, { stream: true })).replaceAll("\r\n", "\n").split("\n\n");
    text = blocks.pop() ?? "";
    for (const block of blocks) {
      const read = blockOf(block);
      if (read.data !== "") yield read;
    }
  }
}
var callsOf = ({ server, token, factory, signal }) => {
  const base = server.replace(/\/+$/, "");
  const send = async (what, method, target, body, ends) => {
    const headers = { accept: "application/json, text/event-stream", authorization: `Bearer ${token}`, "content-type": "application/json" };
    const sent = method === "GET" ? { method, headers } : { method, headers, body: JSON.stringify(body ?? {}) };
    const answered2 = await fetch(`${base}${target}`, { ...sent, signal: ends }).catch((err) => {
      throw unreached(what, err);
    });
    if (answered2.ok) return answered2;
    throw refusal(what, answered2.status, jsonOf(await answered2.text()));
  };
  const unreached = (what, err) => new NemiaError(0, "Unreachable", `${what}: the api at ${base} did not answer (${err instanceof Error ? err.message : String(err)})`, {
    cause: err
  });
  const targetOf2 = (name, params, query) => {
    const path8 = REQUESTS[name].path.replace(/:([A-Za-z]+)/g, (_all, key) => encodeURIComponent(params[key] ?? ""));
    const asked2 = new URLSearchParams(Object.entries(query).filter((one) => typeof one[1] === "string"));
    return asked2.size === 0 ? path8 : `${path8}?${asked2.toString()}`;
  };
  const request = async (method, target, body) => {
    const what = `${method} ${target}`;
    const answered2 = await send(what, method, target, body, AbortSignal.any([signal, AbortSignal.timeout(BOUND_MS)]));
    const text = await answered2.text().catch((err) => {
      throw unreached(what, err);
    });
    return text === "" ? void 0 : jsonOf(text);
  };
  const call = (name, params, query = {}, body) => request(REQUESTS[name].method, targetOf2(name, { namespace: factory, ...params }, query), body);
  async function* stream(name, params, query, body) {
    const { method } = REQUESTS[name];
    const target = targetOf2(name, { namespace: factory, ...params }, query);
    const unopened = new AbortController();
    const bound = setTimeout(() => unopened.abort(new Error("it did not open in time")), BOUND_MS);
    const ends = AbortSignal.any([signal, unopened.signal]);
    try {
      const { body: opened } = await send(`${method} ${target}`, method, target, body, ends);
      clearTimeout(bound);
      if (opened !== null) yield* blocksOf(opened);
    } catch (err) {
      throw err instanceof NemiaError ? err : unreached(`${method} ${target}`, err);
    } finally {
      clearTimeout(bound);
      unopened.abort();
    }
  }
  return { request, call, stream };
};
var apiOf = (caller) => {
  const { factory } = caller;
  const { request, call, stream } = callsOf(caller);
  async function* watch(name, query) {
    for await (const { data } of stream(name, {}, { ...query, watch: "true" })) {
      const frame = jsonOf(data);
      if (frame?.type === "ERROR") throw refusal(`the watch of the ${name} ended`, frame.object.code ?? 0, frame.object);
      if (frame !== void 0) yield frame;
    }
  }
  const step = async (run3, of) => {
    const read = await call("step", { runId: run3, step: of }, { include: "tries", fields: "*" });
    const last2 = read.tries?.at(-1);
    return { try: last2?.try ?? 0, closeout: last2?.closeout ?? null };
  };
  const exec = async (run3, command, options = {}) => {
    const printed = { stdout: "", stderr: "" };
    for await (const { event, data } of stream("exec", { name: run3 }, {}, { command, ...options })) {
      if (event === "ended") return { ...jsonOf(data), ...printed };
      const { stream: on, text } = jsonOf(data);
      printed[on] += text;
    }
    return { reason: "Lost", exitCode: null, ...printed };
  };
  return {
    /** Every run of the factory a field selector keeps, and the version they were read at. */
    runs: async (fieldSelector) => {
      const items = [];
      let version;
      let next;
      do {
        const page = await call("runs", {}, { fieldSelector, ...next === void 0 ? {} : { continue: next } });
        version ??= page.metadata.resourceVersion;
        items.push(...page.items);
        next = page.metadata.continue;
      } while (next);
      return { items, version };
    },
    /** The runs a field selector keeps, each as it changes after `version`, or all of them first where there is none. */
    watchRuns: (fieldSelector, version) => watch("runs", { fieldSelector, ...version === void 0 ? {} : { resourceVersion: version } }),
    /** The cursor the factory's events end at now. */
    eventsEnd: async () => (await call("events", {}, { limit: "1", labelSelector: "lifecycle=v1" })).metadata.resourceVersion,
    /** The factory's events a label selector keeps, each after the cursor `after`. */
    watchEvents: (labelSelector, after2) => watch("events", { labelSelector, resourceVersion: after2 }),
    /** Writes a condition of a step, for one try. */
    writeCondition: (run3, of, condition, write2) => call("condition", { name: run3, step: of, condition }, {}, write2),
    /** Answers a duty of a run, for one asking. */
    writeDuty: (run3, condition, write2) => call("duty", { name: run3, condition }, {}, write2),
    /** The settings the factory declares, each with its value. */
    settings: async () => (await call("factory", { name: factory }, { include: "settings" })).status?.settings?.settings ?? [],
    /** What a hook asks Nemia. */
    nemia: {
      run: async (name) => await call("run", { name }),
      step,
      exec,
      request: (method, path8, body) => request(method, path8, body)
    }
  };
};

// ../../../sdk/src/events.ts
var listensTo = (entry, heard) => entry.event === heard.event && (entry.workflow === null || entry.workflow === heard.workflow) && (entry.step === null || entry.step === heard.step) && entry.labels.every((label) => heard.labels.some((one) => one.key === label.key && one.value === label.value));
var handsOver = (cursor, settled2, held3) => !settled2.includes(cursor) && !held3.includes(cursor);
var nextOf = (run3) => run3.some((one) => one === "calling") ? -1 : run3.findIndex((one) => one === "ready");
var triedAgainAfter = (tries) => {
  if (tries >= 4) return null;
  if (tries === 1) return 1e3;
  return tries === 2 ? 1e4 : 6e4;
};
var passed = (settled2) => {
  const first = settled2.findIndex((one) => !one);
  return first < 0 ? settled2.length : first;
};
var startOf2 = (kept, expired) => {
  if (kept.kind === "none") return { from: "now", skippedSince: null };
  return kept.kind === "kept" && !expired ? { from: "place" } : { from: "now", skippedSince: kept.since };
};

// ../../../sdk/src/place.ts
import fs8 from "node:fs";
import path6 from "node:path";
var RECENT = 1e3;
var isPlace = (value) => {
  const place2 = value;
  return typeof place2?.after === "string" && typeof place2.at === "string" && Array.isArray(place2.settled);
};
var placeIn = (dir) => {
  const file = path6.join(dir, "events.json");
  let after2;
  let before = [];
  let arrived = [];
  let recent = [];
  let written = "";
  const save = () => {
    if (after2 === void 0) return;
    const settled2 = [...before, ...arrived.filter((one) => one.settled && !one.mark).map((one) => one.cursor)];
    const says = JSON.stringify({ after: after2, settled: settled2 });
    if (says === written) return;
    fs8.writeFileSync(`${file}.new`, JSON.stringify({ after: after2, settled: settled2, at: (/* @__PURE__ */ new Date()).toISOString() }));
    fs8.renameSync(`${file}.new`, file);
    written = says;
  };
  const move = () => {
    const count = passed(arrived.map((one) => one.settled));
    after2 = arrived[count - 1]?.cursor ?? after2;
    recent = [...recent, ...arrived.slice(0, count).map((one) => one.cursor)].slice(-RECENT);
    arrived = arrived.slice(count);
    save();
  };
  const mark = (cursor) => {
    before = [];
    if (arrived.at(-1)?.mark === true) arrived.pop();
    arrived.push({ cursor, mark: true, settled: true });
    move();
  };
  return {
    /** The place the file holds, read as the program starts: its cursor, and what it is to `startOf`. */
    read: () => {
      if (!fs8.existsSync(file)) return { kept: { kind: "none" }, after: "" };
      try {
        const place2 = JSON.parse(fs8.readFileSync(file, "utf8"));
        if (isPlace(place2)) {
          after2 = place2.after;
          before = place2.settled;
          return { kept: { kind: "kept", since: place2.at }, after: after2 };
        }
      } catch {
        before = [];
      }
      return { kept: { kind: "unread", since: fs8.statSync(file).mtime.toISOString() }, after: "" };
    },
    /** The arrival of an event that is handed over, which `settle` is given; null for a repeat, which is not. */
    takes: (cursor) => {
      const known = arrived.some((one) => one.cursor === cursor);
      const held3 = arrived.filter((one) => !one.settled).map((one) => one.cursor);
      const settled2 = arrived.filter((one) => one.settled).map((one) => one.cursor);
      const fresh = handsOver(cursor, [...recent, ...before, ...settled2], held3);
      if (known || recent.includes(cursor)) return null;
      before = before.filter((one) => one !== cursor);
      const arrival = { cursor, mark: false, settled: !fresh };
      arrived.push(arrival);
      if (fresh) return arrival;
      move();
      return null;
    },
    /** Every hook of the event ended or was dropped, or none listens to it. */
    settle: (arrival) => {
      arrival.settled = true;
      move();
    },
    /** Every event up to the cursor was sent. */
    mark,
    /** The program starts from the cursor, and forgets what came before: a feed made again gives the same cursors to other events. */
    startFrom: (cursor) => {
      recent = [];
      arrived = [];
      mark(cursor);
    },
    /** How many events are not settled. */
    unsettled: () => arrived.filter((one) => !one.settled).length
  };
};

// ../../../sdk/src/hearing.ts
var MOST_UNSETTLED = 1e3;
var labelsOf = (labels) => Object.entries(labels).map(([key, value]) => ({ key, value }));
var entryOf = ({ event, narrowed: { workflow, step, labels } }) => ({ event, workflow: workflow ?? null, step: step ?? null, labels: labelsOf(labels ?? {}) });
var eventOf = ({ metadata, reason, message, involved, ...served }) => {
  const { labels = {}, name: id, creationTimestamp: at } = metadata;
  const { run: run3 = involved.name, workflow, step } = labels;
  return {
    id,
    name: reason,
    at,
    run: run3,
    message,
    labels,
    ...workflow === void 0 ? {} : { workflow },
    ...step === void 0 ? {} : { step },
    ...served.try === void 0 ? {} : { try: served.try }
  };
};
var isExpired = (err) => err instanceof NemiaError && (err.code === 410 || err.code === 400);
var handerOf = (working, place2) => {
  const { said, clock, failed, log: log2, signal } = working;
  const runs2 = /* @__PURE__ */ new Map();
  const hooks2 = said.events.map((hook) => ({ entry: entryOf(hook), hook: hook.hook }));
  let freed = () => {
  };
  const settled2 = (arrival) => {
    place2.settle(arrival);
    freed();
  };
  const done = (handing) => {
    const { event, owed } = handing;
    const { run: run3 } = event;
    const left = (runs2.get(run3) ?? []).filter((one) => one !== handing);
    if (left.length === 0) runs2.delete(run3);
    else runs2.set(run3, left);
    owed.hooks -= 1;
    if (owed.hooks === 0) settled2(owed.arrival);
  };
  const pause = (handing, ms) => {
    handing.standing = "pausing";
    void clock.sleep(ms, signal).then(() => {
      handing.standing = "ready";
      look(handing.event.run);
    }).catch(failed);
  };
  const hand = async (handing) => {
    const { event, hook } = handing;
    const about = `${event.name} of ${event.run}${event.step === void 0 ? "" : ` ${event.step}`}`;
    const handed = await callFor(working, about);
    if (handed === null) return pause(handing, UNREAD_MS);
    try {
      await hook({ ...handed, event });
    } catch (err) {
      if (signal.aborted) return void 0;
      handing.tries += 1;
      const again = triedAgainAfter(handing.tries);
      log2(`${about}: ${messageOf(err)}: ${again === null ? `dropped after ${handing.tries} tries` : `tried again in ${again / 1e3} s`}`);
      if (again !== null) return pause(handing, again);
    }
    return void done(handing);
  };
  const look = (run3) => {
    if (signal.aborted) return;
    const handings = runs2.get(run3) ?? [];
    const next = handings[nextOf(handings.map(({ standing }) => standing))];
    if (next === void 0) return;
    next.standing = "calling";
    start(working, async () => {
      await hand(next);
      look(run3);
    });
  };
  const take = (served) => {
    const event = eventOf(served);
    const arrival = place2.takes(event.id);
    if (arrival === null) return;
    const heard = { event: event.name, workflow: event.workflow ?? null, step: event.step ?? null, labels: labelsOf(event.labels) };
    const listening = hooks2.filter(({ entry }) => listensTo(entry, heard));
    if (listening.length === 0) return settled2(arrival);
    const owed = { arrival, hooks: listening.length };
    const handings = listening.map(({ hook }) => ({ event, owed, hook, standing: "ready", tries: 0 }));
    runs2.set(event.run, [...runs2.get(event.run) ?? [], ...handings]);
    look(event.run);
  };
  const room = async () => {
    while (place2.unsettled() >= MOST_UNSETTLED && !signal.aborted)
      await new Promise((resolve) => {
        freed = resolve;
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
  };
  return { take, room };
};
var hearing = async (working) => {
  const { said, stateDirectory, api, clock, log: log2, signal } = working;
  const place2 = placeIn(stateDirectory);
  const { take, room } = handerOf(working, place2);
  const selector = `lifecycle=v1,reason in (${[...new Set(said.events.map(({ event }) => event))].join(",")})`;
  const { well, ended } = outage(working, "the events");
  const begun = async (kept2, after3, expired2) => {
    const from = startOf2(kept2, expired2);
    if (from.from === "place") return after3;
    const end = await api.eventsEnd() ?? "";
    if (from.skippedSince !== null)
      log2(`the place kept in the events is lost: those from ${from.skippedSince} to ${(/* @__PURE__ */ new Date()).toISOString()} were skipped`);
    place2.startFrom(end);
    return end;
  };
  const { kept, after: after2 } = place2.read();
  let last2 = after2;
  let started = kept.kind === "kept";
  let expired = false;
  let since = kept;
  while (!signal.aborted) {
    try {
      if (!started || expired) last2 = await begun(since, last2, expired);
      started = true;
      expired = false;
      for await (const { type, object } of api.watchEvents(selector, last2)) {
        well();
        if (type === "BOOKMARK") place2.mark(object.metadata.resourceVersion);
        else if (type === "ADDED") take(object);
        last2 = object.metadata.resourceVersion ?? last2;
        since = { kind: "kept", since: (/* @__PURE__ */ new Date()).toISOString() };
        await room();
      }
      ended("the watch closed");
    } catch (err) {
      expired = started && isExpired(err);
      if (!expired) ended(messageOf(err));
    }
    await clock.sleep(REOPEN_MS, signal);
  }
};

// ../../../sdk/src/serving.ts
var BACKSTOP_MS3 = 2e3;
var LINE_MOST = 6e4;
var servingDue = (named2, atWork) => ({
  start: named2.filter((factory) => !atWork.some((one) => one.factory === factory)),
  leave: atWork.filter((one) => !one.leaving && !named2.includes(one.factory)).map((one) => one.factory)
});
var aboutFactory = (log2, factory) => (message) => {
  for (const line of message.split("\n"))
    for (let at = 0; at === 0 || at < line.length; at += LINE_MOST) log2(`[factory/${factory}] ${line.slice(at, at + LINE_MOST)}`);
};
var settled = async (atWork) => {
  while (atWork.size > 0) await Promise.allSettled(atWork);
};
var attached = (running, factory, log2) => {
  const { name, stateDirectory } = factory;
  const left = new AbortController();
  const signal = AbortSignal.any([running.signal, left.signal]);
  const { said, server, token, clock } = running;
  const once = async () => {
    const broken = new AbortController();
    const until = AbortSignal.any([signal, broken.signal]);
    const failed = (err) => {
      if (!until.aborted) log2(`${said.name} failed: ${messageOf(err)}: it starts again`);
      broken.abort();
    };
    const api = apiOf({ server, factory: name, token, signal: until });
    const working = { said, factory: name, stateDirectory, api, clock, log: log2, failed, signal: until, atWork: /* @__PURE__ */ new Set() };
    await Promise.all([
      ...said.conditions.length + said.duties.length === 0 ? [] : [answering(working).catch(failed)],
      ...said.events.length === 0 ? [] : [hearing(working).catch(failed)]
    ]);
    await settled(working.atWork);
  };
  const served = async () => {
    while (!signal.aborted) {
      await once();
      await clock.sleep(REOPEN_MS, signal);
    }
  };
  return { ended: served(), leave: () => left.abort() };
};
var writtenWhole = (file, text) => {
  if (fs9.existsSync(file) && fs9.readFileSync(file, "utf8") === text) return;
  const hidden = path7.join(path7.dirname(file), `.${path7.basename(file)}.${process.pid}`);
  fs9.writeFileSync(hidden, text);
  fs9.renameSync(hidden, file);
};
var watched = (dir, signal, wake) => {
  try {
    fs9.watch(dir, { signal }, wake).on("error", () => {
    });
  } catch {
    return;
  }
};
var servingShared = async (running, dir) => {
  const { clock, log: log2, signal } = running;
  const atWork = /* @__PURE__ */ new Map();
  const ends = /* @__PURE__ */ new Set();
  let observedGeneration = 0;
  let wake = () => {
  };
  let unread;
  const say = () => {
    const serving = { observedGeneration, factories: [...atWork.keys()] };
    writtenWhole(path7.join(dir, "serving.json"), `${JSON.stringify(serving)}
`);
  };
  const begin = (factory) => {
    const { ended, leave } = attached(running, factory, aboutFactory(log2, factory.name));
    atWork.set(factory.name, { leaving: false, leave });
    const end = ended.then(() => {
      ends.delete(end);
      atWork.delete(factory.name);
      wake();
    });
    ends.add(end);
  };
  const pass = () => {
    const told = JSON.parse(fs9.readFileSync(path7.join(dir, "factories.json"), "utf8"));
    const due = servingDue(
      told.factories.map(({ name }) => name),
      [...atWork].map(([factory, { leaving }]) => ({ factory, leaving }))
    );
    for (const [name, one] of atWork)
      if (due.leave.includes(name)) {
        one.leaving = true;
        one.leave();
      }
    observedGeneration = told.generation;
    const starting = told.factories.filter(({ name }) => due.start.includes(name));
    for (const { name } of starting) atWork.set(name, { leaving: false, leave: () => {
    } });
    try {
      say();
    } catch (err) {
      for (const { name } of starting) atWork.delete(name);
      throw err;
    }
    for (const factory of starting) begin(factory);
  };
  watched(dir, signal, () => wake());
  while (!signal.aborted) {
    const woken = new AbortController();
    wake = () => woken.abort();
    try {
      pass();
      unread = void 0;
    } catch (err) {
      const why = messageOf(err);
      if (why !== unread) log2(`the factories to serve could not be read (${why}): trying again`);
      unread = why;
    }
    await clock.sleep(BACKSTOP_MS3, AbortSignal.any([signal, woken.signal]));
  }
  await Promise.all(ends);
};

// ../../../sdk/src/run.ts
var STOP_MS = 5e3;
var GIVEN = { NEMIA_SERVER: "the api's address", WF_SESSION_TOKEN: "the program's token" };
var ONE = { WF_FACTORY: "the factory's name", STATE_DIRECTORY: "the program's state folder" };
var log = (line) => void process.stderr.write(`${line}
`);
var lacking = (names) => Object.entries(names).filter(([name]) => !process.env[name]?.trim()).map(([name, what]) => `${name} (${what})`);
var serve = async (said) => {
  const { NEMIA_SERVER: server = "", WF_SESSION_TOKEN: token = "", RUNTIME_DIRECTORY: dir = "" } = process.env;
  const missing = lacking(dir.trim() === "" ? { ...GIVEN, ...ONE } : GIVEN);
  if (missing.length > 0) {
    log(
      `${said.name}: not started: no ${missing.join(", ")}. Nemia sets each for a program of a factory: declare the program in a template or an add-on, and start it with the factory`
    );
    return 1;
  }
  const stopped = new AbortController();
  for (const signal2 of ["SIGTERM", "SIGINT"]) process.once(signal2, () => stopped.abort());
  const { signal } = stopped;
  const running = { said, server, token, clock: CLOCK, log, signal };
  const { WF_FACTORY: name = "", STATE_DIRECTORY: stateDirectory = "" } = process.env;
  const ended = dir.trim() === "" ? attached(running, { name, stateDirectory }, log).ended : servingShared(running, dir);
  const late = new Promise((resolve) => signal.addEventListener("abort", resolve, { once: true })).then(
    () => CLOCK.sleep(STOP_MS, new AbortController().signal)
  );
  await Promise.race([ended, late]);
  return 0;
};
var run2 = async (program2) => {
  const said = saidOf(program2);
  if (said === void 0) {
    log("the file exports no program as its default: end it with `export default <the program>`");
    process.exit(1);
  }
  if (process.argv.includes("--describe")) {
    process.stdout.write(`${JSON.stringify({ document: declarationOf(said), settings: said.settings })}
`);
    return;
  }
  process.exit(await serve(said));
};

// nemia-program.js
await run2(land_default);
