import { createRequire as nemiaRequire } from 'node:module';
const require = nemiaRequire(import.meta.url);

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

// ../landing/unfinished.ts
var unfinishedOf = ({ factory, nemia }) => async () => {
  const items = [];
  for (let next = ""; next !== void 0; ) {
    const asked2 = new URLSearchParams({ fieldSelector: "status.state!=finished", ...next === "" ? {} : { continue: next } });
    const page = await nemia.request("GET", `/api/namespaces/${encodeURIComponent(factory)}/runs?${asked2.toString()}`);
    items.push(...page.items);
    next = page.metadata?.continue || void 0;
  }
  return items;
};

// ../landing/served.ts
var servedOf = (run3) => run3;
var SENT_BACK = "SentBack";
var checksOf = (step) => step.checks ?? (step.check ? [step.check] : []);
var waitOn = (step, name) => checksOf(step).find((c) => c.condition?.name === name);
var decidedIn = (was) => was?.status === "True" || was?.status === "False";
var workOf = (r, placed) => r.status.steps.find((s) => (!placed || s.workspace !== null) && s.branch?.startsWith(`wf/${r.metadata.name}/`));
var branchOf = (r) => workOf(r, false)?.branch ?? void 0;
var folderOf = (r) => workOf(r, true)?.workspace ?? r.spec.repo ?? void 0;
var landStepOf = (r) => r.status.steps.find((s) => waitOn(s, "landed") !== void 0)?.name ?? "land";
var FREES_SLOT = [SENT_BACK, "AwaitingFiles", "Behind"];
var freesSlot = (said) => decidedIn(said) || said?.status === "Unknown" && FREES_SLOT.includes(said.reason ?? "");
var takesSlot = (step) => {
  const turn = waitOn(step, "turn")?.condition;
  return turn?.status === "True" && turn.reason !== "Parallel";
};
var landingOf = (r) => r.status.steps.find((s) => s.status === "checking" && waitOn(s, "landed") !== void 0 && !decidedIn(waitOn(s, "landed")?.condition));
var holds = (r) => {
  const step = landingOf(r);
  return step !== void 0 && takesSlot(step) && !freesSlot(waitOn(step, "landed")?.condition);
};
var ageOf = (r) => `${r.status.startedAt ?? "~"} ${r.metadata.name}`;

// ../landing/slot.ts
var slotOf = (asker, holders, line) => {
  const other = holders.find((one) => one !== asker);
  if (other !== void 0) return other;
  if (holders.length > 0) return null;
  const first = line.at(0);
  return first === void 0 || first === asker ? null : first;
};
var LINE_MS = 6e4;
var slotAmong = (unfinished, now = Date.now) => {
  const given2 = /* @__PURE__ */ new Map();
  const asked2 = /* @__PURE__ */ new Map();
  let reading;
  const read2 = () => reading ??= unfinished().finally(() => {
    reading = void 0;
  });
  const settled3 = (runs2) => {
    const named3 = new Map(runs2.map((one) => [one.metadata.name, one]));
    for (const [name, tried2] of given2) {
      const run3 = named3.get(name);
      if (run3 === void 0 || landingOf(run3)?.current?.try !== tried2 || holds(run3)) given2.delete(name);
    }
    for (const [name, { at }] of asked2) if (now() - at > LINE_MS || !named3.has(name)) asked2.delete(name);
  };
  const behind = async (run3) => {
    const { name } = run3.metadata;
    const runs2 = await read2();
    settled3(runs2);
    const holders = [...runs2.filter(holds).map((one) => one.metadata.name), ...given2.keys()];
    const line = [...new Map(asked2).set(name, { age: ageOf(run3), at: now() })].sort(([, a], [, b]) => a.age < b.age ? -1 : 1).map(([one]) => one);
    return slotOf(name, holders, line);
  };
  return {
    take: async (run3) => {
      const { name } = run3.metadata;
      asked2.set(name, { age: ageOf(run3), at: now() });
      const other = await behind(run3);
      if (other === null) {
        asked2.delete(name);
        given2.set(name, landingOf(run3)?.current?.try ?? 0);
      }
      return other;
    },
    look: behind,
    release: (name) => void given2.delete(name)
  };
};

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
var inFolder = (cwd, work) => within({ ...here(), cwd }, work);
var toItsEnd = (work) => within({ ...here(), signal: new AbortController().signal }, work);

// ../landing/links.ts
import fs3 from "node:fs";
import path3 from "node:path";

// ../landing/strays.ts
import fs2 from "node:fs";
import path2 from "node:path";
var LINK = "a link";
var unlessGone = (read2) => {
  try {
    return read2();
  } catch (err) {
    if (err.code === "ENOENT") return void 0;
    throw err;
  }
};
function targetOf(file) {
  if (!fs2.statSync(file, { throwIfNoEntry: false })?.isFile()) return void 0;
  const named3 = /^ref:\s*(.*?)\s*$/m.exec(unlessGone(() => fs2.readFileSync(file, "utf8")) ?? "")?.[1];
  return named3 === void 0 ? void 0 : path2.posix.normalize(named3).replace(/^refs\/heads\//i, "refs/heads/");
}
function* filesUnder(dir, but) {
  for (const entry of unlessGone(() => fs2.readdirSync(dir, { withFileTypes: true })) ?? []) {
    const at = path2.join(dir, entry.name);
    if (at === but) continue;
    if (entry.isDirectory()) yield* filesUnder(at, but);
    else yield at;
  }
}
var isLink = (at) => fs2.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
function linkOn(root, file) {
  for (let at = file; at !== root && path2.dirname(at) !== at; at = path2.dirname(at)) if (isLink(at)) return at;
  return void 0;
}
function strayRemote(shared) {
  const refs = path2.join(shared, "refs");
  for (const file of filesUnder(refs, path2.join(refs, "heads"))) {
    const to = targetOf(file);
    if (to !== void 0 && (to.startsWith("refs/heads/") || !to.startsWith("refs/"))) return { file, to };
  }
  return void 0;
}
function strayBranch(shared, branch) {
  const file = path2.join(shared, "refs", "heads", branch);
  const link = linkOn(shared, file);
  if (link) return { file: link, to: LINK };
  const to = targetOf(file);
  return to === void 0 ? void 0 : { file, to };
}
function strayHead(own, branch) {
  const file = path2.join(own, "HEAD");
  const to = isLink(file) ? LINK : targetOf(file) ?? "a commit and no branch";
  return to === `refs/heads/${branch}` ? void 0 : { file, to };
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
var folderOf2 = (ref) => ref.startsWith("refs/") && !/^refs\/(?:bisect|rewritten|worktree)\//.test(ref) ? "shared" : "own";
function leadsOf(kept) {
  const leads = [];
  for (let at = path3.join(kept.own, "HEAD"); leads.length < MOST_LEADS; ) {
    const target = targetOf(at);
    if (target === void 0) break;
    leads.push(target);
    at = path3.join(kept[folderOf2(target)], target);
  }
  return leads;
}
function linkOnTheWay(kept, leads) {
  for (const ref of leads) {
    const root = kept[folderOf2(ref)];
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
var LINK2 = /^(?=.{1,2048}$)https?:\/\/\S+$/;
var given = (value) => ({ value });
var rechecked = ({ id, step }) => ({ command: "retry", args: { runId: given(id), step: given(step), mode: given("recheck") } });
var recheck = (at, name = "Check again") => ({ name, acts: [rechecked(at)] });
function relabel(at, labels) {
  const taken = [...new Set(labels)];
  const said = taken.length === 1 ? given(taken) : { choice: taken };
  const label = { command: "label", args: { resource: given(`runs/${at.id}`), labels: said, overwrite: given(true) } };
  return [{ name: "Label the run and check again", acts: [label, rechecked(at)] }];
}
function mended(at, { name, hint, once, link }) {
  const done = link !== void 0 && LINK2.test(link) ? { name, hint, link } : { name, hint };
  const next = once === void 0 ? { name: "End the run", acts: [{ command: "cancel", args: { runId: given(at.id) } }] } : recheck(at, `Check again once ${once}`);
  return [done, next];
}
function sendBack(at, words) {
  const base2 = { runId: given(at.id), base: given(true) };
  const back = { command: "refresh", args: words ? { ...base2, message: { open: "what to fix" } } : base2 };
  return [{ name: "Send the work back", acts: [back] }, recheck(at, "Check again once it is mended")];
}
function askAgain(at) {
  const asked2 = { command: "retry", args: { runId: given(at.id), step: given(at.step), message: { open: "the conflict" } } };
  return [{ name: "Ask for the merge once more", acts: [asked2] }, recheck(at, "Check again once the base is merged")];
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
  commandFailed: (setting, see, bare2 = false) => ({
    name: "Fix what the command names",
    hint: `Fix the factory's setting \`${setting}\`, or what it reads on the branch and the base.` + (see ? ` To see it fail, run it in ${see.at} after \`git merge --no-ff --no-commit origin/${see.onto}\`.` : "") + (bare2 ? " Where it needs a dependency the base added, set `landingInstall`." : ""),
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
var holds2 = (folder, file) => file === folder || file.startsWith(`${folder}/`);
function granted(kept, trees, state) {
  const { shared, top } = kept;
  const real = (files) => files.flatMap((file) => file && fs4.existsSync(file) ? [fs4.realpathSync(file)] : []);
  const reads = real([path4.join(shared, "config"), path4.join(shared, "hooks")]);
  const writes = real([shared, path4.join(shared, "objects"), top, trees, state]).filter((file) => !reads.includes(file));
  return [.../* @__PURE__ */ new Set([...writes, ...reads])].sort().map((file) => ({ file, read: reads.includes(file) }));
}
var quoted2 = (file) => `"${file.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
var profileOf = (paths) => {
  const around = paths.filter((it) => !it.read && paths.some((one) => one.read && holds2(it.file, one.file)));
  return [
    "(version 1)",
    "(allow default)",
    "(deny file-write*)",
    '(allow file-write* (literal "/dev/null") (literal "/dev/tty") (subpath "/dev/fd"))',
    ...paths.map(({ file, read: read2 }) => `(${read2 ? "deny" : "allow"} file-write* (subpath ${quoted2(file)}))`),
    ...around.map(({ file }) => `(deny file-write-unlink (literal ${quoted2(file)}))`)
  ].join("\n");
};
async function startOf(args, cwd, worksIn, kept, state) {
  const bare2 = { cmd: "git", args, walled: false };
  if (READING.includes(commandOf(args))) return bare2;
  const program2 = await wallProgram();
  if (program2 === void 0) return bare2;
  const paths = granted(kept ?? { shared: worksIn, own: worksIn, top: null }, treesOf(worksIn, args), state);
  if (process.platform === "darwin") return { cmd: program2, args: ["-p", profileOf(paths), "git", ...args], walled: true };
  const binds = paths.flatMap(({ file, read: read2 }) => [read2 ? "--ro-bind" : "--bind", file, file]);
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
  const named3 = /^gitdir: (.+)$/m.exec(fs5.readFileSync(at, "utf8"))?.[1];
  if (named3 === void 0) return void 0;
  const own = path5.resolve(dir, named3);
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
var sharedOf = (cwd) => keptFor(cwd)?.shared;
var topOf = (cwd) => {
  const kept = keptFor(cwd);
  return kept?.top ?? kept?.shared ?? cwd;
};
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
async function refuseLinked(cwd, args) {
  const kept = keptFor(cwd);
  if (kept) await refuseLinkedIn(kept, args);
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
  const ends2 = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
  let killed;
  const stop = (why) => {
    failed ??= why;
    if (killed !== void 0) return;
    killed = setTimeout(() => signalled(child.pid, "SIGKILL"), STOP_GRACE_MS);
    signalled(child.pid, "SIGTERM");
  };
  const ended2 = () => stop(ends2.reason);
  const said = { stdout: [], stderr: [] };
  let bytes = 0;
  let failed;
  for (const name of ["stdout", "stderr"])
    child[name].on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes <= OUTPUT_BYTES) return void said[name].push(chunk);
      stop(new Error(`it printed more than ${OUTPUT_BYTES / 1024 / 1024} MiB`));
    });
  if (ends2.aborted) ended2();
  else ends2.addEventListener("abort", ended2, { once: true });
  child.on("error", (err) => failed ??= err);
  child.on("close", (code) => {
    ends2.removeEventListener("abort", ended2);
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
  let ended2 = await startedIn(START_SECONDS);
  if (ended2.reason === "NotAdmitted") {
    await room.held?.(ended2.message ?? "waits for room on the machine");
    ended2 = await startedIn(HELD_SECONDS);
  }
  const said = ended2.message ?? `it ended ${ended2.reason}`;
  if (ended2.reason === "NotAdmitted") throw new Unread(why(said));
  if (ended2.reason !== "Exited" && ended2.reason !== "DeadlineExceeded") throw new NotRun(why(said));
  const status = ended2.reason === "Exited" ? ended2.exitCode : null;
  return { status, out: ended2.stdout, err: ended2.stderr.trim(), missing: false };
}
async function git(what, ...args) {
  const ran = await run("git", args);
  if (ran.status !== 0) throw new Refusal(`cannot tell ${what}, since \`git ${args.join(" ")}\` failed: ${ran.err}`);
  return ran.out.trim();
}
function refuseStray(stray, act, mend) {
  if (stray === void 0) return;
  throw new Refusal(
    `${act}: ${stray.file} leads to ${stray.to}, and git would write there in its place. A session may have left it.`,
    mend(stray)
  );
}
var refuseStrayRemote = (cwd, act) => {
  const shared = sharedOf(cwd);
  if (shared !== void 0) refuseStray(strayRemote(shared), act, ({ file }) => MENDS.stray(file));
};
function seconds(name, fallback) {
  const said = Number(process.env[name]);
  return Number.isFinite(said) && said >= 0 ? said : fallback;
}
var noGh = (act) => ({ why: `no \`gh\` on the PATH, and ${act} is GitHub's CLI's`, mend: MENDS.noGh() });
async function unauthed(act, cwd) {
  const status = await run("gh", ["auth", "status"], cwd);
  if (status.missing) return noGh(act);
  if (status.status === 0) return void 0;
  return { why: `\`gh\` is not signed in here. It said: ${status.err}`, mend: MENDS.signedOut() };
}
async function base(of, ask2) {
  const said = await ask2("repo", "view", "--json", "defaultBranchRef");
  let name;
  try {
    name = JSON.parse(said).defaultBranchRef?.name;
  } catch {
    name = void 0;
  }
  if (!name) throw new Refusal(`\`gh repo view --json defaultBranchRef\` named no default branch: the base of ${of} is unknown`);
  return name;
}

// ../landing/hook.ts
import fs6 from "node:fs";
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
  const { factory, stateDirectory, nemia, signal, log: log2, step, try: tried2, was } = call;
  if (was.status === "Unknown" && was.reason === SENT_BACK) return void 0;
  const served = servedOf(call.run);
  const id = served.metadata.name;
  const path10 = ["namespaces", factory, "runs", id, "steps", step.name, "conditions", name].map(encodeURIComponent).join("/");
  const put = (said) => nemia.request("PUT", `/api/${path10}`, { ...said, try: tried2 });
  let told2 = false;
  const held3 = async (message) => {
    try {
      await put({ status: "Unknown", reason: "AwaitingRoom", message });
    } catch (err) {
      throw new Unread(
        `that a command waits for the machine's room could not be written: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    told2 = true;
  };
  try {
    const cwd = folder(served);
    if (!cwd || !fs6.existsSync(cwd)) throw new Unread(`the folder ${cwd ?? "(none)"} to read the repository in does not exist`);
    const said = await within(
      { cwd, signal, nemia, factory, stateDirectory, log: log2 },
      () => judge({ served, step: step.name, tried: tried2, was, held: held3 })
    );
    if (told2 && said !== void 0 && saysAs(was, said)) await put(said);
    return said;
  } catch (err) {
    if (!(err instanceof Refusal) && !(err instanceof NemiaError)) throw err;
    log2(`${id} ${step.name} ${name}: ${err.message}`);
    return void 0;
  }
};

// ../landing/aside.ts
import fs7 from "node:fs";
import path6 from "node:path";
var NAMED = "aside-";
var LEFT_MS = 24 * 60 * 60 * 1e3;
var ORIGINS = ["config", "--list", "--show-origin", "--name-only", "-z"];
var filesOf = (listed2, cwd) => [
  ...new Set(
    listed2.split("\0").filter((entry) => entry.startsWith("file:")).map((entry) => path6.resolve(cwd, entry.slice("file:".length)))
  )
];
var quoted3 = (file) => `"${file.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
function swept(folder) {
  for (const name of fs7.readdirSync(folder)) {
    const at = path6.join(folder, name);
    const made = name.startsWith(NAMED) ? fs7.statSync(at, { throwIfNoEntry: false })?.mtimeMs : void 0;
    if (made !== void 0 && Date.now() - made > LEFT_MS) fs7.rmSync(at, { recursive: true, force: true });
  }
}
var ASIDE_CONFIG = `[core]
	bare = true
[uploadpack]
	allowFilter = true
	allowAnySHA1InWant = true
[gc]
	auto = 0
[maintenance]
	auto = false
`;
async function madeAside(top, shared, at) {
  const format = (await run("git", ["rev-parse", "--show-object-format"], top)).out.trim();
  const init = ["init", "--quiet", "--bare", "--template=", ...format ? [`--object-format=${format}`] : [], at];
  const made = await run("git", init, at, at);
  if (made.status !== 0) return made;
  fs7.mkdirSync(path6.join(at, "objects", "info"), { recursive: true });
  fs7.writeFileSync(path6.join(at, "objects", "info", "alternates"), `${path6.join(shared, "objects")}
`);
  const shallow = path6.join(shared, "shallow");
  if (fs7.existsSync(shallow)) fs7.copyFileSync(shallow, path6.join(at, "shallow"));
  const config = path6.join(at, "config");
  const there = await run("git", ORIGINS, top);
  if (there.status !== 0) return there;
  let here2 = await run("git", ORIGINS, top, at);
  for (const file of filesOf(there.out, top)) {
    if (here2.status !== 0) return here2;
    if (filesOf(here2.out, top).includes(file)) continue;
    fs7.appendFileSync(config, `[include]
	path = ${quoted3(file)}
`);
    here2 = await run("git", ORIGINS, top, at);
  }
  fs7.appendFileSync(config, ASIDE_CONFIG);
  return void 0;
}
async function inAside(cwd, shared, work) {
  const folder = stateFolder();
  swept(folder);
  const at = fs7.realpathSync(fs7.mkdtempSync(path6.join(folder, NAMED)));
  const top = topOf(cwd);
  try {
    const ran = await madeAside(top, shared, at) ?? await work(at, top);
    return { ...ran, err: ran.err.replaceAll(at, "the remote") };
  } finally {
    fs7.rmSync(at, { recursive: true, force: true });
  }
}
var ontoItself = (refspec) => {
  if (refspec.startsWith("^")) return refspec;
  const [source = ""] = refspec.replace(/^\+/, "").split(":");
  return `+${source}:${source}`;
};
var starOf = (pattern, ref) => {
  const [before = "", after2] = pattern.split("*");
  if (after2 === void 0) return ref === pattern ? "" : void 0;
  const isLong = ref.length >= before.length + after2.length;
  return isLong && ref.startsWith(before) && ref.endsWith(after2) ? ref.slice(before.length, ref.length - after2.length) : void 0;
};
var isRead = (refspecs, has, here2) => {
  const left = refspecs.filter((spec) => spec.startsWith("^")).map((spec) => spec.slice(1));
  const asked2 = refspecs.filter((spec) => !spec.startsWith("^")).map((spec) => spec.replace(/^\+/, "").split(":"));
  return asked2.length > 0 && asked2.every(([from = "", to = ""]) => {
    const named3 = has.filter(([ref]) => starOf(from, ref) !== void 0 && left.every((pattern) => starOf(pattern, ref) === void 0));
    const isKnown = from.startsWith("refs/") && to.startsWith("refs/") && (from.includes("*") || named3.length > 0);
    return isKnown && named3.every(([ref, at]) => here2.get(to.replace("*", () => starOf(from, ref) ?? "")) === at);
  });
};
async function isCurrent(cwd, says, { refspecs, tags }) {
  const listed2 = await run("git", ["for-each-ref", "--format=%(refname)%09%(objectname)"], cwd);
  if (listed2.status !== 0) return false;
  const here2 = new Map(listed2.out.split("\n").map((line) => line.split("	")));
  const has = says.split("\n").filter(Boolean).map((line) => line.split("	").reverse());
  const refs = has.filter(([ref]) => !ref.endsWith("^{}"));
  if (!isRead(refspecs, refs, here2)) return false;
  const missing = has.filter(([ref]) => ref.startsWith("refs/tags/") && !here2.has(ref.replace(/\^\{\}$/, "")));
  if (missing.length === 0 || tags === "--no-tags") return true;
  if (tags === "--tags") return false;
  const commits = missing.map(([, at]) => at);
  const found = await run("git", ["rev-list", "--no-walk", "--ignore-missing", "--missing=allow-any", ...commits], cwd);
  return found.status === 0 && found.out.trim() === "";
}
async function fetchedAside(cwd, shared) {
  await refuseLinked(cwd, ["fetch"]);
  const config = async (key) => (await run("git", ["config", "--get-all", `remote.origin.${key}`], cwd)).out.split("\n").filter(Boolean);
  const [refspecs, [address = "origin"], tagOpt] = [await config("fetch"), await config("url"), await config("tagOpt")];
  const says = await run("git", ["ls-remote", "--quiet", "origin"], cwd);
  if (says.status !== 0 || await isCurrent(cwd, says.out, { refspecs, tags: tagOpt.at(-1) ?? "" })) return { ...says, out: "" };
  return await inAside(cwd, shared, async (at, top) => {
    const quiet2 = ["--no-write-fetch-head", "origin"];
    const read2 = await run("git", ["fetch", "--refmap=", ...quiet2, ...refspecs.map(ontoItself)], top, at);
    if (read2.status !== 0) return read2;
    const stands2 = [`url.${at}.insteadOf=${address}`, "protocol.file.allow=always", "remote.origin.uploadpack=git-upload-pack"];
    const wrote = await run("git", [...stands2.flatMap((pair) => ["-c", pair]), "fetch", ...quiet2], cwd);
    if (wrote.status !== 0) await refuseLinked(cwd, ["fetch"]);
    return wrote;
  });
}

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
async function leftOut(named3, head) {
  const each = named3.map(async ({ branch, tip }) => ({
    branch,
    commits: (await git(`what of \`${branch}\` ${short(head)} has no patch of`, "cherry", head, tip)).split("\n").filter((line) => line.startsWith("+ ")).map((line) => line.slice(2, 14))
  }));
  return (await Promise.all(each)).filter((it) => it.commits.length > 0);
}
var withCommits = (left) => left.map((it) => `\`${it.branch}\` (${it.commits.join(", ")})`).join(", ");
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
var queued = /* @__PURE__ */ new Map();
var fetched = (cwd = here().cwd) => {
  const of = sharedOf(cwd) ?? cwd;
  const key = `${here().factory} ${of}`;
  const asked2 = queued.get(key);
  if (asked2 !== void 0) return asked2;
  const made = inTurn({ kind: "repository", of }, async () => {
    await Promise.resolve();
    queued.delete(key);
    refuseStrayRemote(cwd, "`origin` is not fetched");
    return await fetchedAside(cwd, of);
  });
  queued.set(key, made);
  return made;
};
var pushTo = (cwd, commit, branch) => {
  const of = sharedOf(cwd) ?? cwd;
  return inTurn({ kind: "repository", of }, async () => {
    refuseStrayRemote(cwd, `\`${branch}\` is not pushed`);
    const push = ["push", "--no-follow-tags", "--no-recurse-submodules", "origin", `${commit}:refs/heads/${branch}`];
    return await inAside(cwd, of, async (at, top) => await run("git", push, top, at));
  });
};

// ci-log.ts
var JOB_LINES = 40;
var TAIL_LINES = 30;
var AFTER_LINES = 30;
var DETAIL_LINES = 14;
var BOM = String.fromCharCode(65279);
var [ESC, BEL] = [String.fromCharCode(27), String.fromCharCode(7)];
var ESCAPES = new RegExp(String.raw`${ESC}\[[0-?]*[ -/]*[@-~]|${ESC}\][^${BEL}${ESC}]*(?:${BEL}|${ESC}\\)|${ESC}[@-_]`, "g");
var unstamped = (line) => line.replace(ESCAPES, "").replace(BOM, "").replace(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z ?|\r$/g, "");
var bare = (line) => line.replace(/^\S+:\S+: /, "");
var SUBJECT_FAILED = /^\s*(?:\[[^\]\s]+\] )?[\w.-]+: (?:worker \d+ )?FAILED — (.+)$/;
var subjectOf = (line) => {
  const said = SUBJECT_FAILED.exec(bare(line))?.[1];
  return said === void 0 ? void 0 : said.split(": ")[0].trim();
};
var vitestTest = (line) => {
  const said = /^\s*(FAIL|×)\s+(.+?)$/.exec(bare(line));
  if (said === null) return void 0;
  const [, mark, rest] = said;
  if (mark === "×") {
    const name = rest.replace(/ \d+(?:\.\d+)?m?s$/, "").trim();
    return { key: `× — ${name}`, name, summary: false };
  }
  const path10 = rest.replace(/ \[ [^\]]+ \]$/, "").trim();
  const at = path10.indexOf(" > ");
  if (at === -1) return { key: `FAIL — ${path10.split(/\s+/).at(-1) ?? path10}`, name: path10, summary: true };
  const file = (path10.slice(0, at).split(/\s+/).at(-1) ?? "").replace(/:\d+$/, "");
  const named3 = path10.slice(at + 3);
  return { key: `FAIL — ${file} > ${named3}`, name: named3.split(" > ").at(-1) ?? named3, summary: true };
};
var failing = (line) => {
  const said = bare(line);
  const test = /^\s*((?:✖|not ok ).*)$/.exec(said);
  if (test !== null) return !test[1].startsWith("✖ failing tests:");
  return vitestTest(line) !== void 0 || subjectOf(line) !== void 0 || /^\s*\S.*?(?:\(\d+,\d+\)|:\d+:\d+)(?::| -) error TS\d+: /.test(said) || /^\s*[x×] \S+: /.test(said);
};
var UNPROVED = "✗⊘◐○~?!";
var CONTRACT = new RegExp(
  `^ {2}[✓${UNPROVED}] \\S+ {2,}(?:not verified|.*?\\b\\d+ (?:laws?|proved|inconsistent|unmeetable|counterexample|unsupported|undecided|unknown|bounded|vacuous)\\b)`,
  "u"
);
var indentOf = (line) => line.length - line.trimStart().length;
var contractAt = (all, at) => {
  const line = all[at] ?? "";
  const said = bare(line);
  if (!CONTRACT.test(said)) return void 0;
  const file = all.slice(0, at).reverse().find((line2) => line2.trim() !== "" && indentOf(bare(line2)) === 0);
  const under = [];
  for (const next of all.slice(at + 1)) {
    if (next.trim() === "" || indentOf(bare(next)) <= 2) break;
    under.push(next);
  }
  const marked = (said2) => UNPROVED.includes(said2.trimStart()[0] ?? " ");
  if (![said, ...under.map(bare)].some(marked)) return void 0;
  return {
    key: `contract — ${file?.trim() ?? ""} ${said.trim()}`,
    lines: [...file === void 0 ? [] : [file], line, ...under.slice(0, DETAIL_LINES)]
  };
};
var keyOf = (line) => {
  const test = vitestTest(line);
  if (test !== void 0) return test.key;
  const subject = subjectOf(line);
  return subject === void 0 ? bare(line).trim() : `FAILED — ${subject}`;
};
var ends = (line) => /^\s*(?:✔|✓|ℹ|ok |# Subtest|test at |⎯)/.test(bare(line)) || failing(line);
var detail = (line) => {
  const said = bare(line).trim();
  return /^[+-](?:\s|$)/.test(said) || /^(?:,-|╭─)\[/.test(said) || /^(?:❯ \S+:\d+|→ \S)/.test(said) || /error/i.test(said) && !said.startsWith("at ");
};
var told = (line) => /^\s*(?:\[[^\]\s]+\] )?\s*what [^:]*: \S/.test(bare(line));
var postJob = (line) => /^(?:Post job cleanup\.?|\[command\]\/usr\/bin\/git |Cleaning up orphan processes)/.test(line.trim());
function failures(log2) {
  const all = log2.split("\n").map(unstamped);
  const seen = /* @__PURE__ */ new Map();
  all.forEach((line, i) => {
    const contract = contractAt(all, i);
    if (contract !== void 0) {
      if ((seen.get(contract.key)?.length ?? -1) <= contract.lines.length) seen.set(contract.key, contract.lines);
      return;
    }
    if (!failing(line)) return;
    const [after2, why] = [[], subjectOf(line) === void 0 ? detail : told];
    for (const next of all.slice(i + 1, i + 1 + AFTER_LINES)) {
      if (ends(next)) break;
      if (why(next) && after2.length < DETAIL_LINES) after2.push(next);
    }
    const key = keyOf(line);
    if ((seen.get(key)?.length ?? -1) <= after2.length) seen.set(key, [line, ...after2]);
  });
  const tests = all.map(vitestTest);
  const summarised = new Set(tests.flatMap((test) => test?.summary ? [test.name] : []));
  const ran = new Set(tests.flatMap((test) => test && !test.summary && summarised.has(test.name) ? [test.key] : []));
  const kept = [...seen].filter(([key]) => !ran.has(key));
  if (kept.length) return { lines: kept.flatMap(([, lines]) => lines).slice(0, JOB_LINES), tests: true };
  const cleanup = all.findIndex((line) => /^Post job cleanup\.?$/.test(line.trim()));
  const before = cleanup === -1 ? all : all.slice(0, cleanup);
  return { lines: before.filter((line) => line.trim() && !postJob(line)).slice(-TAIL_LINES), tests: false };
}
var ERRED = "##[error]";
var EXITED = /^##\[error\]Process completed with exit code \d+\.?$/;
var [OPENS, OPENED] = ["##[group]Run ", "##[endgroup]"];
var COUNTED = /^\s*([\w@./-]+: )?(?:found )?([1-9]\d*) (?:fault|error|problem|failure|violation)s?(?: found| generated)?(?=$|[:.]| \(| in |,? (?:and )?\d)/i;
var lastOf = (lines, is) => lines.map(is).lastIndexOf(true);
var FAULTS = 4;
var LINE_CHARS = 240;
function refusal(log2) {
  const all = log2.split("\n").map((line) => unstamped(line).trimEnd());
  const exit = lastOf(all, (line) => line.startsWith(ERRED));
  if (!EXITED.test(all[exit] ?? "")) return [];
  const step = all.slice(0, exit);
  const ran = step.slice(lastOf(step, (line) => line.startsWith(OPENS)) + 1);
  const said = ran.slice(ran.indexOf(OPENED) + 1).filter((line) => line.trim());
  const at = lastOf(said, (line) => COUNTED.test(bare(line)));
  const [count, name = "", faults] = COUNTED.exec(bare(said[at] ?? "")) ?? [];
  if (count === void 0) return [];
  const counted = said.slice(0, at).filter((line) => bare(line).trimStart().startsWith(name));
  return [...counted.slice(-Number(faults)).slice(0, FAULTS), said[at] ?? ""].map(
    (line) => line.length > LINE_CHARS ? `${line.slice(0, LINE_CHARS)}…` : line
  );
}
var PASSED = "SUCCESS";
var PENDING = /* @__PURE__ */ new Set(["QUEUED", "IN_PROGRESS", "WAITING", "PENDING", "REQUESTED", "EXPECTED"]);
var nameOf = (entry) => entry.name ?? entry.context ?? "";
var pending = (entry) => PENDING.has((entry.status ?? entry.state ?? "").toUpperCase());
var verdict = (entry) => (entry.conclusion ?? entry.state ?? "").toUpperCase();
var linkOf = (entry) => entry.detailsUrl ?? entry.targetUrl ?? "";
function seenOf(ours) {
  if (ours.length === 0) return "absent";
  if (ours.every(pending)) return "pending";
  return ours.every((entry) => verdict(entry) === PASSED) ? "passed" : "failed";
}
var startOf2 = (entry) => {
  const at = Date.parse(entry.startedAt ?? "");
  return Number.isNaN(at) || at < 0 ? Number.POSITIVE_INFINITY : at;
};
var checkKey = (entry) => entry.context !== void 0 ? `status ${entry.context}` : `run ${entry.name ?? ""}\0${entry.workflowName ?? ""}`;
function latest(entries) {
  const newest = /* @__PURE__ */ new Map();
  entries.forEach((entry, i) => {
    const was = newest.get(checkKey(entry));
    const prior = was === void 0 ? void 0 : entries[was];
    if (prior === void 0 || startOf2(entry) >= startOf2(prior)) newest.set(checkKey(entry), i);
  });
  const kept = new Set(newest.values());
  return entries.filter((_, i) => kept.has(i));
}
var NOT_FAILED = /* @__PURE__ */ new Set([PASSED, "SKIPPED", "NEUTRAL"]);
var named2 = (entries, check) => entries.filter((entry) => nameOf(entry) === check);
var JOBS = 10;
var listing = (listed2) => [
  ...listed2.slice(0, JOBS).map((e) => `    ${nameOf(e)}: ${verdict(e) || e.status?.toLowerCase() || "no verdict"} ${linkOf(e)}`.trimEnd()),
  ...listed2.length > JOBS ? [`    … and ${listed2.length - JOBS} more`] : []
];
var commitUrl = (l, sha) => `${l.url.replace(/\/pull\/\d+$/, "")}/commit/${sha}`;
var stands = (l) => `  The merge stands and nothing was taken back: #${l.number} is on \`${l.onto}\`.`;
var noVerdict = (ours) => ours.length ? "the merge's own run was cancelled, most likely replaced by a newer run of the base's CI" : "the merge's own was not reported there";
function reddened(l, sha, entries, none, rerun = [], twice = false) {
  const [at, merge] = [sha.slice(0, 12), `the merge of #${l.number}`];
  return [
    none === void 0 ? `\`${l.check}\` is red on \`${l.onto}\` at ${at}, ${merge}: this landing turned the base branch red.` : `\`${l.check}\` is red on \`${l.onto}\` at ${at}, the base's tip, which holds ${l.oid.slice(0, 12)}, ${merge}: ${none}. The base branch is red there.`,
    ...rerun,
    stands(l),
    `  The jobs that did not pass (${commitUrl(l, sha)}):`,
    ...listing(entries.filter((entry) => !pending(entry) && !NOT_FAILED.has(verdict(entry)))),
    ...twice ? [`  Red twice, the second time after a re-run: this is a real break of \`${l.onto}\`, not a flake.`] : []
  ];
}
var toldOf = (job) => {
  if (job.verdict !== "FAILURE") return "machine";
  if (job.reading === "failing" || job.reading === "refused") return "change";
  return job.reading === "unread" ? "untold" : "machine";
};
var rerunDue = (told2) => told2.includes("change") ? "report" : "rerun";

// ../../add-ons/github/carried/declares-ci.ts
var WORKFLOW_FILE = /^\.github\/workflows\/[^/]+\.ya?ml$/;
var declaresCi = (paths) => paths.some((p) => WORKFLOW_FILE.test(p));

// gh.ts
async function gh(cwd, ...args) {
  const ran = await run("gh", args, cwd);
  if (ran.missing) throw new Unread("no `gh` on the PATH: install it (https://cli.github.com) and run `gh auth login`");
  if (ran.status !== 0) throw new Unread(`\`gh ${args.join(" ")}\` failed: ${ran.err}`);
  return ran.out.trim();
}
function parsed(what, text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Unread(`cannot read ${what}, which is no JSON: ${text.trim().slice(0, 200)}`);
  }
}
var read = async (cwd, ...args) => await run("gh", args, cwd);
async function hinted(cwd, ...args) {
  const ran = await read(cwd, ...args);
  try {
    return ran.status === 0 ? JSON.parse(ran.out) : void 0;
  } catch {
    return void 0;
  }
}
var jobsOf = async (cwd, id) => (await hinted(cwd, "api", `repos/{owner}/{repo}/actions/runs/${id}/jobs`))?.jobs;

// rerun.ts
var UNJUDGED = /* @__PURE__ */ new Set([PASSED, "CANCELLED", "SKIPPED", "NEUTRAL"]);
var judgedRed = (entry) => !pending(entry) && !UNJUDGED.has(verdict(entry));
var jobIdOf = (entry) => /\/job\/(\d+)/.exec(linkOf(entry))?.[1];
var runIdOf = (entry) => /\/actions\/runs\/(\d+)(?:[/?#]|$)/.exec(linkOf(entry))?.[1];
async function attemptOfRun(id, cwd) {
  const ran = await run("gh", ["api", `repos/{owner}/{repo}/actions/runs/${id}`], cwd);
  try {
    const said = ran.status === 0 ? JSON.parse(ran.out).run_attempt : void 0;
    return typeof said === "number" ? said : void 0;
  } catch {
    return void 0;
  }
}
async function rerunOnce(ours, cwd) {
  const red = ours.filter(judgedRed);
  if (seenOf(ours) !== "failed" || !red.length) return void 0;
  const lines = red.filter((entry) => !runIdOf(entry)).map((entry) => `  not re-run: ${nameOf(entry)} names no job of an Actions run`);
  const runs2 = [];
  for (const id of new Set(red.flatMap((entry) => runIdOf(entry) ?? []))) {
    const attempt = await attemptOfRun(id, cwd);
    const asked2 = attempt === 1 ? await run("gh", ["run", "rerun", id, "--failed"], cwd) : void 0;
    const not = asked2 ? `\`gh run rerun ${id} --failed\` failed: ${asked2.err.split("\n")[0]}` : `its attempt is ${attempt ?? "unread"}, not 1`;
    if (asked2?.status === 0) runs2.push(id);
    else lines.push(`  not re-run: run ${id}, as ${not}`);
  }
  return { runs: runs2, lines };
}
function redJobsOf(ours, entries) {
  const runs2 = new Set(ours.filter(judgedRed).flatMap((entry) => runIdOf(entry) ?? []));
  return entries.filter((entry) => judgedRed(entry) && runs2.has(runIdOf(entry) ?? ""));
}
var WHOSE = {
  change: "its log names a line that failed it, the change's",
  machine: "the machine's",
  untold: "no log could be read, untold"
};
function toldSaid(jobs, told2, due, quoted4) {
  const each = jobs.map((job, i) => `${nameOf(job)} ${verdict(job).toLowerCase()} (${WHOSE[told2[i] ?? "untold"]})`);
  const named3 = each.length ? each.join("; ") : "no red job of an Actions run could be read";
  const line = due === "report" ? "  not re-run, since a red job's log names a line that failed it, which a second run of the same commit would fail again: " + named3 : `  a second run is due, since no red job's log names a line that failed it: ${named3}`;
  const faults = jobs.flatMap(
    (job, i) => quoted4[i]?.length ? [`  what ${nameOf(job)} refused:`, ...quoted4[i].map((one) => `    ${one}`)] : []
  );
  return [line, ...faults].join("\n");
}

// ci-read.ts
var api = async (cwd, path10) => parsed(`gh api ${path10}`, await gh(cwd, "api", `repos/{owner}/{repo}/${path10}`));
async function entriesAt(cwd, sha) {
  const runs2 = (await api(cwd, `commits/${sha}/check-runs?per_page=100`)).check_runs ?? [];
  const statuses = (await api(cwd, `commits/${sha}/status`)).statuses ?? [];
  return [
    ...runs2.map((r) => ({
      name: r.name ?? void 0,
      status: r.status?.toUpperCase(),
      conclusion: r.conclusion?.toUpperCase(),
      detailsUrl: r.html_url ?? r.details_url ?? void 0,
      startedAt: r.started_at ?? void 0
    })),
    ...statuses.map((s) => ({ context: s.context ?? void 0, state: s.state?.toUpperCase(), targetUrl: s.target_url ?? void 0 }))
  ];
}
async function declaresAt(cwd, ref) {
  const ran = await read(cwd, "api", `repos/{owner}/{repo}/contents/.github/workflows?ref=${ref}`);
  if (ran.status !== 0) {
    if (/Not Found|HTTP 404/.test(ran.err)) return false;
    throw new Unread(`cannot tell whether ${ref.slice(0, 12)} declares a CI workflow: ${ran.err}`);
  }
  const files = parsed(`the workflows of ${ref.slice(0, 12)}`, ran.out);
  return Array.isArray(files) && declaresCi(files.map((f) => [".github/workflows", f.name ?? ""].join("/")));
}
async function jobsFailing(cwd, entry) {
  const id = runIdOf(entry);
  if (jobIdOf(entry) || !id) return [entry];
  const runUrl = linkOf(entry).replace(/(\/actions\/runs\/\d+).*$/, "$1");
  const failed = (await jobsOf(cwd, id) ?? []).map((job) => ({
    name: job.name ?? "",
    workflowName: entry.workflowName,
    status: job.status?.toUpperCase(),
    conclusion: job.conclusion?.toUpperCase(),
    detailsUrl: job.html_url ?? `${runUrl}/job/${job.id ?? ""}`
  })).filter((job) => !pending(job) && verdict(job) !== PASSED && !["SKIPPED", "NEUTRAL"].includes(verdict(job)));
  return failed.length ? failed : [entry];
}
async function readingOf(cwd, job) {
  const unread = { reading: "unread", quoted: [] };
  const id = jobIdOf(job);
  if (verdict(job) !== "FAILURE" || !id) return unread;
  const at = `repos/{owner}/{repo}/actions/jobs/${id}/logs`;
  const flagged = await read(cwd, "api", at, "--allow-escape-sequences");
  const log2 = flagged.status === 0 && flagged.out.trim() ? flagged : await read(cwd, "api", at);
  if (log2.status !== 0 || !log2.out.trim()) return unread;
  if (failures(log2.out).tests) return { ...unread, reading: "failing" };
  const quoted4 = refusal(log2.out);
  return { reading: quoted4.length ? "refused" : "bare", quoted: quoted4 };
}
async function secondOf(cwd, ours, entries, check) {
  const red = (await Promise.all(redJobsOf(ours, entries).map(async (entry) => await jobsFailing(cwd, entry)))).flat();
  const jobs = [...red.filter((job) => nameOf(job) !== check), ...red.filter((job) => nameOf(job) === check)].slice(0, JOBS);
  const readings = await Promise.all(jobs.map(async (job) => await readingOf(cwd, job)));
  const told2 = jobs.map((job, i) => toldOf({ verdict: verdict(job), reading: readings[i]?.reading ?? "unread" }));
  const all = red.length > jobs.length || !jobs.length ? [...told2, "untold"] : told2;
  const due = rerunDue(all);
  const quoted4 = readings.map((read2) => read2.quoted);
  return { due, line: toldSaid(jobs, all, due, quoted4) };
}
async function firstAttempt(cwd, ours) {
  const runs2 = [...new Set(ours.filter(judgedRed).flatMap((entry) => runIdOf(entry) ?? []))];
  return (await Promise.all(runs2.map(async (id) => await attemptOfRun(id, cwd)))).includes(1);
}
async function redOf(cwd, ours, entries, check) {
  const second = await secondOf(cwd, ours, entries, check);
  if (second.due === "report") return { red: "change", line: second.line };
  const again = await firstAttempt(cwd, ours) ? "rerun" : "again";
  return { red: again, line: second.line };
}
async function afterRerun(cwd, entries, check) {
  const read2 = entries.map(async (entry) => {
    const runId = runIdOf(entry);
    const jobId = jobIdOf(entry);
    if (!(nameOf(entry) === check && judgedRed(entry) && runId && jobId)) return entry;
    const now = await attemptOfRun(runId, cwd);
    const then = (await hinted(cwd, "api", `repos/{owner}/{repo}/actions/jobs/${jobId}`))?.run_attempt;
    return typeof now === "number" && typeof then === "number" && then < now ? { ...entry, status: "IN_PROGRESS" } : entry;
  });
  return await Promise.all(read2);
}
async function timedOut(cwd, entries, check) {
  const read2 = entries.map(async (entry) => {
    const id = jobIdOf(entry);
    if (!(nameOf(entry) === check && !pending(entry) && verdict(entry) === "CANCELLED" && id)) return entry;
    const notes = await hinted(cwd, "api", `repos/{owner}/{repo}/check-runs/${id}/annotations?per_page=100`);
    const marked = Array.isArray(notes) && notes.some(
      (note) => typeof note?.message === "string" && /has exceeded the maximum execution time/.test(note.message)
    );
    return marked ? { ...entry, conclusion: "TIMED_OUT" } : entry;
  });
  return await Promise.all(read2);
}
function ciOf(entries, check) {
  const ours = named2(entries, check);
  const seen = seenOf(ours);
  if (seen === "failed") return ours.some(judgedRed) ? "failed" : "superseded";
  if (seen === "pending" || seen === "passed") return seen;
  return "absent";
}
async function baseRed(cwd, pr, check) {
  const none = { why: [], how: [] };
  const sha = (await hinted(cwd, "api", `repos/{owner}/{repo}/compare/${pr.baseRefName}...${pr.headRefOid}`))?.merge_base_commit?.sha;
  if (!sha) return none;
  try {
    const entries = latest(await entriesAt(cwd, sha));
    if (ciOf(entries, check) !== "failed") return none;
    return {
      why: [
        `  \`${check}\` is red on \`${pr.baseRefName}\` too, at ${sha.slice(0, 12)}, the base this head holds: a job failing there fails here whatever this change does:`,
        ...listing(entries.filter((entry) => !pending(entry) && ![PASSED, "SKIPPED", "NEUTRAL"].includes(verdict(entry))))
      ],
      how: [`  Read the jobs below against these, and merge \`${pr.baseRefName}\` where it moved since:`, "  git merge main-worktree/HEAD"]
    };
  } catch {
    return none;
  }
}
var pullsOf = async (cwd, branch) => parsed(
  `the pull requests of ${branch}`,
  await gh(
    cwd,
    "pr",
    "list",
    "--head",
    branch,
    "--state",
    "all",
    "--limit",
    "20",
    "--json",
    "number,url,state,baseRefName,headRefName,headRefOid,mergeable,mergeCommit,statusCheckRollup"
  )
);
var about = (pr, link = "") => ({ subject: `#${pr.number}`, link: link || pr.url });
var NOT_STARTED = ["QUEUED", "WAITING", "REQUESTED", "PENDING"];
var startedOf = (entry) => entry.status === void 0 ? entry.state?.toUpperCase() !== "EXPECTED" : !NOT_STARTED.includes(entry.status.toUpperCase());

// ci-write.ts
var pushedWrite = (r) => {
  if (!r.reachable || !r.labelled || r.opened !== "none" && r.opened !== "open") return "person";
  if (!r.own || !r.told || r.push === "rejected" || r.asked === "refused") return "retry";
  if (r.push === "due") return "push";
  if (r.push === "failed" || r.asked === "failed") return "wait";
  if (r.opened === "none") return "open";
  if (!r.matches) return "update";
  return r.shown ? "pass" : "wait";
};
var headWrite = (r) => {
  if (r.pull === "merged") return "pass";
  if (r.pull === "none") return "wait";
  if (!r.ours) return "nothing";
  if (r.pull === "conflicting") return r.refreshes ? "refresh" : "refuse";
  if (r.ci === "passed" || r.ci === "undeclared") return "pass";
  if (r.ci === "failed") return r.red === "rerun" ? "rerun" : "refuse";
  if (r.ci === "absent" && r.stuck) return "dispatch";
  return "wait";
};
var mergeWrite = (r) => {
  if (!r.waits) return "pass";
  if (!r.merged) return "wait";
  if (r.sameTree || r.ci === "undeclared" || r.ci === "passed") return "pass";
  if ((r.ci === "failed" || r.ci === "superseded") && r.tip === "passed") return "pass";
  if (r.ci === "failed") return r.red === "rerun" ? "rerun" : "refuse";
  if (r.ci === "superseded" && r.tip === "failed") return "refuse";
  return "wait";
};
var rejudgeWrite = (r) => {
  const open = r.pull === "open" || r.pull === "conflicting";
  if (r.status === "True") return r.redAtLanding && open && r.tip === "head" ? "rejudge" : "nothing";
  if (r.status !== "False" || r.judged !== "other") return "nothing";
  if (r.pull === "merged") return "rejudge";
  if (!open || r.tip === "apart") return "nothing";
  return r.tip === "ahead" ? "push" : "rejudge";
};
var waitState = (ci, started) => {
  if (ci === "superseded") return "Cancelled";
  if (ci !== "pending") return "Expected";
  return started.some((one) => one) ? "Running" : "Queued";
};

// ../landing/refresh.ts
import fs8 from "node:fs";
import os from "node:os";
import path7 from "node:path";
var Unmerged = class extends Refusal {
  files = [];
};
var FailedOnConflict = class extends Refusal {
};
function refuseUnmerged(unmerged, a, when) {
  if (unmerged.length === 0) return;
  const refusal4 = new Unmerged(
    `merging \`${a.onto}\` into \`${a.branch}\` leaves ${unmerged.join(", ")} unmerged ${when} the factory's refresh, which resolves only the paths it derives (${a.derives || "none"}). Nothing is pushed.`
  );
  refusal4.files = unmerged;
  throw refusal4;
}
var COMMAND_SECONDS = 300;
var gitAt = async (at, what, ...args) => await git(what, "-C", at, ...args);
var merging = async (at) => (await run("git", ["-C", at, "rev-parse", "-q", "--verify", "MERGE_HEAD"])).status === 0;
async function lacksBase(onto, tip) {
  const read2 = await fetched();
  if (read2.status !== 0) throw new Refusal(`\`git fetch origin\` failed, so the base this landing merges onto is unknown: ${read2.err}`);
  return (await run("git", ["merge-base", "--is-ancestor", `origin/${onto}`, tip])).status !== 0;
}
async function checkedOut(branch) {
  const blocks = (await git("the worktrees of this repository", "worktree", "list", "--porcelain")).split("\n\n");
  const block = blocks.find((it) => it.split("\n").includes(`branch refs/heads/${branch}`));
  return block?.split("\n").find((line) => line.startsWith("worktree "))?.slice("worktree ".length);
}
var nestedIn = async (at) => (await gitAt(at, `which repositories ${at} holds`, "ls-files", "-s", "-z")).split("\0").filter((entry) => entry.startsWith("160000 ")).map((entry) => path7.join(at, entry.slice(entry.indexOf("	") + 1))).filter((dir) => fs8.existsSync(path7.join(dir, ".git")));
async function quiet(at, branch) {
  const nested = await nestedIn(at);
  if (nested.length)
    throw new Refusal(
      `${nested.join(", ")} is a repository inside the worktree \`${branch}\` is checked out in, and git would run what its configuration names as the landing merges the base there. Nothing is merged or pushed.`,
      MENDS.nested(nested.join(", "))
    );
  const dirty = await gitAt(at, `whether ${at} is clean`, "status", "--porcelain", "--untracked-files=no", ENTERS_NONE);
  if (dirty || await merging(at))
    throw new Refusal(
      `\`${at}\` has \`${branch}\` checked out with ${dirty ? `uncommitted changes:
${dirty}
 ` : "a merge in progress, and"} the landing merges the base into it there. Nothing is merged or pushed.`,
      MENDS.unclean(at)
    );
}
var excluded = (derives) => derives.split(/\s+/).filter(Boolean).map((it) => `:(exclude,glob)${it}`);
var unmergedIn = async (at, derives = "") => (await gitAt(at, "the paths left unmerged", "diff", "--name-only", "--diff-filter=U", ENTERS_NONE, "--", ".", ...excluded(derives))).split("\n").filter(Boolean);
async function commandRefused(setting, at, where, a, message) {
  const bare2 = setting === "landingRefresh" && a.install === "";
  return (await unmergedIn(at)).length > 0 ? new FailedOnConflict(message, MENDS.commandFailed(setting, void 0, bare2)) : new Refusal(message, MENDS.commandFailed(setting, { at: where, onto: a.onto }, bare2));
}
var heldBy = (a, what, line) => async (words) => a.held?.(`the factory's ${what} (\`${line}\`) ${words}`);
var ended = (status) => status === null ? "did not finish" : `exited ${status}`;
async function install(at, where, a) {
  if (!a.install) return;
  const ran = await walled(a.run, at, a.install, COMMAND_SECONDS, {
    memory: a.installMemory,
    setting: "landingInstallMemoryRequest",
    held: heldBy(a, "install", a.install)
  });
  if (ran.status !== 0)
    throw await commandRefused(
      "landingInstall",
      at,
      where,
      a,
      `the factory's install (\`${a.install}\`) ${ended(ran.status)} on the base merged into \`${a.branch}\`, so the refresh was not run, the landing took the merge back and pushed nothing. It said:
${ran.err}`
    );
}
async function tried(at, where, a, base2) {
  const ran = a.command ? await walled(a.run, at, a.command, COMMAND_SECONDS, { held: heldBy(a, "refresh", a.command) }) : void 0;
  if (ran && ran.status !== 0)
    throw await commandRefused(
      "landingRefresh",
      at,
      where,
      a,
      `the factory's refresh (\`${a.command}\`) ${ended(ran.status)} on the base merged into \`${a.branch}\`, so the refresh took the merge back and pushed nothing. It said:
${ran.err}`
    );
  refuseUnmerged(await unmergedIn(at), a, "after");
  const unstaged = await gitAt(at, "what the refresh left out of the index", "diff", "--name-only", ENTERS_NONE);
  if (unstaged)
    throw new Refusal(
      `the factory's ${a.install ? "install or refresh" : "refresh"} changed ${unstaged.split("\n").join(", ")} and left ${unstaged.includes("\n") ? "them" : "it"} out of the index. Nothing is pushed.`,
      MENDS.unstaged()
    );
  const index = await gitAt(at, "the tree the refresh made", "write-tree");
  const plain = await run("git", ["-C", at, "merge-tree", "--write-tree", a.tip, base2]);
  if (plain.status !== 0 && plain.status !== 1)
    throw new Refusal(`\`git merge-tree --write-tree\` failed, so the refresh cannot be bounded: ${plain.err}`, MENDS.git(where));
  const tree = plain.out.split("\n")[0].trim();
  const outside = await gitAt(at, "what the refresh changed", "diff", "--name-only", tree, index, "--", ".", ...excluded(a.derives));
  if (outside)
    throw new Refusal(
      `the base merged into \`${a.branch}\` and refreshed differs from git's plain merge in ${outside.split("\n").join(", ")}, outside the paths the factory derives (${a.derives || "none"}), and a landing lands nothing the review did not read but those. Nothing is pushed.`,
      MENDS.outside()
    );
}
function refuseAlias(a) {
  const { cwd } = here();
  const shared = sharedOf(cwd) ?? cwd;
  refuseStray(
    strayBranch(shared, a.branch),
    `\`${a.onto}\` is not merged into \`${a.branch}\``,
    ({ file }) => MENDS.strayBranch(file, shared, a.branch, a.tip)
  );
}
async function pushed(at, a) {
  refuseAlias(a);
  const own = await gitAt(at, `where git keeps ${at}`, "rev-parse", "--absolute-git-dir");
  refuseStray(
    strayHead(own, a.branch),
    `the merge of \`${a.onto}\` is not committed in ${at}`,
    ({ file, to }) => MENDS.strayHead(file, at, a.branch, to === LINK)
  );
  refuseStrayRemote(at, `\`${a.branch}\` is not pushed`);
  await agentStarted(at);
  await gitAt(
    at,
    "the refreshed merge",
    "commit",
    "-q",
    "--no-verify",
    "-m",
    `Merge ${a.onto} into ${a.branch}${a.command ? ", its derived files refreshed" : ""}`
  );
  const head = await gitAt(at, "the refreshed head", "rev-parse", "HEAD");
  const push = await pushTo(at, head, a.branch);
  if (push.status !== 0) {
    await gitAt(at, "the branch put back on its reviewed tip", "reset", "-q", "--hard", a.tip);
    throw new Refusal(
      `\`git push origin ${head.slice(0, 12)}:refs/heads/${a.branch}\` was declined, so the refreshed merge was taken back and \`${a.branch}\` is at the reviewed tip again: ${push.err}`,
      MENDS.pushDeclined(a.branch)
    );
  }
  return head;
}
async function refusalOf(work) {
  try {
    await work();
    return void 0;
  } catch (err) {
    if (err instanceof Refusal) return err;
    throw err;
  }
}
var takenBack = (at, a) => toItsEnd(async () => {
  const left = await refusalOf(async () => {
    if (await merging(at)) await run("git", ["-C", at, "merge", "--abort"]);
    await run("git", ["-C", at, "reset", "-q", "--hard"]);
  });
  return left && (await refusalOf(() => refuseAlias(a)) ?? left);
});
async function merged(at, where, a) {
  await quiet(at, a.branch);
  const base2 = await gitAt(at, `the commit \`origin/${a.onto}\` names`, "rev-parse", "--verify", `origin/${a.onto}^{commit}`);
  const started = await run("git", ["-C", at, "merge", "-q", "--no-ff", "--no-commit", base2]);
  if (!await merging(at)) throw new Refusal(`\`git merge origin/${a.onto}\` did not start in ${where}: ${started.err}`, MENDS.git(where));
  try {
    refuseUnmerged(await unmergedIn(at, a.derives), a, "before");
    await install(at, where, a);
    await tried(at, where, a, base2);
    return await toItsEnd(async () => await pushed(at, a));
  } catch (err) {
    const left = await takenBack(at, a);
    if (left === void 0) throw err;
    const why = err instanceof Error && err.message !== left.message ? `${err.message} ` : "";
    throw new Refusal(`${why}${left.message} The merge is left in progress in ${at}.`, left.mend && MENDS.leftMerging(left.mend, at));
  }
}
async function scratched(at, a) {
  const { cwd } = here();
  const repository = { kind: "repository", of: sharedOf(cwd) ?? cwd };
  try {
    await inTurn(repository, async () => await git("a scratch worktree of the branch", "worktree", "add", "-q", at, a.branch));
    return await merged(at, `a checkout of \`${a.branch}\``, a);
  } finally {
    try {
      await toItsEnd(async () => await inTurn(repository, async () => await run("git", ["worktree", "remove", "--force", at])));
    } finally {
      fs8.rmSync(path7.dirname(at), { recursive: true, force: true });
    }
  }
}
async function refresh(a) {
  refuseAlias(a);
  const held3 = await checkedOut(a.branch);
  const at = held3 ?? path7.join(fs8.mkdtempSync(path7.join(os.tmpdir(), "nemia-refresh-")), "tree");
  return await inTurn({ kind: "tree", of: at }, async () => await (held3 ? merged(at, held3, a) : scratched(at, a)));
}

// ../landing/land-write.ts
var turnWrite = (r) => {
  if (r.pull === "merged") return "pass";
  if (r.pull === "other") return "refuse";
  if (r.pull === "none") return "wait";
  if (r.ahead) return r.pushing ? "wait" : "push";
  if (r.queue && !r.derives) return r.ours ? "parallel" : "refuse";
  if (r.held) return "wait";
  if (!r.ours) return "refuse";
  return r.lacksBase ? "refresh" : "pass";
};
var landDirect = (r) => {
  if (!r.current) return r.accepted ? "refresh" : "wait";
  if (r.ci === "red") return "rejudge";
  if (r.ci === "cancelled") return "refuse";
  return r.ci === "pending" || r.pull !== "open" || r.mergeable !== "yes" || !r.accepted ? "wait" : "merge";
};
var landQueued = (r) => {
  if (r.entry || r.enqueued && !r.removed) return "wait";
  if (r.enqueued || r.queue === "other") return "refuse";
  if (r.behind) return "wait";
  if (!r.current) return r.accepted ? "refresh" : "wait";
  if (r.pull === "conflicting" || r.ci === "cancelled") return "refuse";
  if (r.ci === "red") return "rejudge";
  return r.ci === "pending" || r.mergeable !== "yes" || !r.accepted ? "wait" : "enqueue";
};
var landWrite = (r) => {
  if (r.pull === "merged") return r.leftOut ? "refuse" : "pass";
  if (r.pull !== "open" && r.pull !== "conflicting") return "refuse";
  if (!r.ours) return r.pushing ? "wait" : "refuse";
  if (r.leftOut) return "refuse";
  return r.queue === "none" ? landDirect(r) : landQueued(r);
};
var SEND_BACKS = 2;
var sendBackWrite = (r) => r.cause !== "other" && r.sent < SEND_BACKS ? "send" : "refuse";

// ../landing/send-back.ts
async function forwarded(repo, onto) {
  if (!repo) return "the repository has no checkout here to fast-forward";
  const hold = async (...args) => await run("git", args, repo);
  const left = "the checkout is brought up by the next landing";
  const work = inTurn({ kind: "checkout", of: repo }, async () => {
    const read2 = await fetched(repo);
    if (read2.status !== 0) return `\`git fetch origin\` failed in ${repo}: ${left}`;
    const on = (await hold("symbolic-ref", "--short", "HEAD")).out.trim();
    const dirty = (await hold("status", "--porcelain", "--untracked-files=no", ENTERS_NONE)).out.trim();
    if (on !== onto || dirty || (await hold("rev-parse", "-q", "--verify", "MERGE_HEAD")).status === 0)
      return `the checkout ${repo} is not clean on \`${onto}\`, so it was not fast-forwarded: the next landing brings it up`;
    if ((await hold("merge", "--ff-only", `origin/${onto}`)).status !== 0)
      return `\`${onto}\` in ${repo} was not fast-forwarded to origin/${onto}: it holds commits upstream does not`;
    return `\`${onto}\` in ${repo} is fast-forwarded to ${(await hold("rev-parse", "HEAD")).out.trim().slice(0, 12)}`;
  });
  return await work.catch((err) => {
    if (err instanceof Refusal) return `${saidWhole(err)} In ${repo}, ${left}`;
    throw err;
  });
}
async function readAt(path10) {
  try {
    return await here().nemia.request("GET", path10);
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
var ASKED = "the implementer is asked to merge the base";
async function askedOn(id, step, n, check) {
  const asked2 = new URLSearchParams({ check, match: ASKED }).toString();
  const at = `/api/runs/${encodeURIComponent(id)}/steps/${encodeURIComponent(step)}/tries/${n}/check/output`;
  const { lines } = await readAt(`${at}?${asked2}`);
  return (lines ?? []).length > 0;
}
async function askedSoFar(id, step, check) {
  const tries = await triesOf(id, step);
  const merges = sentOf(tries).length;
  const earlier = tries.filter((t) => t?.current !== true && t?.cause !== "merge" && typeof t?.try === "number");
  const asked2 = await Promise.all(earlier.map(async (t) => await askedOn(id, step, t?.try, check)));
  return merges + asked2.filter(Boolean).length;
}
async function mergeAsked(id, words) {
  const { nemia, factory } = here();
  try {
    const path10 = `/api/namespaces/${encodeURIComponent(factory)}/runs/${encodeURIComponent(id)}/refresh`;
    await nemia.request("POST", path10, { base: true, ...words === void 0 ? {} : { message: words } });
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
  const refusal4 = await mergeAsked(id, met.said);
  if (refusal4 !== void 0) return person(`${refused.message}
Sending the work back was refused: ${refusal4}`, [recheck({ id, step })]);
  return {
    status: "Unknown",
    reason: SENT_BACK,
    message: `${metSaid(met)}: sent back to the implementer (${sent.length + 1} of ${SEND_BACKS}), and review reads what changed, before the landing tries again`
  };
}
var metSaid = (met) => met.cause === "red" || met.said !== void 0 ? (met.said ?? "").split("\n")[0].replace(/\.$/, "") : `the work conflicts with the base${met.conflicts.length ? ` in ${met.conflicts.join(", ")}` : ""}`;
async function retriedBack(id, step, check, refused, how) {
  const sent = await askedSoFar(id, step, check);
  if (sendBackWrite({ cause: "conflict", sent }) === "refuse")
    return {
      status: "False",
      unblock: "person",
      reason: refused.reason,
      message: `${refused.message}
${sent} merges of the base were asked of the implementer for this run already, the most.`,
      remedies: askAgain({ id, step })
    };
  return {
    status: "False",
    unblock: "retry",
    reason: refused.reason,
    message: `${refused.message}
${how}
${ASKED} on its next try (merge ${sent + 1} of ${SEND_BACKS}).`
  };
}

// dispatch.ts
var runsAt = async (cwd, sha) => await hinted(cwd, "run", "list", "--commit", sha, "--json", "databaseId,workflowName,status,event,createdAt");
var stuckIn = (runs2, bound) => Array.isArray(runs2) && !runs2.some((r) => r.event === "workflow_dispatch") && runs2.some((r) => (r.status ?? "").toLowerCase() === "queued" && Date.now() - Date.parse(r.createdAt ?? "") >= bound * 1e3);
async function fileOf(cwd, id) {
  const at = (await hinted(cwd, "api", `repos/{owner}/{repo}/actions/runs/${id}`))?.path;
  return at ? (at.split("@")[0] ?? at).split("/").pop() : void 0;
}
function requiredInputs(yaml) {
  const lines = yaml.split("\n").filter((line) => line.trim() && !line.trim().startsWith("#"));
  const indent = (line) => line.search(/\S/);
  const under = (at) => {
    const out = [];
    for (let i = at + 1; i < lines.length && indent(lines[i] ?? "") > indent(lines[at] ?? ""); i++) out.push(i);
    return out;
  };
  const key = (at, word) => new RegExp(`^\\s*${word}:\\s*(?:#.*)?$`).test(lines[at] ?? "");
  const dispatch = lines.findIndex((_, at) => key(at, "workflow_dispatch"));
  const inputs = dispatch === -1 ? void 0 : under(dispatch).find((at) => key(at, "inputs"));
  const listed2 = inputs === void 0 ? [] : under(inputs);
  const child = Math.min(...listed2.map((at) => indent(lines[at] ?? "")));
  const names = [];
  let current;
  for (const at of listed2) {
    const line = lines[at] ?? "";
    if (indent(line) === child) current = /^\s*["']?([\w-]+)["']?:/.exec(line)?.[1];
    else if (current && /^\s*required:\s*true\b/.test(line) && !names.includes(current)) names.push(current);
  }
  return names;
}
async function dispatchStuck(cwd, sha, branch) {
  const lines = [];
  const reached2 = { refused: false, dispatched: false };
  const handled = /* @__PURE__ */ new Set();
  for (const r of await runsAt(cwd, sha) ?? []) {
    const name = r.workflowName ?? "";
    if ((r.status ?? "").toLowerCase() !== "queued" || r.event === "workflow_dispatch" || r.databaseId === void 0 || handled.has(name))
      continue;
    const id = String(r.databaseId);
    const jobs = await jobsOf(cwd, id);
    if (!jobs) {
      reached2.refused = true;
      lines.push(`  not dispatched: run ${id} of ${name} is queued, and its jobs could not be read`);
      continue;
    }
    if (jobs.some((job) => (job.status ?? "").toLowerCase() !== "queued")) continue;
    handled.add(name);
    const file = await fileOf(cwd, id) ?? name;
    const command = `gh workflow run ${file} --ref ${branch}`;
    if ((await read(cwd, "workflow", "run", file, "--ref", branch)).status === 0) {
      reached2.dispatched = true;
      lines.push(`  dispatched ${name} once (\`${command}\`): its run ${id} on this head was queued with no job started`);
      continue;
    }
    const yaml = await read(cwd, "workflow", "view", file, "--yaml", "--ref", branch);
    const inputs = yaml.status === 0 ? requiredInputs(yaml.out) : [];
    reached2.refused = true;
    lines.push(
      `  not dispatched: run ${id} of ${name} is queued with no job started, which no re-run or cancel frees, and \`${command}\` failed.`,
      `  Dispatch it on the branch yourself, giving the workflow a \`workflow_dispatch\` trigger first where it has none:`,
      `  ${[command, ...inputs.map((input) => `-f ${input}=<value>`)].join(" ")}`
    );
  }
  const state = reached2.refused ? "Stuck" : reached2.dispatched ? "Dispatched" : "Queued";
  return { lines, state };
}

// ci.ts
var CI_RED = "CiRed";
var NAMED_JOBS = 5;
var waitNode = (step) => step.workspace === null || step.branch === null;
var STUCK_SECONDS = 900;
async function tipOf(a) {
  const ran = await run("git", ["rev-parse", "--verify", "-q", `refs/heads/${a.branch}`], a.cwd);
  return ran.status === 0 ? ran.out.trim() : void 0;
}
var standingOn = (prs) => {
  const merged2 = prs.filter((pr) => pr.state === "MERGED");
  const open = prs.filter((pr) => pr.state === "OPEN");
  return merged2.length === 1 ? merged2[0] : merged2.length === 0 && open.length === 1 ? open[0] : void 0;
};
var pullOf = (pr) => {
  if (pr === void 0) return "none";
  if (pr.state === "MERGED") return "merged";
  return (pr.mergeable ?? "").toUpperCase() === "CONFLICTING" ? "conflicting" : "open";
};
var absentSaid = (branch, prs) => {
  const merged2 = prs.filter((pr) => pr.state === "MERGED").length;
  const open = prs.filter((pr) => pr.state === "OPEN").length;
  if (merged2 > 1)
    return { reason: "Several", message: `${merged2} pull requests of \`${branch}\` are merged: a person says which landed` };
  if (open > 1)
    return { reason: "Several", message: `${open} pull requests of \`${branch}\` are open, and CI judges one: close the others` };
  return {
    reason: "Missing",
    message: `no pull request of \`${branch}\` is open: the condition \`pushed\` opens it, so it was closed since, or a person opens it again`
  };
};
var RETRY = "  Merge the base into the run's branch, resolve the conflicts, commit, and open the round again:\n  git merge main-worktree/HEAD";
var conflictSaid = (pr, check) => `GitHub says #${pr.number} at ${short(pr.headRefOid)} conflicts with its base \`${pr.baseRefName}\`, and it runs no \`pull_request\` workflow on a conflicting head, so no \`${check}\` would come.`;
function refusedFixes(a, err, cwd) {
  const at = { id: a.id, step: a.step.name };
  const fixes = mended(at, err.mend ?? MENDS.git(cwd));
  if (!(err instanceof FailedOnConflict)) return fixes;
  const [back] = waitNode(a.step) ? sendBack(at, true) : askAgain(at);
  return [back, ...fixes];
}
async function refreshed(a, pr, given2) {
  const cwd = a.step.workspace ?? a.cwd;
  return await inFolder(cwd, async () => {
    let lacks;
    try {
      lacks = await lacksBase(pr.baseRefName, pr.headRefOid);
    } catch (err) {
      if (err instanceof Refusal && !(err instanceof LinkLeft)) throw new Unread(err.message);
      throw err;
    }
    if (!lacks)
      return {
        status: "Unknown",
        reason: "Refreshed",
        message: `GitHub says #${pr.number} conflicts with \`${pr.baseRefName}\`, but ${short(pr.headRefOid)} holds it: waiting for GitHub to compute the merge again`
      };
    try {
      const head = await refresh({
        run: a.id,
        pr: pr.number,
        branch: pr.headRefName,
        tip: pr.headRefOid,
        onto: pr.baseRefName,
        command: given2.refresh,
        derives: given2.derives,
        install: given2.install,
        installMemory: given2.installMemory
      });
      return {
        status: "Unknown",
        reason: "Refreshed",
        message: `#${pr.number} conflicted with \`${pr.baseRefName}\` only in files the factory derives: the base is merged into \`${pr.headRefName}\` and refreshed (\`${given2.refresh}\`), ${short(head)} is pushed, and CI judges it`
      };
    } catch (err) {
      if (!(err instanceof Refusal) || err instanceof Unread) throw err;
      const message = `#${pr.number} at ${short(pr.headRefOid)} did not take its base in: ${err.message}`;
      if (err instanceof Unmerged && waitNode(a.step)) {
        await forwarded(a.repo, pr.baseRefName);
        return await sentBack(a.id, a.step.name, { cause: "conflict", conflicts: err.files }, { message, reason: "RefreshRefused" });
      }
      if (err instanceof Unmerged) return await retriedBack(a.id, a.step.name, a.check, { message, reason: "RefreshRefused" }, RETRY);
      const remedies = refusedFixes(a, err, cwd);
      return { status: "False", reason: "RefreshRefused", message, unblock: "person", remedies };
    }
  });
}
async function readCi(a, pr, check) {
  const entries = await afterRerun(a.cwd, await timedOut(a.cwd, latest(pr.statusCheckRollup ?? []), check), check);
  const ourEntries = named2(entries, check);
  const found = ciOf(entries, check);
  const ci = found === "absent" && !await declaresAt(a.cwd, pr.headRefOid) && !await declaresAt(a.cwd, pr.baseRefName) ? "undeclared" : found;
  const none = { red: "again", line: "" };
  const red = ci === "failed" ? await redOf(a.cwd, ourEntries, entries, check) : none;
  const stuck = ci === "absent" && a.was.reason !== "Stuck" && stuckIn(await runsAt(a.cwd, pr.headRefOid), seconds("WF_CI_STUCK_SECONDS", STUCK_SECONDS));
  return { ci, entries, ourEntries, red, stuck };
}
async function judgeHead(a, given2) {
  const { check } = given2;
  const prs = await pullsOf(a.cwd, a.branch);
  const pr = standingOn(prs);
  const pull = pullOf(pr);
  const tip = await tipOf(a);
  const ours = pr !== void 0 && (tip === void 0 || tip === pr.headRefOid);
  const refreshes = given2.refresh !== "" && a.step.workspace !== null;
  const base2 = { pull, refreshes, ours, ci: "absent", red: "again", stuck: false };
  if (pr === void 0) return headWrite(base2) === "wait" ? { status: "Unknown", ...absentSaid(a.branch, prs) } : void 0;
  const first = headWrite(base2);
  if (pull === "merged")
    return first === "pass" ? { status: "True", reason: "Merged", ...about(pr), message: `#${pr.number} is merged: ${pr.url}` } : void 0;
  if (first === "nothing") return void 0;
  if (first === "refresh") return { ...await refreshed(a, pr, given2), ...about(pr) };
  if (first === "refuse") {
    const refused = { message: conflictSaid(pr, check), reason: "Conflicting" };
    if (!waitNode(a.step))
      return {
        status: "False",
        ...refused,
        ...about(pr),
        message: `${refused.message}${RETRY.replace(/^ {2}/, " ")}`,
        unblock: "retry"
      };
    await forwarded(a.repo, pr.baseRefName);
    return { ...await sentBack(a.id, a.step.name, { cause: "conflict", conflicts: [] }, refused), ...about(pr) };
  }
  const read2 = await readCi(a, pr, check);
  const act = headWrite({ ...base2, ci: read2.ci, red: read2.red.red, stuck: read2.stuck });
  const head = `\`${check}\` at ${short(pr.headRefOid)} of #${pr.number}`;
  return await headSaid(a, act, { pr, head, check, ...read2 });
}
var headPassSaid = ({ pr, ci, head }) => ci === "undeclared" ? `neither ${short(pr.headRefOid)} nor \`${pr.baseRefName}\` declares a CI workflow under .github/workflows, so no context will come: the local check judged it` : `${head} passed: ${pr.url}`;
function headWaitSaid({ pr, ci, ourEntries, head, check }) {
  const states = ourEntries.map(
    (entry) => pending(entry) ? (entry.status ?? entry.state ?? "").toLowerCase() : verdict(entry).toLowerCase()
  );
  const checks = linkOf(ourEntries[0] ?? {}) || `${pr.url}/checks`;
  if (ci === "superseded")
    return `${head} has no verdict of its own: ${states.join(", ")}. A person re-runs it at ${checks}, or pushes again`;
  if (ci === "pending") return `${head} is still ${states.join(", ")}: ${checks}`;
  return `${head}: no context was reported yet, and \`${check}\` is the one context the base branch requires: ${pr.url}/checks`;
}
var rerunning = ({ was }, { ci, pr }) => (ci === "pending" || ci === "absent") && was.reason === "Rerunning" && headNamed(was.message ?? "") === short(pr.headRefOid);
var pageOf = ({ pr, ourEntries }) => linkOf(ourEntries[0] ?? {}) || `${pr.url}/checks`;
async function headSaid(a, act, r) {
  const { pr } = r;
  if (act === "pass") {
    const reason = r.ci === "undeclared" ? "Skipped" : "Passed";
    return { status: "True", reason, ...about(pr), message: headPassSaid(r) };
  }
  if (act === "dispatch") {
    const done = await dispatchStuck(a.cwd, pr.headRefOid, a.branch);
    const message = [`${r.head} was queued by GitHub and never started:`, ...done.lines].join("\n");
    return { status: "Unknown", reason: done.state, ...about(pr, `${pr.url}/checks`), message };
  }
  if (act === "rerun") {
    const again = await rerunOnce(r.ourEntries, a.cwd);
    if (!again?.runs.length) {
      const remedies = mended({ id: a.id, step: a.step.name }, MENDS.rerun(pageOf(r)));
      return { ...(await falsely(a, r, again?.lines ?? [])).left, status: "False", unblock: "recheck", remedies };
    }
    const done = `${r.head} was red on ${jobsSaid(await failedIn(a, r.entries), r.ourEntries, r.check)}, and its failed jobs are re-run once (run ${again.runs.join(", ")})`;
    const message = [done, r.red.line, ...again.lines].join("\n");
    return { status: "Unknown", reason: "Rerunning", ...about(pr, pageOf(r)), message };
  }
  if (act === "refuse")
    return waitNode(a.step) ? await redSentBack(a, r) : { ...(await falsely(a, r, [])).asked, status: "False", unblock: "retry" };
  if (act === "wait" && rerunning(a, r)) return void 0;
  if (act === "wait" && !(a.was.reason === "Stuck" && r.ci === "absent"))
    return {
      status: "Unknown",
      reason: waitState(r.ci, r.ourEntries.map(startedOf)),
      ...about(pr, pageOf(r)),
      message: headWaitSaid(r)
    };
  return void 0;
}
async function redSentBack(a, r) {
  const { asked: asked2, left } = await falsely(a, r, []);
  const { message, reason, subject, link } = left;
  await forwarded(a.repo, r.pr.baseRefName);
  const sent = await sentBack(a.id, a.step.name, { cause: "red", said: asked2.message }, { message, reason });
  return { ...sent, subject, link: sent.reason === SENT_BACK ? r.pr.url : link };
}
var failedIn = async (a, entries) => {
  const red = entries.filter((entry) => !pending(entry) && verdict(entry) !== PASSED);
  return (await Promise.all(red.map(async (entry) => await jobsFailing(a.cwd, entry)))).flat();
};
function jobsSaid(failed, ours, check) {
  const names = [...new Set(failed.map(nameOf))].filter((name) => name !== check);
  if (!names.length) return ours.map(verdict).join(", ").toLowerCase();
  return `${names.slice(0, NAMED_JOBS).join(", ")}${names.length > NAMED_JOBS ? ` and ${names.length - NAMED_JOBS} more` : ""}`;
}
async function falsely(a, r, rerun) {
  const { pr, ourEntries, entries, red, check } = r;
  const failed = await failedIn(a, entries);
  const base2 = await baseRed(a.cwd, pr, check);
  const said = (session) => ({
    reason: "Failed",
    ...about(pr, pageOf(r)),
    message: [
      `${check} failed at ${short(pr.headRefOid)} of #${pr.number}: ${jobsSaid(failed, ourEntries, check)}.`,
      ...red.line ? [red.line] : [],
      ...session && red.red === "change" ? ["  A failing line this change did not touch (a flaky test) is said so in the sign-off."] : [],
      ...rerun,
      ...base2.why,
      ...session ? base2.how : [],
      `  The Actions URL: ${pageOf(r)}`,
      `  The jobs that did not pass${session ? " (read why through the GitHub server: `actions_list`, `get_job_logs`)" : ""}:`,
      ...listing(failed)
    ].join("\n")
  });
  return { asked: said(true), left: said(false) };
}
var headNamed = (message) => /\bat `?([0-9a-f]{12})\b/.exec(message.split("\n")[0] ?? "")?.[1];
async function tipAgainst(a, pr, tip) {
  if (pr === void 0 || tip === void 0) return "apart";
  if (tip === pr.headRefOid) return "head";
  return (await run("git", ["merge-base", "--is-ancestor", pr.headRefOid, tip], a.cwd)).status === 0 ? "ahead" : "apart";
}
function judgedAgainst(head, tip) {
  if (head === void 0 || tip === void 0) return "unsaid";
  return tip.startsWith(head) ? "same" : "other";
}
async function rejudged(a, landed) {
  const { status, message } = a.was;
  const redAtLanding = landed?.condition?.status === "Unknown" && landed.condition.reason === CI_RED;
  const tip = await tipOf(a);
  const head = headNamed(message ?? "");
  const judgedAt = judgedAgainst(head, tip);
  if (status !== "True" && status !== "False" || (status === "False" ? judgedAt !== "other" : !redAtLanding)) return void 0;
  const pr = standingOn(await pullsOf(a.cwd, a.branch));
  const act = rejudgeWrite({ status, judged: judgedAt, pull: pullOf(pr), tip: await tipAgainst(a, pr, tip), redAtLanding });
  if (act === "nothing") return void 0;
  if (act === "push") {
    const push = await pushTo(a.cwd, tip ?? "", a.branch);
    if (push.status !== 0) throw new Refusal(`the commits made on ${a.branch} since ${head} could not be pushed: ${push.err}`);
    return void 0;
  }
  const at = pr?.state === "MERGED" ? `#${pr.number} is merged` : `the branch is at ${short(tip ?? "")}`;
  const said = status === "False" ? `ci was not green at ${head}, and ${at}` : "The landing found ci red after it passed";
  return { status: "Unknown", reason: "Rejudged", ...pr ? about(pr) : {}, message: `${said}: it is judged again.` };
}
var askedOf = ({ served, step: name, was }, cwd) => {
  const step = served.status.steps.find((one) => one.name === name);
  const branch = branchOf(served);
  if (step === void 0 || branch === void 0) throw new Unread("no result branch or workspace to read GitHub from");
  return {
    id: served.metadata.name,
    step,
    cwd,
    branch,
    repo: served.spec.repo,
    was,
    check: waitOn(step, "ci")?.name ?? "ci"
  };
};
var folderOfStep = (name) => (served) => served.status.steps.find((one) => one.name === name)?.workspace ?? folderOf(served);
var ciFor = (call, given2) => answered("ci", call, folderOfStep(call.step.name), async (judging) => {
  const a = askedOf(judging, here().cwd);
  if (!decidedIn(judging.was)) return await orNotRun(() => judgeHead(a, given2));
  return waitNode(a.step) ? await rejudged(a, waitOn(a.step, "landed")) : void 0;
});

// base-ci.ts
async function mergeOf(a) {
  const prs = (await pullsOf(a.cwd, a.branch)).filter((pr2) => pr2.state === "MERGED");
  if (prs.length > 1)
    return {
      said: {
        reason: "Several",
        message: `${prs.length} pull requests of \`${a.branch}\` are merged: a person says which landed`
      }
    };
  const pr = prs[0];
  if (!pr) return { said: { reason: "Unmerged", message: `no pull request of \`${a.branch}\` is merged yet` } };
  const oid = pr.mergeCommit?.oid;
  if (!oid)
    return {
      said: { reason: "Missing", ...about(pr), message: `#${pr.number} is merged but names no merge commit: read ${pr.url}` }
    };
  const parents = (await api(a.cwd, `commits/${oid}`)).parents ?? [];
  if (parents.length < 2)
    return {
      said: {
        reason: "Squashed",
        ...about(pr),
        message: `#${pr.number} landed as ${short(oid)}, which has ${parents.length} parent and not the two a merge commit has: it was squashed or rebased, and a person says what to do`
      }
    };
  return { pr, oid };
}
var treeOf = async (cwd, sha) => (await api(cwd, `commits/${sha}`)).commit?.tree?.sha;
async function tipAt(cwd, oid, onto, check) {
  try {
    const sha = (await api(cwd, `commits/${onto}`)).sha;
    if (!sha || sha === oid) return { read: "none" };
    const compared = (await api(cwd, `compare/${oid}...${sha}`)).status;
    if (compared !== "ahead" && compared !== "identical") return { read: "none" };
    const entries = latest(await entriesAt(cwd, sha));
    const seen = ciOf(entries, check);
    return { read: seen === "passed" ? "passed" : seen === "failed" ? "failed" : "none", sha, entries };
  } catch (err) {
    if (err instanceof Refusal) return { read: "none" };
    throw err;
  }
}
async function judgeMerge(a, check, waits) {
  const base2 = {
    waits,
    merged: false,
    sameTree: false,
    ci: "absent",
    red: "again",
    tip: "none"
  };
  if (!waits)
    return {
      status: "True",
      reason: "Skipped",
      message: `\`${check}\` at the merge on the base branch was not waited on: the factory's \`landingWaitsOnCi\` is false`
    };
  const found = await mergeOf(a);
  if (found.said !== void 0) return { status: "Unknown", ...found.said };
  const { pr, oid } = found;
  const at = `\`${check}\` on \`${pr.baseRefName}\` at ${short(oid)}, the merge of #${pr.number}`;
  const sameTree = await treeOf(a.cwd, oid) === await treeOf(a.cwd, pr.headRefOid);
  if (sameTree) {
    const act2 = mergeWrite({ ...base2, merged: true, sameTree });
    return await mergeSaid(a, act2, {
      pr,
      oid,
      at,
      check,
      entries: [],
      ours: [],
      red: "again",
      ci: "passed",
      tip: { read: "none" },
      sameTree
    });
  }
  const read2 = await readMerge(a, pr, oid, check);
  const act = mergeWrite({ ...base2, merged: true, sameTree, ci: read2.ci, red: read2.red, tip: read2.tip.read });
  return await mergeSaid(a, act, { pr, oid, at, check, sameTree, ...read2 });
}
async function readMerge(a, pr, oid, check) {
  const entries = await afterRerun(a.cwd, latest(await entriesAt(a.cwd, oid)), check);
  const ours = named2(entries, check);
  const found = ciOf(entries, check);
  const parent = (await api(a.cwd, `commits/${oid}`)).parents?.[0]?.sha ?? `${oid}^1`;
  const ci = found === "absent" && !await declaresAt(a.cwd, oid) && !await declaresAt(a.cwd, parent) ? "undeclared" : found;
  const tip = ci === "failed" || ci === "superseded" ? await tipAt(a.cwd, oid, pr.baseRefName, check) : { read: "none" };
  const red = ci === "failed" && await firstAttempt(a.cwd, ours) ? "rerun" : "again";
  return { entries, ours, ci, tip, red };
}
var mergePassSaid = ({ pr, oid, at, tip, ci, sameTree }) => {
  if (sameTree)
    return `${at} was not waited on again: it has the same tree as ${short(pr.headRefOid)}, the head \`ci\` judged before the merge`;
  if (ci === "undeclared")
    return `${short(oid)} declares no CI workflow under .github/workflows, nor does its base, so nothing will report a context on the base branch`;
  return ci === "passed" ? `${at} passed` : `${at} has no green verdict of its own, and the base's tip ${short(tip.sha ?? "")}, which holds it, passed`;
};
function mergeWaitSaid({ pr, oid, at, check, ours, ci }) {
  const states = ours.map((entry) => pending(entry) ? (entry.status ?? entry.state ?? "").toLowerCase() : verdict(entry).toLowerCase());
  if (ci === "pending") return `${at} is still ${states.join(", ")}: ${linkOf(ours[0] ?? {})}`;
  if (ci === "superseded")
    return `${at} was cancelled, most likely replaced by a newer run of the base's CI; no later commit of the base that holds it has a verdict yet`;
  return `no \`${check}\` was reported on \`${pr.baseRefName}\` at ${short(oid)}, the merge of #${pr.number} yet. Either CI does not run it on pushes to \`${pr.baseRefName}\`, and the factory sets \`landingWaitsOnCi\` false (\`nemia factory upgrade <factory> --set landingWaitsOnCi=false\`), or it has not reported yet`;
}
async function mergeSaid(a, act, r) {
  const { pr, oid, at, check, entries, ours, tip } = r;
  const l = { number: pr.number, url: pr.url, oid, onto: pr.baseRefName, check };
  const stopped = { id: a.id, step: a.step };
  const job = about(pr, linkOf(ours[0] ?? {}));
  if (act === "pass") {
    const reason = !r.sameTree && r.ci === "undeclared" ? "Skipped" : "Passed";
    return { status: "True", reason, ...about(pr), message: mergePassSaid(r) };
  }
  if (act === "rerun") {
    const again = await rerunOnce(ours, a.cwd);
    if (again?.runs.length)
      return {
        status: "Unknown",
        reason: "Rerunning",
        ...job,
        message: `${at} was red, and the failed jobs of run ${again.runs.join(", ")} were re-run once`
      };
    return {
      status: "False",
      reason: "Failed",
      ...job,
      message: reddened(l, oid, entries, void 0, again?.lines ?? [], false).join("\n"),
      unblock: "recheck",
      remedies: mended(stopped, MENDS.rerun(job.link))
    };
  }
  if (act === "refuse") {
    const red = r.ci === "superseded" ? tip.sha ?? oid : oid;
    const refused = r.ci === "superseded" ? reddened(l, red, tip.entries ?? [], noVerdict(ours)) : reddened(l, red, entries, void 0, [], true);
    return {
      status: "False",
      reason: "Failed",
      ...job,
      message: refused.join("\n"),
      unblock: r.ci === "superseded" ? "recheck" : "person",
      remedies: mended(stopped, MENDS.baseRed(pr.baseRefName, `${commitUrl(l, red)}/checks`))
    };
  }
  return { status: "Unknown", reason: waitState(r.ci, ours.map(startedOf)), ...job, message: mergeWaitSaid(r) };
}
var baseCiOf = (call, given2) => answered("base-ci", call, folderOfStep(call.step.name), async ({ served, step }) => {
  const branch = branchOf(served);
  if (branch === void 0) throw new Unread("no result branch or workspace to read GitHub from");
  const a = { id: served.metadata.name, step, cwd: here().cwd, branch };
  return await judgeMerge(a, given2.check, given2.waits);
});

// given.ts
var SETTINGS = {
  ciCheck: "string",
  landingWaitsOnCi: "boolean",
  landingRefresh: "string",
  landingDerives: "string",
  landingInstall: "string",
  landingInstallMemoryRequest: "string",
  landingParallel: "boolean",
  pullRequestLabels: "string"
};
var givenOf = (s) => ({
  check: s.ciCheck.trim(),
  waits: s.landingWaitsOnCi,
  labels: s.pullRequestLabels.trim(),
  refresh: s.landingRefresh.trim(),
  derives: s.landingDerives.trim(),
  install: s.landingInstall.trim(),
  installMemory: s.landingInstallMemoryRequest.trim(),
  parallel: s.landingParallel
});

// ../landing/accepted.ts
function gatesBefore(run3, land) {
  const before = /* @__PURE__ */ new Set();
  const waiting = [land];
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
var acceptedAt = (gates, head) => gates.every(({ files }) => files.head === head) && owedIn(gates).length === 0;
var unheldBy = async ({ files }, named3) => {
  const { head } = files;
  if (head === null) return [...named3];
  const held3 = await Promise.all(named3.map(async ({ tip }) => await descends(tip, head)));
  return named3.filter((_, i) => !held3[i]);
};
var unheldOf = async (gates, named3) => [
  ...new Set((await Promise.all(gates.map(async (gate) => await unheldBy(gate, named3)))).flat().map((it) => it.branch))
];
var differing = async (from, to) => (await git(`what differs between ${from.slice(0, 12)} and ${to.slice(0, 12)}`, "diff", "--name-only", "--no-renames", "-z", from, to)).split("\0").filter(Boolean);
async function blendedWith(gates, onto, head) {
  const asked2 = [...new Set(gates.flatMap(({ files }) => [...files.items, ...files.kept ?? []].map((it) => it.path)))];
  if (asked2.length === 0) return [];
  const fork = await git(`where ${head.slice(0, 12)} forked from ${onto}`, "merge-base", onto, head);
  const read2 = await Promise.all([differing(fork, onto), differing(fork, head), differing(onto, head)]);
  const [theirs, ours, apart] = read2.map((paths) => new Set(paths));
  return asked2.filter((path10) => theirs?.has(path10) && ours?.has(path10) && apart?.has(path10)).sort();
}
var NAMED2 = 10;
var filesSaid = (paths) => `${paths.slice(0, NAMED2).join(", ")}${paths.length > NAMED2 ? ` and ${paths.length - NAMED2} more` : ""}`;
async function awaitingFiles(id, gates, named3) {
  const owed = owedIn(gates);
  const steps = gates.map(({ step }) => step).join(", ");
  if (owed.length)
    return {
      reason: "AwaitingFiles",
      owed: true,
      message: `${owed.length} ${owed.length === 1 ? "file waits" : "files wait"} for a yes at the gate of ${steps}: ${filesSaid(owed)}. Nothing lands until each is accepted: nemia decide ${id}`
    };
  const unheld = await unheldOf(gates, named3);
  return {
    reason: "AwaitingFiles",
    owed: false,
    message: `the gate of ${steps} has not read ${unheld.map((it) => `\`${it}\``).join(", ") || "the head that would land"} as it is now: Nemia's next pass reads the branch it asks about, and a person merges any other branch of the run into that one`
  };
}

// pull.ts
var MERGEABLE = "MERGEABLE";
var ghHere = async (...args) => await gh(here().cwd, ...args);
async function origin() {
  if ((await run("git", ["remote", "get-url", "origin"])).status !== 0)
    throw new Refusal(
      "this repository has no `origin` remote, and the pull request is merged on it: see `git remote -v`, and add it with `git remote add origin <address>`"
    );
}
var FIELDS = "number,url,state,isDraft,baseRefName,headRefName,headRefOid,mergeable,mergeCommit";
async function standing(id) {
  const text = await ghHere("pr", "list", "--state", "all", "--limit", "100", "--json", FIELDS);
  const all = parsed("the pull requests", text).filter((pr) => pr.headRefName?.startsWith(`wf/${id}/`));
  const inState = (state) => all.filter((pr) => (pr.state ?? "").toUpperCase() === state);
  return { all, merged: inState("MERGED"), open: inState("OPEN") };
}
async function pullOf2(id, onto) {
  const { merged: merged2, open } = await standing(id);
  if (merged2.length > 1 || open.length > 1 || merged2.length === 1 && open.length === 1)
    return {
      pull: "other",
      reason: "SeveralPullRequests",
      why: `the run has ${merged2.length} merged and ${open.length} open pull requests, and a run lands one`,
      mend: merged2.length > 1 ? MENDS.severalMerged(merged2[0], `wf/${id}/`, onto) : MENDS.several(open[0], `wf/${id}/`)
    };
  if (merged2.length === 1) {
    const oid = merged2[0].mergeCommit?.oid;
    if (!oid)
      return {
        pull: "other",
        reason: "Missing",
        about: merged2[0],
        why: `#${merged2[0].number} is merged but names no merge commit`,
        mend: MENDS.noMergeCommit(merged2[0])
      };
    await fetched();
    const parents = await run("git", ["rev-list", "--parents", "-n", "1", oid]);
    if (parents.status !== 0)
      throw new Unread(`${short(oid)}, the merge commit of #${merged2[0].number}, is not in this repository after a fetch`);
    if (parents.out.trim().split(" ").length - 1 < 2)
      return {
        pull: "other",
        reason: "Squashed",
        about: merged2[0],
        why: `#${merged2[0].number} landed as ${short(oid)}, which is not a merge commit: it was squashed or rebased`,
        mend: MENDS.squashed(merged2[0], onto)
      };
    return { pull: "merged", pr: merged2[0], oid };
  }
  if (open.length === 1) {
    const conflicts = (open[0].mergeable ?? "").toUpperCase() === "CONFLICTING";
    return { pull: conflicts ? "conflicting" : "open", pr: open[0] };
  }
  return { pull: "none" };
}
function aboutOf(found) {
  const pr = "pr" in found ? found.pr : "about" in found ? found.about : void 0;
  return pr ? { subject: `#${pr.number}`, link: pr.url } : {};
}
async function ownWhy(pr, onto, named3) {
  const said = (why, mend) => ({ why, mend });
  if (pr.isDraft) return said(`#${pr.number} is a draft`, MENDS.draft(pr));
  if (pr.baseRefName !== onto)
    return said(`#${pr.number} is based on \`${pr.baseRefName}\`, not on the base branch \`${onto}\``, MENDS.otherBase(pr, onto));
  const mine = named3.find((it) => it.branch === pr.headRefName);
  if (!mine)
    return said(`#${pr.number}'s head is \`${pr.headRefName}\`, which this checkout has no branch of`, MENDS.noBranch(pr, pr.headRefName));
  if (pr.headRefOid !== mine.tip) {
    const stands2 = await ancestry(pr.headRefOid, mine.tip);
    return said(
      `#${pr.number} has ${pr.headRefOid.slice(0, 12)} as its head and \`${mine.branch}\` is at ${mine.tip.slice(0, 12)} here (${stands2})`,
      MENDS.apart(pr, mine.branch)
    );
  }
  return void 0;
}
var ciAtCommit = async (sha, base2) => declaresCi(await workflowsAt(sha)) || declaresCi(await workflowsAt(base2));
var workflowsAt = async (rev) => (await git(`the files of ${rev.slice(0, 12)}`, "ls-tree", "-r", "--name-only", rev, "--", ".github/workflows")).split("\n");
async function pastHeadOf(pr, onto, named3) {
  if (pr.isDraft || pr.baseRefName !== onto) return false;
  const mine = named3.find((it) => it.branch === pr.headRefName);
  if (!mine || mine.tip === pr.headRefOid) return false;
  return await descends(pr.headRefOid, mine.tip);
}
async function pushedPast(pr, named3) {
  const mine = named3.find((it) => it.branch === pr.headRefName);
  if (!mine || mine.tip === pr.headRefOid) return false;
  if (!await descends(pr.headRefOid, mine.tip)) return false;
  const remote = await run("git", ["ls-remote", "origin", `refs/heads/${mine.branch}`]);
  return remote.status === 0 && remote.out.trim().split(/\s+/)[0] === mine.tip;
}
async function ciAt(pr, check) {
  const at = pr.headRefOid.slice(0, 12);
  const said = (ci, words) => ({ ci, words });
  if (!await ciAtCommit(pr.headRefOid, pr.baseRefName))
    return said("green", `${at} declares no CI workflow, nor does its base: no context was waited on`);
  const text = await ghHere("pr", "view", String(pr.number), "--json", "statusCheckRollup");
  const entries = latest(parsed(`the checks of #${pr.number}`, text).statusCheckRollup ?? []);
  const ours = entries.filter((entry) => (entry.name ?? entry.context ?? "") === check);
  if (ours.length === 0) return said("pending", `no \`${check}\` context is reported for #${pr.number} at ${at} yet`);
  const unpassed = ours.filter((entry) => pending(entry) || verdict(entry) !== PASSED);
  const red = unpassed.filter((entry) => !pending(entry));
  if (red.length)
    return said(
      red.every((entry) => verdict(entry) === "CANCELLED") ? "cancelled" : "red",
      `\`${check}\` for #${pr.number} is ${red.map((entry) => verdict(entry).toLowerCase() || "without a verdict").join(", ")} at ${at}`
    );
  if (unpassed.length)
    return said(
      "pending",
      `\`${check}\` for #${pr.number} is still ${unpassed.map((entry) => (entry.status ?? entry.state ?? "").toLowerCase()).join(", ")} at ${at}`
    );
  return said("green", `\`${check}\` passed at ${at}`);
}
var QUEUE_QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      id
      mergeQueue { configuration { mergeMethod } }
      mergeQueueEntry { position state estimatedTimeToMerge }
      timelineItems(last: 1, itemTypes: [ADDED_TO_MERGE_QUEUE_EVENT, REMOVED_FROM_MERGE_QUEUE_EVENT]) {
        nodes { __typename ... on RemovedFromMergeQueueEvent { reason } }
      }
    }
  }
}`;
async function queueOf(number) {
  const text = await ghHere(
    "api",
    "graphql",
    "-F",
    "owner={owner}",
    "-F",
    "name={repo}",
    "-F",
    `number=${number}`,
    "-f",
    `query=${QUEUE_QUERY}`
  );
  const asked2 = parsed(`the merge queue of #${number}`, text).data?.repository?.pullRequest;
  if (!asked2) throw new Refusal(`GitHub's GraphQL answered no pull request #${number}: ${text.slice(0, 200)}`);
  const last2 = asked2.timelineItems?.nodes?.[0];
  const queue = asked2.mergeQueue === null ? "none" : asked2.mergeQueue.configuration?.mergeMethod === "MERGE" ? "merge" : "other";
  return {
    id: asked2.id,
    queue,
    entry: asked2.mergeQueueEntry ?? null,
    removed: last2?.__typename === "RemovedFromMergeQueueEvent" ? { reason: last2.reason ?? null } : null
  };
}
async function derivesOf(onto, head, derives, side = "branch") {
  const paths = derives.split(/\s+/).filter(Boolean);
  if (paths.length === 0) return false;
  const read2 = await fetched();
  if (read2.status !== 0) throw new Refusal(`\`git fetch origin\` failed, so the base this landing forks from is unknown: ${read2.err}`);
  const fork = await git(`where ${head.slice(0, 12)} forked from ${onto}`, "merge-base", `origin/${onto}`, head);
  const changed = await git(
    `what ${side === "branch" ? head.slice(0, 12) : onto} changed since ${fork.slice(0, 12)}`,
    "diff",
    "--name-only",
    fork,
    side === "branch" ? head : `origin/${onto}`,
    "--",
    ...paths.map((it) => `:(glob)${it}`)
  );
  return changed !== "";
}
var placeOf = (entry) => {
  if (!entry) return "Queued";
  if (entry.state === "AWAITING_CHECKS") return "Testing";
  if (entry.state === "UNMERGEABLE") return "Unmergeable";
  if (entry.state === "QUEUED") return "Queued";
  return "Merging";
};
function standsIn(pr, onto, entry) {
  if (!entry) return `Queued as #${pr.number} to merge into ${onto}: ${pr.url}`;
  const eta = entry.estimatedTimeToMerge ? `, about ${Math.max(1, Math.round(entry.estimatedTimeToMerge / 60))} min left` : "";
  const doing = {
    QUEUED: `Queued as #${pr.number} to merge into ${onto}`,
    AWAITING_CHECKS: `Testing #${pr.number} before it merges into ${onto}`,
    MERGEABLE: `Merging #${pr.number} into ${onto}`,
    LOCKED: `Merging #${pr.number} into ${onto}`,
    UNMERGEABLE: `GitHub cannot merge #${pr.number} into ${onto} now and may remove it`
  }[entry.state];
  return `${doing}, position ${entry.position} in the queue${eta}: ${pr.url}`;
}

// standing.ts
var personal = (message, reason, remedies) => ({
  status: "False",
  message,
  unblock: "person",
  reason,
  remedies
});
async function readGithub(served) {
  const id = served.metadata.name;
  await origin();
  const onto = await base("the landing", ghHere);
  const named3 = await tips(id);
  const found = await pullOf2(id, onto);
  const pr = "pr" in found ? found.pr : void 0;
  const ownNot = pr && found.pull !== "merged" ? await ownWhy(pr, onto, named3) : void 0;
  const ours = pr !== void 0 && found.pull !== "merged" && ownNot === void 0;
  const ahead = pr !== void 0 && !ours && (found.pull === "open" || found.pull === "conflicting") && await pastHeadOf(pr, onto, named3);
  return {
    ahead,
    id,
    onto,
    named: named3,
    found,
    pr,
    ownNot,
    ours,
    repo: served.spec.repo,
    step: landStepOf(served),
    gates: gatesBefore(served, landStepOf(served))
  };
}
async function derivesNamed(r, given2) {
  const mine = r.pr && r.named.find((it) => it.branch === r.pr.headRefName);
  return mine !== void 0 && await derivesOf(r.onto, mine.tip, given2.derives);
}
async function blendedOn(r) {
  if (r.gates.length === 0 || !r.pr) return [];
  const read2 = await fetched();
  if (read2.status !== 0) throw new Unread(`\`git fetch origin\` failed, so the base the files are read against is unknown: ${read2.err}`);
  return await blendedWith(r.gates, `origin/${r.onto}`, r.pr.headRefOid);
}
var landsAlone = async (r, given2) => await derivesNamed(r, given2) || (await blendedOn(r)).length > 0;
async function besideOthers(r, given2) {
  return given2.parallel && r.found.pull === "open" && !await landsAlone(r, given2);
}
async function broughtUp(r, pr, given2, held3, status, said) {
  try {
    const head = await refresh({
      run: r.id,
      pr: pr.number,
      branch: pr.headRefName,
      tip: pr.headRefOid,
      onto: r.onto,
      command: given2.refresh,
      derives: given2.derives,
      install: given2.install,
      installMemory: given2.installMemory,
      held: held3
    });
    return { status, message: said(head), reason: "Refreshed" };
  } catch (err) {
    if (!(err instanceof Refusal) || err instanceof Unread) throw err;
    if (err instanceof Unmerged) return await sentBackOnGithub(r, err.files, { message: err.message, reason: "RefreshRefused" });
    const fixes = mended(r, err.mend ?? MENDS.git(here().cwd));
    return personal(err.message, "RefreshRefused", err instanceof FailedOnConflict ? [sendBack(r, true)[0], ...fixes] : fixes);
  }
}
async function sentBackOnGithub(r, conflicts, refused) {
  await forwarded(r.repo, r.onto);
  return await sentBack(r.id, r.step, { cause: "conflict", conflicts }, refused);
}

// landed.ts
var QUEUED_REASONS = ["Queued", "Testing", "Merging", "Unmergeable"];
var queuedIn = ({ status, reason }) => status === "Unknown" && QUEUED_REASONS.includes(reason ?? "");
var AS_IS = { current: true, holder: null };
async function landsAsIs(r, given2, queued2) {
  if (queued2) return !await blendsOnQueue(r, given2);
  return await besideOthers(r, given2) || !await lacksBase(r.onto, r.pr.headRefOid);
}
async function beforeLanding(r, given2, q, accepted, { served }, slot) {
  if (q.entry !== null) return AS_IS;
  const queued2 = q.queue !== "none";
  const needs = queued2 && await derivesNamed(r, given2);
  const holder = !needs ? null : accepted ? await slot.take(served) : await slot.look(served);
  return { current: await landsAsIs(r, given2, queued2), holder };
}
var blendsOnQueue = async (r, given2) => (await blendedOn(r)).length > 0 || await derivesNamed(r, given2) && await derivesOf(r.onto, r.pr.headRefOid, given2.derives, "base");
async function mergedAs(r, pr, how) {
  const { onto } = r;
  logged(r.id, `#${pr.number} is merged ${how}; ${await forwarded(r.repo, onto)}`);
  return { status: "True", reason: "Merged", message: `Merged as #${pr.number} into ${onto}: ${pr.url}` };
}
var MOVED = "moved";
async function mergedInTurn(r, pr, given2) {
  const { cwd } = here();
  const made = await inTurn(
    { kind: "base", of: `${sharedOf(cwd) ?? cwd} ${r.onto}` },
    async () => !await besideOthers(r, given2) && await lacksBase(r.onto, pr.headRefOid) ? MOVED : await mergedOn(r, pr)
  );
  return made === MOVED || "status" in made ? made : await mergedAs(r, made.merged, made.how);
}
async function mergedOn(r, pr) {
  const said = parsed(
    `#${pr.number}`,
    await ghHere("pr", "view", String(pr.number), "--json", "title,body")
  );
  const merged2 = await run("gh", [
    "pr",
    "merge",
    String(pr.number),
    "--merge",
    "--match-head-commit",
    pr.headRefOid,
    "--subject",
    said.title,
    "--body",
    said.body
  ]);
  if (merged2.status === 0) return { merged: pr, how: `with a merge commit, its head at ${short(pr.headRefOid)}` };
  const now = await pullOf2(r.id, r.onto);
  if (now.pull === "merged") return { merged: now.pr, how: `as ${short(now.oid)}, by another hand` };
  return personal(
    `GitHub declined to merge #${pr.number} at ${short(pr.headRefOid)}: ${merged2.err}
Nothing landed.`,
    "MergeDeclined",
    mended(r, MENDS.declined(pr))
  );
}
function whyNot(r, ci, left, q, enqueued) {
  const person = (why, reason, mend) => ({ why, reason, unblock: "person", mend });
  if (r.found.pull === "other") return person(r.found.why, r.found.reason, r.found.mend);
  if (r.found.pull === "merged")
    return person(
      `the merge of #${r.found.pr.number} leaves out ${withCommits(left)}, commits whose patch it does not hold`,
      "LeftOut",
      MENDS.leftOutMerged(r.found.pr, withCommits(left))
    );
  if (!r.pr) return person("no pull request of the run is open", "NoPullRequest", MENDS.noPull());
  if (r.ownNot) return person(r.ownNot.why, "NotOwn", r.ownNot.mend);
  if (left.length)
    return person(
      `merging #${r.pr.number} would leave out ${withCommits(left)}, commits whose patch ${short(r.pr.headRefOid)} does not hold`,
      "LeftOut",
      MENDS.leftOut(r.pr, withCommits(left), r.pr.headRefName)
    );
  if (q.queue !== "none" && enqueued && q.removed)
    return person(
      `GitHub removed #${r.pr.number} from the merge queue of ${r.onto}${q.removed.reason ? `, saying: "${q.removed.reason}"` : ""}`,
      "Ejected",
      MENDS.ejected(r.pr, r.pr.headRefName)
    );
  if (q.queue === "other")
    return person(
      `the merge queue of \`${r.onto}\` merges by squash or rebase, which leaves no merge commit holding the run's commits`,
      "QueueMergeMethod",
      MENDS.queueMethod(r.pr, r.onto)
    );
  if (q.queue !== "none" && r.pr.mergeable?.toUpperCase() === "CONFLICTING")
    return { why: `#${r.pr.number} conflicts with \`${r.onto}\``, reason: "Conflicting" };
  return {
    why: `${ci.words}, and only a green pull request lands`,
    reason: "CiCancelled",
    unblock: "recheck",
    mend: MENDS.rerun(`${r.pr.url}/checks`)
  };
}
async function whyWait({ r, pushing: pushing2, ci, mergeable, q, enqueued, accepted, current, holder }) {
  const pr = r.pr;
  if (pushing2)
    return {
      reason: "AwaitingPush",
      message: `GitHub still shows #${pr.number} at ${short(pr.headRefOid)}, and \`${pr.headRefName}\` is pushed past it: waiting for GitHub to show the push`
    };
  if (q.entry !== null || enqueued && !q.removed) return { reason: placeOf(q.entry), message: standsIn(pr, r.onto, q.entry) };
  const { owed, ...files } = await awaitingFiles(
    r.id,
    r.gates,
    r.named.filter((it) => it.branch === pr.headRefName)
  );
  if (!accepted && owed) return files;
  if (holder !== null)
    return {
      reason: "Behind",
      message: `waiting behind ${holder}, which is landing: #${pr.number} changes a derived file, gave the slot up while it waited for files, and takes it again before it is queued`
    };
  if (!accepted && !current) return files;
  if (ci.ci === "pending") return { reason: "AwaitingCi", message: `${ci.words}: waiting for ci on the head that lands` };
  if (!accepted) return files;
  return {
    reason: "AwaitingMergeable",
    message: `GitHub has not yet said whether #${pr.number} can be merged (\`${mergeable || "unknown"}\`): waiting for it to compute the merge`
  };
}
async function queueOfOpen(r) {
  const open = r.pr !== void 0 && (r.found.pull === "open" || r.found.pull === "conflicting");
  return open ? await queueOf(r.pr.number) : { id: "", queue: "none", entry: null, removed: null };
}
async function readLanded(judging, given2, slot) {
  const r = await readGithub(judging.served);
  const pr = r.pr;
  const merged2 = r.found.pull === "merged";
  const head = ("oid" in r.found ? r.found.oid : pr?.headRefOid) ?? "";
  const left = head ? await leftOut(r.named, head) : [];
  const accepted = acceptedAt(r.gates, head);
  const mergeable = (pr?.mergeable ?? "").toUpperCase();
  const pushing2 = pr !== void 0 && !merged2 && !r.ours && await pushedPast(pr, r.named);
  const judge = pr !== void 0 && !merged2 && r.ours && left.length === 0;
  const q = await queueOfOpen(r);
  const enqueued = queuedIn(judging.was);
  const { current, holder } = judge && !enqueued ? await beforeLanding(r, given2, q, accepted, judging, slot) : AS_IS;
  const ci = judge && current ? await ciAt(pr, given2.check) : { ci: "pending", words: "there is no head to judge" };
  return { r, head, left, mergeable, pushing: pushing2, ci, current, holder, q, enqueued, accepted };
}
async function queuedOn(r, pr, q) {
  const { onto } = r;
  const ran = await run("gh", [
    "api",
    "graphql",
    "-f",
    "query=mutation($pull: ID!, $head: GitObjectID) { enqueuePullRequest(input: { pullRequestId: $pull, expectedHeadOid: $head }) { mergeQueueEntry { position state } } }",
    "-f",
    `pull=${q.id}`,
    "-f",
    `head=${pr.headRefOid}`
  ]);
  if (ran.status !== 0)
    return personal(
      `GitHub declined to add #${pr.number} at ${short(pr.headRefOid)} to the merge queue of \`${onto}\`: ${ran.err}
Nothing is queued.`,
      "EnqueueDeclined",
      mended(r, MENDS.declined(pr))
    );
  const taken = parsed(
    `the queue entry of #${pr.number}`,
    ran.out
  ).data?.enqueuePullRequest?.mergeQueueEntry;
  logged(r.id, `#${pr.number} is added to the merge queue of ${onto} at ${short(pr.headRefOid)}`);
  return { status: "Unknown", reason: placeOf(taken ?? null), message: standsIn(pr, onto, taken ?? null) };
}
async function landedOn(judging, given2, slot) {
  for (; ; ) {
    const read2 = await readLanded(judging, given2, slot);
    const said = await landedMade(judging, given2, read2);
    if (said !== MOVED) return { ...said, ...aboutOf(read2.r.found) };
  }
}
async function landedMade({ held: held3 }, given2, read2) {
  const { r, head, left, mergeable, pushing: pushing2, ci, current, holder, q, enqueued, accepted } = read2;
  const act = landWrite({
    pull: r.found.pull,
    ours: r.ours,
    pushing: pushing2,
    mergeable: mergeable === MERGEABLE ? "yes" : mergeable === "CONFLICTING" ? "no" : "unknown",
    ci: ci.ci,
    current,
    leftOut: left.length > 0,
    queue: q.queue,
    behind: holder !== null,
    entry: q.entry !== null,
    enqueued,
    removed: q.removed !== null,
    accepted
  });
  if (act === "pass") return await mergedAs(r, r.pr, `as ${short(head)}, a merge commit holding every result branch`);
  if (act === "wait") return { status: "Unknown", ...await whyWait(read2) };
  if (act === "refresh") {
    const pr = r.pr;
    return await broughtUp(
      r,
      pr,
      given2,
      held3,
      "Unknown",
      (pushed2) => `\`${r.onto}\` moved past ${short(pr.headRefOid)} after the turn: it is merged into \`${pr.headRefName}\`${given2.refresh ? ` and refreshed (\`${given2.refresh}\`)` : ""}, ${short(pushed2)} is pushed, and the landing waits for ci on it`
    );
  }
  if (act === "rejudge")
    return {
      status: "Unknown",
      reason: "CiRed",
      message: `${ci.words}: nothing is merged, and ci is judged again there, which sends a red that stands back to the work`
    };
  if (act === "merge") return await mergedInTurn(r, r.pr, given2);
  if (act === "enqueue") return await queuedOn(r, r.pr, q);
  const not = whyNot(r, ci, left, q, enqueued);
  const refused = { message: `${not.why}. Nothing is merged.`, reason: not.reason };
  if (not.reason === "Conflicting") return await sentBackOnGithub(r, [], refused);
  return {
    status: "False",
    message: refused.message,
    unblock: not.unblock,
    reason: refused.reason,
    remedies: mended(r, not.mend)
  };
}
var landedOf = (call, given2, slot) => answered("landed", call, folderOf, async (judging) => {
  const { name } = judging.served.metadata;
  try {
    const said = await orNotRun(() => landedOn(judging, given2, slot));
    if (freesSlot(said)) slot.release(name);
    return said;
  } catch (err) {
    slot.release(name);
    throw err;
  }
});

// pushed.ts
import { setTimeout as sleep } from "node:timers/promises";

// label-rules.ts
var RULE = /^([^=\s]+)=([^:\s]+):(\S+)$/;
var KEPT = ["run", "step", "agent", "kind", "reason", "on", "via", "type", "waits", "source", "message"];
var SET = ["factory", "workflow"];
var NAME2 = /^(?=.{1,63}$)[A-Za-z0-9](?:[-A-Za-z0-9_.]*[A-Za-z0-9])?$/;
var PREFIX = /^(?=.{1,253}$)[a-z0-9](?:[-a-z0-9]*[a-z0-9])?(?:\.[a-z0-9](?:[-a-z0-9]*[a-z0-9])?)*$/;
var spelt = (key) => {
  const [name = "", prefix, ...more] = key.split("/").reverse();
  return more.length === 0 && NAME2.test(name) && (prefix === void 0 || PREFIX.test(prefix));
};
function ruleOf(word) {
  const [, key, value, label] = RULE.exec(word) ?? [];
  if (!key || !value || !label)
    return { why: `\`${word}\` is no rule of the factory's \`pullRequestLabels\`, which are each \`<key>=<value>:<label>\`` };
  const never = `\`${word}\` is a rule of the factory's \`pullRequestLabels\` that no run can match`;
  if (KEPT.includes(key)) return { why: `${never}: \`${key}\` is a label key Nemia keeps for itself` };
  if (!spelt(key) || !NAME2.test(value)) return { why: `${never}: \`${key}=${value}\` is not spelled as a label` };
  return { rule: { key, value, label } };
}
var settable = (rule) => !SET.includes(rule.key);

// pushed.ts
var HEAD_SECONDS = 10;
var HEAD_POLL_SECONDS = 2;
var moved = (w, read2, more = {}) => ({ ...w, ...more, read: { ...w.read, ...read2 } });
var UNREAD = {
  reachable: true,
  labelled: true,
  own: true,
  told: true,
  opened: "none",
  push: "due",
  asked: "none",
  matches: false,
  shown: false
};
var refusal2 = (j, why, mend) => ({ why, remedies: mended(j, mend) });
async function unreachable(j) {
  const signedOut = await unauthed("opening the pull request", j.cwd);
  if (signedOut !== void 0) return refusal2(j, signedOut.why, signedOut.mend);
  if ((await run("git", ["remote", "get-url", "origin"], j.cwd)).status === 0) return void 0;
  return refusal2(j, "this repository has no `origin` remote, and the pull request is opened on it", MENDS.noOrigin(j.cwd));
}
function unmatched(rules, j) {
  const has = (key) => Object.hasOwn(j.labels, key) ? `${key}=${j.labels[key]}` : `no ${key}`;
  const takes = (key) => `${key}=${rules.flatMap((rule) => rule.key === key ? [rule.value] : []).join("|")}`;
  const keys = [...new Set(rules.map((rule) => rule.key))].map((key) => `
  the run has ${has(key)}; the rules take ${takes(key)}`);
  const labels = rules.filter(settable).map((rule) => `${rule.key}=${rule.value}`);
  return {
    why: `this run's labels match none of the factory's label rules, so its pull request would carry no label:${keys.join("")}`,
    remedies: labels.length ? relabel(j, labels) : mended(j, MENDS.labelRule())
  };
}
async function planned(j, given2) {
  const read2 = given2.split(/\s+/).filter(Boolean).map(ruleOf);
  const rules = read2.flatMap((one) => one.rule ? [one.rule] : []);
  const none = { want: /* @__PURE__ */ new Set(), givable: /* @__PURE__ */ new Set() };
  const wrong = read2.find((one) => one.why !== void 0)?.why;
  if (wrong !== void 0) return { plan: none, refused: refusal2(j, wrong, MENDS.labelRule()) };
  if (!rules.length) return { plan: none };
  const matching2 = rules.filter((rule) => Object.hasOwn(j.labels, rule.key) && j.labels[rule.key] === rule.value);
  if (!matching2.length) return { plan: none, refused: unmatched(rules, j) };
  const plan = { want: new Set(matching2.map((rule) => rule.label)), givable: new Set(rules.map((rule) => rule.label)) };
  const names = await gh(j.cwd, "api", "--paginate", "repos/{owner}/{repo}/labels?per_page=100", "--jq", ".[].name");
  const has = new Set(names.split(/\s*\n\s*/).filter(Boolean));
  const lacking2 = [...plan.givable].filter((label) => !has.has(label));
  if (!lacking2.length) return { plan };
  return {
    plan,
    refused: refusal2(
      j,
      `the repository has no label ${lacking2.map((label) => `\`${label}\``).join(", ")}, which the factory's \`pullRequestLabels\` give`,
      MENDS.missingLabels(lacking2, (await hinted(j.cwd, "api", "repos/{owner}/{repo}"))?.html_url)
    )
  };
}
var pullsOf2 = async (j) => parsed(
  `the pull requests of ${j.branch}`,
  await gh(
    j.cwd,
    "pr",
    "list",
    "--head",
    j.branch,
    "--state",
    "open",
    "--json",
    "number,url,isDraft,baseRefName,headRefOid,title,body,labels"
  )
);
function openedOf(j, open, onto) {
  const [pr] = open;
  if (!pr) return { opened: "none", refused: void 0, pr };
  if (open.length > 1)
    return {
      opened: "several",
      refused: refusal2(
        j,
        `${open.length} open pull requests have \`${j.branch}\` as their head (${open.map((one) => `#${one.number}`).join(", ")}), and a run has one`,
        MENDS.several(pr, j.branch)
      ),
      pr
    };
  if (pr.isDraft)
    return {
      opened: "draft",
      refused: refusal2(j, `#${pr.number} is a draft, which the CI context branch protection requires does not judge`, MENDS.draft(pr)),
      pr
    };
  if (pr.baseRefName !== onto)
    return {
      opened: "otherBase",
      refused: refusal2(
        j,
        `#${pr.number} is based on \`${pr.baseRefName}\`, not on the remote's default branch \`${onto}\`, so landing it would not land on the base`,
        MENDS.otherBase(pr, onto)
      ),
      pr
    };
  return { opened: "open", refused: void 0, pr };
}
var evened = (text) => text.replace(/\r\n?/g, "\n").trim();
function labelMoves(pr, plan) {
  const has = new Set((pr.labels ?? []).map((label) => label.name));
  return {
    adding: [...plan.want].filter((label) => !has.has(label)),
    removing: [...has].filter((label) => plan.givable.has(label) && !plan.want.has(label))
  };
}
var saysAs2 = (pr, told2) => evened(pr.title ?? "") === told2.title && evened(pr.body ?? "") === told2.description;
var matching = (pr, told2, plan) => {
  const { adding, removing } = labelMoves(pr, plan);
  return saysAs2(pr, told2) && !adding.length && !removing.length;
};
async function toldBy(j) {
  const read2 = await here().nemia.step(j.id, j.step);
  const closeout = read2.try === j.tried ? read2.closeout : null;
  if (!closeout) throw new Unread(`try ${j.tried} of ${j.step} has no closeout to read the pull request's title and description from`);
  const field = (name) => {
    const said = closeout.output?.[name];
    return typeof said === "string" ? evened(said) : "";
  };
  return { title: field("title"), description: field("description") };
}
function sessionSaid(j, own, told2) {
  if (!own)
    return `the workspace is not on \`${j.branch}\`, the run's own branch, which is the only one pushed: \`git switch ${j.branch}\`, with the work committed on it`;
  const lacks = ["title", "description"].filter((name) => !told2[name]);
  return lacks.length ? `the closeout gives no ${lacks.join(" and no ")} for the pull request: sign off again with both` : "";
}
async function surveyed(j, rules) {
  const world = {
    read: UNREAD,
    person: void 0,
    session: "",
    waiting: "",
    onto: "",
    head: "",
    told: { title: "", description: "" },
    plan: { want: /* @__PURE__ */ new Set(), givable: /* @__PURE__ */ new Set() },
    pr: void 0
  };
  const cut = await unreachable(j);
  if (cut !== void 0) return moved(world, { reachable: false }, { person: cut });
  const { plan, refused } = await planned(j, rules);
  const onto = await base("the pull request", async (...args) => await gh(j.cwd, ...args));
  const { opened, refused: notOne, pr } = openedOf(j, await pullsOf2(j), onto);
  const told2 = await toldBy(j);
  const on = await run("git", ["symbolic-ref", "--short", "HEAD"], j.cwd);
  const own = on.status === 0 && on.out.trim() === j.branch && j.branch.startsWith(`wf/${j.id}/`) && j.branch !== onto;
  const at = await run("git", ["rev-parse", "HEAD"], j.cwd);
  if (at.status !== 0) throw new Unread(`cannot tell the commit of ${j.cwd}: ${at.err}`);
  const head = at.out.trim();
  return moved(
    world,
    {
      labelled: refused === void 0,
      own,
      told: told2.title !== "" && told2.description !== "",
      opened,
      matches: pr !== void 0 && matching(pr, told2, plan),
      shown: pr?.headRefOid === head
    },
    { person: refused ?? notOne, session: sessionSaid(j, own, told2), onto, head, told: told2, plan, pr }
  );
}
async function reread(j, w, matches) {
  const { opened, refused, pr } = openedOf(j, await pullsOf2(j), w.onto);
  const same = matches ?? (pr !== void 0 && matching(pr, w.told, w.plan));
  return moved(w, { opened, matches: same, shown: pr?.headRefOid === w.head }, { person: refused, pr });
}
async function pushing(j, w) {
  const ran = await pushTo(j.cwd, w.head, j.branch);
  if (ran.status === 0) return moved(w, { push: "made" });
  const said = `\`git push origin ${short(w.head)}:refs/heads/${j.branch}\``;
  if (/\[(?:remote )?rejected\]/.test(ran.err))
    return moved(
      w,
      { push: "rejected" },
      {
        session: `${said} was rejected, and a push is never forced: ${ran.err}
  Merge what is on the remote into the branch and sign off again: \`git fetch origin <branch> && git merge FETCH_HEAD\`, or \`git merge main-worktree/HEAD\` where the base moved.`
      }
    );
  return moved(w, { push: "failed" }, { waiting: `${said} failed, and is made again: ${ran.err}` });
}
var TOLD_REFUSED = /HTTP 422|^pull request create failed: GraphQL: .*\(createPullRequest\)/m;
var NOT_OF_THE_TOLD = /not accessible|permission|too quickly|something went wrong/i;
function unwritten(w, what, ran) {
  const said = `${what} failed: ${ran.err}`;
  if (!TOLD_REFUSED.test(ran.err) || NOT_OF_THE_TOLD.test(ran.err) || /already exists/i.test(ran.err + ran.out))
    return moved(w, { asked: "failed" }, { waiting: `${said}. It is asked again` });
  return moved(
    w,
    { asked: "refused" },
    {
      session: `${said}
${ran.out.trim()}
  Change what it names, the closeout's title or description or the branch, and sign off again.`
    }
  );
}
var written = async (j, method, path10, fields) => await run(
  "gh",
  ["api", "-X", method, `repos/{owner}/{repo}/${path10}`, ...fields.flatMap(([name, value]) => ["-f", `${name}=${value}`])],
  j.cwd
);
var labelValue = (label) => /[",]/.test(label) ? `"${label.replaceAll('"', '""')}"` : label;
async function opening(j, w) {
  const labels = [...w.plan.want].flatMap((label) => ["--label", labelValue(label)]);
  const told2 = ["--title", w.told.title, "--body", w.told.description];
  const ran = await run("gh", ["pr", "create", "--head", j.branch, "--base", w.onto, ...told2, ...labels], j.cwd);
  if (ran.status !== 0) return unwritten(w, "opening the pull request", ran);
  const now = await reread(j, w, true);
  return now.read.opened === "none" ? moved(now, { asked: "failed" }, { waiting: `the pull request of \`${j.branch}\` is opened, and GitHub does not list it yet` }) : now;
}
async function relabelled(j, pr, plan) {
  const { adding, removing } = labelMoves(pr, plan);
  const labels = `issues/${pr.number}/labels`;
  const add = adding.map((label) => ["labels[]", label]);
  const added = add.length ? await written(j, "POST", labels, add) : void 0;
  if (added && added.status !== 0) return added;
  for (const label of removing) {
    const ran = await written(j, "DELETE", `${labels}/${encodeURIComponent(label)}`, []);
    if (ran.status !== 0) return ran;
  }
  return void 0;
}
async function updating(j, w) {
  const pr = w.pr;
  if (!pr) return await reread(j, w);
  if (!saysAs2(pr, w.told)) {
    const ran = await written(j, "PATCH", `pulls/${pr.number}`, [
      ["title", w.told.title],
      ["body", w.told.description]
    ]);
    if (ran.status !== 0) return unwritten(w, `updating #${pr.number}`, ran);
  }
  const failed = await relabelled(j, pr, w.plan);
  if (failed) return moved(w, { asked: "failed" }, { waiting: `labelling #${pr.number} failed: ${failed.err}. It is asked again` });
  return await reread(j, w, true);
}
async function awaited(j, w) {
  const until = Date.now() + seconds("WF_PR_HEAD_SECONDS", HEAD_SECONDS) * 1e3;
  let now = w;
  while (now.read.opened === "open" && !now.read.shown && Date.now() < until) {
    await sleep(seconds("WF_PR_HEAD_POLL_SECONDS", HEAD_POLL_SECONDS) * 1e3);
    now = await reread(j, now, now.read.matches);
  }
  return moved(
    now,
    {},
    {
      waiting: `#${now.pr?.number ?? 0} is at ${short(now.pr?.headRefOid ?? "")}, and ${short(now.head)} is pushed: waiting for GitHub to show it`
    }
  );
}
var unshown = ({ read: read2 }) => read2.push === "made" && read2.asked === "none" && read2.opened === "open" && read2.matches && !read2.shown;
async function settled(j, rules) {
  let w = await surveyed(j, rules);
  for (; ; ) {
    const act = pushedWrite(w.read);
    if (act === "push") w = await pushing(j, w);
    else if (act === "open") w = await opening(j, w);
    else if (act === "update") w = await updating(j, w);
    else if (act === "wait" && unshown(w) && !w.waiting) w = await awaited(j, w);
    else return { act, w };
  }
}
var about2 = ({ read: read2, pr }) => pr === void 0 || read2.opened === "several" ? {} : { subject: `#${pr.number}`, ...pr.url ? { link: pr.url } : {} };
async function judgePushed(j, rules) {
  try {
    const { act, w } = await settled(j, rules);
    if (act === "pass")
      return {
        status: "True",
        reason: "Pushed",
        ...about2(w),
        message: `#${w.pr?.number ?? 0} is at ${short(w.head)}, the commit this check judges: ${w.pr?.url ?? ""}`
      };
    if (act === "person")
      return w.person && {
        status: "False",
        reason: "Blocked",
        ...about2(w),
        message: `${w.person.why}.`,
        unblock: "person",
        remedies: w.person.remedies
      };
    if (act === "retry")
      return { status: "False", reason: "Refused", ...about2(w), message: w.session, unblock: "retry" };
    const reason = w.read.push === "failed" ? "Pushing" : "Waiting";
    return act === "wait" ? { status: "Unknown", reason, ...about2(w), message: w.waiting } : void 0;
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    return { status: "Unknown", reason: "Unread", message: saidWhole(err) };
  }
}
var pushedOf = (call, given2) => answered("pushed", call, folderOfStep(call.step.name), async ({ served, step, tried: tried2 }) => {
  const { name: id, labels = {} } = served.metadata;
  const branch = call.step.branch ?? branchOf(served);
  if (branch === void 0) throw new Unread("no result branch to push");
  return await judgePushed({ id, labels, step, tried: tried2, branch, cwd: here().cwd }, given2.labels);
});

// states.ts
var STATES = {
  pushed: ["Pushed", "Pushing", "Waiting", "Unread", "Refused", "Blocked"],
  ci: [
    "Passed",
    "Merged",
    "Skipped",
    "Missing",
    "Several",
    "Expected",
    "Queued",
    "Running",
    "Cancelled",
    "Dispatched",
    "Stuck",
    "Rerunning",
    "Refreshed",
    "RefreshRefused",
    "Conflicting",
    "Failed",
    "SentBack",
    "Rejudged",
    "NotRun"
  ],
  "base-ci": [
    "Passed",
    "Skipped",
    "Unmerged",
    "Several",
    "Missing",
    "Squashed",
    "Expected",
    "Queued",
    "Running",
    "Cancelled",
    "Rerunning",
    "Failed"
  ],
  turn: [
    "Merged",
    "Slot",
    "Parallel",
    "Refreshed",
    "Behind",
    "AwaitingPush",
    "NoPullRequest",
    "NotOwn",
    "SeveralPullRequests",
    "Missing",
    "Squashed",
    "RefreshRefused",
    "PushRejected",
    "SentBack",
    "AwaitingRoom",
    "NotRun"
  ],
  landed: [
    "Merged",
    "Queued",
    "Testing",
    "Merging",
    "Unmergeable",
    "AwaitingPush",
    "AwaitingCi",
    "AwaitingMergeable",
    "Refreshed",
    "CiRed",
    "SentBack",
    "AwaitingFiles",
    "Behind",
    "NoPullRequest",
    "NotOwn",
    "SeveralPullRequests",
    "Missing",
    "Squashed",
    "LeftOut",
    "Ejected",
    "QueueMergeMethod",
    "Conflicting",
    "CiCancelled",
    "RefreshRefused",
    "EnqueueDeclined",
    "MergeDeclined",
    "AwaitingRoom",
    "NotRun"
  ]
};

// turn.ts
var LOOK_SECONDS = 10;
var READ_MS = 3e4;
async function turnFacts(r, given2) {
  const open = r.pr !== void 0 && (r.found.pull === "open" || r.found.pull === "conflicting");
  const merging2 = open ? (await queueOf(r.pr.number)).queue !== "none" : false;
  const queue = merging2 || given2.parallel && open && r.found.pull !== "conflicting";
  const derives = queue && await landsAlone(r, given2);
  const lacks = (!queue || derives) && r.ours && r.pr !== void 0 && await lacksBase(r.onto, r.pr.headRefOid);
  return { queue, merging: merging2, derives, lacks };
}
function turnSaid(act, r, holder, queue, merging2) {
  if (act === "parallel")
    return {
      status: "True",
      reason: "Parallel",
      message: merging2 ? `the landing's turn, with no slot: \`${r.onto}\` has a merge queue, which tests #${r.pr?.number} on \`${r.onto}\` and the pull requests ahead of it, and its branch changes no path the factory derives` : `the landing's turn, with no slot: the factory lands side by side (\`landingParallel\`), #${r.pr?.number} is merged once it is mergeable and green, and its branch changes no path the factory derives`
    };
  if (act === "wait") {
    const conflict = r.found.pull === "conflicting" ? `. #${r.pr?.number} conflicts with \`${r.onto}\`: once its turn comes, \`${r.onto}\` is merged into it, or it is sent back to the implementer to merge it` : "";
    return {
      status: "Unknown",
      reason: holder !== null ? "Behind" : "NoPullRequest",
      message: holder !== null ? `waiting behind ${holder}, which is landing: ${queue ? "one run that changes a derived file lands at a time" : "one run lands at a time"}${conflict}` : `no open pull request has a branch of \`wf/${r.id}/\` as its head: the implement step opens it`
    };
  }
  const merged2 = r.found.pull === "merged";
  return {
    status: "True",
    reason: merged2 ? "Merged" : "Slot",
    message: merged2 ? `#${r.pr?.number} is merged already` : `the landing's turn: ${short(r.pr?.headRefOid ?? "")} holds \`${r.onto}\`, and ci judges it`
  };
}
async function pushedTip(r) {
  const pr = r.pr;
  const mine = r.named.find((it) => it.branch === pr.headRefName);
  const push = await pushTo(here().cwd, mine.tip, mine.branch);
  if (push.status !== 0)
    return personal(
      `\`git push origin ${short(mine.tip)}:refs/heads/${mine.branch}\` was declined, so the commits made since #${pr.number}'s head are not pushed: ${push.err}`,
      "PushRejected",
      mended(r, MENDS.pushDeclined(mine.branch))
    );
  return {
    status: "Unknown",
    reason: "AwaitingPush",
    message: `\`${mine.branch}\` is at ${short(mine.tip)}, past #${pr.number}'s head ${short(pr.headRefOid)}: pushed, waiting for GitHub to show it and ci to judge it`
  };
}
async function turnMade(r, { served, held: held3 }, given2, slot) {
  const { queue, merging: merging2, derives, lacks } = await turnFacts(r, given2);
  const pushing2 = r.ahead && await pushedPast(r.pr, r.named);
  const act = (behind) => turnWrite({ held: behind, pull: r.found.pull, ours: r.ours, lacksBase: lacks, queue, derives, ahead: r.ahead, pushing: pushing2 });
  const holder = act(false) === act(true) ? null : await slot.take(served);
  return await turnActed(r, act(holder !== null), given2, held3, holder, { queue, merging: merging2 });
}
async function turnActed(r, act, given2, held3, holder, { queue, merging: merging2 }) {
  if (act === "push") return await pushedTip(r);
  if (act === "wait" && r.ahead)
    return {
      status: "Unknown",
      reason: "AwaitingPush",
      message: `GitHub still shows #${r.pr?.number} at ${short(r.pr?.headRefOid ?? "")}, and \`${r.pr?.headRefName}\` is pushed past it: waiting for GitHub to show the push`
    };
  if (act === "pass" || act === "parallel" || act === "wait") return turnSaid(act, r, holder, queue, merging2);
  if (act === "refuse") {
    const { why, mend } = (r.found.pull === "other" ? r.found : r.ownNot) ?? {
      why: "the pull request is not the run's own",
      mend: MENDS.noPull()
    };
    return personal(`${why}. Nothing is merged.`, r.found.pull === "other" ? r.found.reason : "NotOwn", mended(r, mend));
  }
  const pr = r.pr;
  return await broughtUp(
    r,
    pr,
    given2,
    held3,
    "True",
    (head) => `the landing's turn: \`${pr.headRefName}\` lacked \`${r.onto}\`, which is merged into it${given2.refresh ? ` and refreshed (\`${given2.refresh}\`)` : ""}; ${short(head)} is pushed, and ci judges it`
  );
}
var readAt2 = /* @__PURE__ */ new Map();
var stillBehind = async ({ served, was }, slot) => {
  const waits = was.status === "Unknown" && was.reason === "Behind";
  if (!waits || Date.now() - (readAt2.get(served.metadata.name) ?? 0) >= READ_MS || await slot.look(served) === null) return void 0;
  return {
    status: "Unknown",
    reason: "Behind",
    message: was.message ?? "",
    ...was.subject === null ? {} : { subject: was.subject },
    ...was.link === null ? {} : { link: was.link },
    again: LOOK_SECONDS
  };
};
var turnOf = (call, given2, slot) => answered("turn", call, folderOf, async (judging) => {
  const { served } = judging;
  const id = served.metadata.name;
  const still = await stillBehind(judging, slot);
  if (still !== void 0) return still;
  try {
    const said = await orNotRun(async () => {
      const r = await readGithub(served);
      return { ...await turnMade(r, judging, given2, slot), ...aboutOf(r.found) };
    });
    if (said.status !== "True" || said.reason === "Parallel") slot.release(id);
    readAt2.delete(id);
    if (said.reason !== "Behind") return said;
    readAt2.set(id, Date.now());
    return { ...said, again: LOOK_SECONDS };
  } catch (err) {
    slot.release(id);
    throw err;
  }
});

// github.ts
var github = program({
  name: "github",
  description: "Pushes each change, opens its pull request, watches its CI and merges it.",
  shared: true,
  settings: SETTINGS
});
var slots = /* @__PURE__ */ new WeakMap();
var slotFor = (call) => {
  const slot = slots.get(call.nemia) ?? slotAmong(unfinishedOf(call));
  slots.set(call.nemia, slot);
  return slot;
};
var hooks = {
  pushed: (call) => pushedOf(call, givenOf(call.settings)),
  ci: (call) => ciFor(call, givenOf(call.settings)),
  turn: (call) => turnOf(call, givenOf(call.settings), slotFor(call)),
  landed: (call) => landedOf(call, givenOf(call.settings), slotFor(call)),
  "base-ci": (call) => baseCiOf(call, givenOf(call.settings))
};
github.condition("pushed", { states: STATES.pushed }, hooks.pushed);
github.condition("ci", { states: STATES.ci, revisit: true }, hooks.ci);
github.condition("turn", { states: STATES.turn }, hooks.turn);
github.condition("landed", { states: STATES.landed }, hooks.landed);
github.condition("base-ci", { states: STATES["base-ci"] }, hooks["base-ci"]);
var github_default = github;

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
import fs10 from "node:fs";
import path9 from "node:path";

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
var askAgainAfter = (ended2) => {
  if (ended2.kind === "answered") {
    if (ended2.again === null) return BACKSTOP_MS;
    return ended2.again >= LEAST_MS ? ended2.again : LEAST_MS;
  }
  if (ended2.throws === 1) return 5e3;
  if (ended2.throws === 2) return 2e4;
  if (ended2.throws === 3) return 6e4;
  return ended2.throws === 4 ? 18e4 : LONGEST_THROW_MS;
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
  const { status, message, subject, link, try: tried2 } = condition;
  const stands2 = onChecks(step.reason);
  return [
    {
      kind: "condition",
      key: JSON.stringify(["condition", step.name, name, tried2]),
      name,
      try: tried2,
      asked: reached(
        stands2 === "waits",
        checks.slice(0, at).map((check) => check.verdict?.result === "passed")
      ),
      revisit: revisit && stands2 !== "neither",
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
var callFor = async ({ said, factory, stateDirectory, api: api2, signal, log: log2 }, about3) => {
  try {
    const read2 = Object.keys(said.settings).length === 0 ? { values: {} } : settingsFor(said.settings, await api2.settings());
    if (read2.wrong === void 0)
      return { factory, settings: read2.values, stateDirectory, nemia: api2.nemia, log: log2, signal };
    log2(`${about3}: not called: ${read2.wrong}`);
  } catch (err) {
    if (!signal.aborted) log2(`${about3}: not called: ${messageOf(err)}`);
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
var bodyOf = (answer, tried2) => {
  const { again: _again, ...said } = answer;
  return { ...said, try: tried2, message: said.message ?? "" };
};
var write = async ({ api: api2, log: log2 }, name, asking, memory, answer, about3) => {
  const body = bodyOf(answer, asking.try);
  const { wrote } = memory;
  const served = wrote !== void 0 && asking.kind === "duty" && wrote.status === asking.was.status ? { ...wrote, message: asking.was.message } : asking.was;
  if (!writeDue(served, body, isDeepStrictEqual(asking.remedies, body.remedies ?? []))) return;
  if (asking.step === void 0) await api2.writeDuty(name, asking.name, body);
  else await api2.writeCondition(name, asking.step.name, asking.name, body);
  memory.wrote = body;
  log2(`${about3}: ${body.status}${body.reason === void 0 ? "" : ` (${body.reason})`}`);
};
var ask = async (working, name, run3, asking, memory) => {
  const { clock, log: log2, signal } = working;
  const about3 = `${name}${asking.step === void 0 ? "" : ` ${asking.step.name}`} ${asking.name}, try ${asking.try}`;
  const rest = (ended2) => {
    memory.throws = ended2.kind === "threw" ? ended2.throws : 0;
    memory.notBefore = clock.now() + askAgainAfter(ended2);
  };
  const handed = await callFor(working, about3);
  if (handed === null) {
    memory.notBefore = clock.now() + UNREAD_MS;
    return;
  }
  try {
    const answer = await asking.call(handed, run3, asking.was);
    if (answer !== void 0 && answer !== null) await write(working, name, asking, memory, answer, about3);
    rest({ kind: "answered", again: againOf(answer) });
  } catch (err) {
    if (signal.aborted) return;
    if (isEarlierTry(err)) log2(`${about3}: skipped: ${messageOf(err)}`);
    else log2(`${about3}: ${messageOf(err)}`);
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
      const ended2 = wrote === "True" || wrote === "False" && asking.kind === "condition";
      return { run: run3, asking, memory, status: ended2 ? wrote : asking.status };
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
  const { api: api2, clock, signal } = working;
  const { runs: runs2, selector } = source;
  const { well, ended: ended2 } = outage(working, `the runs (${selector})`);
  let moved2 = /* @__PURE__ */ new Set();
  const list = async () => {
    moved2 = /* @__PURE__ */ new Set();
    const { items, version } = await api2.runs(selector);
    const held3 = new Set(items.map((run3) => run3.metadata.name));
    for (const run3 of items) if (!moved2.has(run3.metadata.name)) runs2.set(run3.metadata.name, run3);
    for (const name of runs2.keys()) if (!held3.has(name) && !moved2.has(name)) gone(source, name);
    for (const name of runs2.keys()) look(name);
    return version;
  };
  const watch = async (version) => {
    for await (const { type, object } of api2.watchRuns(selector, version)) {
      well();
      if (type === "BOOKMARK") continue;
      const { name } = object.metadata;
      moved2.add(name);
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
        if (!over.signal.aborted && !signal.aborted) await list().catch((err) => ended2(messageOf(err)));
      }
      ended2(await watched2);
    } catch (err) {
      ended2(messageOf(err));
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
var refusal3 = (what, code, said) => {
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
      const read2 = blockOf(block);
      if (read2.data !== "") yield read2;
    }
  }
}
var callsOf = ({ server, token, factory, signal }) => {
  const base2 = server.replace(/\/+$/, "");
  const send = async (what, method, target, body, ends2) => {
    const headers = { accept: "application/json, text/event-stream", authorization: `Bearer ${token}`, "content-type": "application/json" };
    const sent = method === "GET" ? { method, headers } : { method, headers, body: JSON.stringify(body ?? {}) };
    const answered2 = await fetch(`${base2}${target}`, { ...sent, signal: ends2 }).catch((err) => {
      throw unreached(what, err);
    });
    if (answered2.ok) return answered2;
    throw refusal3(what, answered2.status, jsonOf(await answered2.text()));
  };
  const unreached = (what, err) => new NemiaError(0, "Unreachable", `${what}: the api at ${base2} did not answer (${err instanceof Error ? err.message : String(err)})`, {
    cause: err
  });
  const targetOf2 = (name, params, query) => {
    const path10 = REQUESTS[name].path.replace(/:([A-Za-z]+)/g, (_all, key) => encodeURIComponent(params[key] ?? ""));
    const asked2 = new URLSearchParams(Object.entries(query).filter((one) => typeof one[1] === "string"));
    return asked2.size === 0 ? path10 : `${path10}?${asked2.toString()}`;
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
    const ends2 = AbortSignal.any([signal, unopened.signal]);
    try {
      const { body: opened } = await send(`${method} ${target}`, method, target, body, ends2);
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
      if (frame?.type === "ERROR") throw refusal3(`the watch of the ${name} ended`, frame.object.code ?? 0, frame.object);
      if (frame !== void 0) yield frame;
    }
  }
  const step = async (run3, of) => {
    const read2 = await call("step", { runId: run3, step: of }, { include: "tries", fields: "*" });
    const last2 = read2.tries?.at(-1);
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
      request: (method, path10, body) => request(method, path10, body)
    }
  };
};

// ../../../sdk/src/events.ts
var listensTo = (entry, heard) => entry.event === heard.event && (entry.workflow === null || entry.workflow === heard.workflow) && (entry.step === null || entry.step === heard.step) && entry.labels.every((label) => heard.labels.some((one) => one.key === label.key && one.value === label.value));
var handsOver = (cursor, settled3, held3) => !settled3.includes(cursor) && !held3.includes(cursor);
var nextOf = (run3) => run3.some((one) => one === "calling") ? -1 : run3.findIndex((one) => one === "ready");
var triedAgainAfter = (tries) => {
  if (tries >= 4) return null;
  if (tries === 1) return 1e3;
  return tries === 2 ? 1e4 : 6e4;
};
var passed = (settled3) => {
  const first = settled3.findIndex((one) => !one);
  return first < 0 ? settled3.length : first;
};
var startOf3 = (kept, expired) => {
  if (kept.kind === "none") return { from: "now", skippedSince: null };
  return kept.kind === "kept" && !expired ? { from: "place" } : { from: "now", skippedSince: kept.since };
};

// ../../../sdk/src/place.ts
import fs9 from "node:fs";
import path8 from "node:path";
var RECENT = 1e3;
var isPlace = (value) => {
  const place2 = value;
  return typeof place2?.after === "string" && typeof place2.at === "string" && Array.isArray(place2.settled);
};
var placeIn = (dir) => {
  const file = path8.join(dir, "events.json");
  let after2;
  let before = [];
  let arrived = [];
  let recent = [];
  let written2 = "";
  const save = () => {
    if (after2 === void 0) return;
    const settled3 = [...before, ...arrived.filter((one) => one.settled && !one.mark).map((one) => one.cursor)];
    const says = JSON.stringify({ after: after2, settled: settled3 });
    if (says === written2) return;
    fs9.writeFileSync(`${file}.new`, JSON.stringify({ after: after2, settled: settled3, at: (/* @__PURE__ */ new Date()).toISOString() }));
    fs9.renameSync(`${file}.new`, file);
    written2 = says;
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
      if (!fs9.existsSync(file)) return { kept: { kind: "none" }, after: "" };
      try {
        const place2 = JSON.parse(fs9.readFileSync(file, "utf8"));
        if (isPlace(place2)) {
          after2 = place2.after;
          before = place2.settled;
          return { kept: { kind: "kept", since: place2.at }, after: after2 };
        }
      } catch {
        before = [];
      }
      return { kept: { kind: "unread", since: fs9.statSync(file).mtime.toISOString() }, after: "" };
    },
    /** The arrival of an event that is handed over, which `settle` is given; null for a repeat, which is not. */
    takes: (cursor) => {
      const known = arrived.some((one) => one.cursor === cursor);
      const held3 = arrived.filter((one) => !one.settled).map((one) => one.cursor);
      const settled3 = arrived.filter((one) => one.settled).map((one) => one.cursor);
      const fresh = handsOver(cursor, [...recent, ...before, ...settled3], held3);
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
  const settled3 = (arrival) => {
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
    if (owed.hooks === 0) settled3(owed.arrival);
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
    const about3 = `${event.name} of ${event.run}${event.step === void 0 ? "" : ` ${event.step}`}`;
    const handed = await callFor(working, about3);
    if (handed === null) return pause(handing, UNREAD_MS);
    try {
      await hook({ ...handed, event });
    } catch (err) {
      if (signal.aborted) return void 0;
      handing.tries += 1;
      const again = triedAgainAfter(handing.tries);
      log2(`${about3}: ${messageOf(err)}: ${again === null ? `dropped after ${handing.tries} tries` : `tried again in ${again / 1e3} s`}`);
      if (again !== null) return pause(handing, again);
    }
    return void done(handing);
  };
  const look = (run3) => {
    if (signal.aborted) return;
    const handings = runs2.get(run3) ?? [];
    const next = handings[nextOf(handings.map(({ standing: standing2 }) => standing2))];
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
    if (listening.length === 0) return settled3(arrival);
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
  const { said, stateDirectory, api: api2, clock, log: log2, signal } = working;
  const place2 = placeIn(stateDirectory);
  const { take, room } = handerOf(working, place2);
  const selector = `lifecycle=v1,reason in (${[...new Set(said.events.map(({ event }) => event))].join(",")})`;
  const { well, ended: ended2 } = outage(working, "the events");
  const begun = async (kept2, after3, expired2) => {
    const from = startOf3(kept2, expired2);
    if (from.from === "place") return after3;
    const end = await api2.eventsEnd() ?? "";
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
      for await (const { type, object } of api2.watchEvents(selector, last2)) {
        well();
        if (type === "BOOKMARK") place2.mark(object.metadata.resourceVersion);
        else if (type === "ADDED") take(object);
        last2 = object.metadata.resourceVersion ?? last2;
        since = { kind: "kept", since: (/* @__PURE__ */ new Date()).toISOString() };
        await room();
      }
      ended2("the watch closed");
    } catch (err) {
      expired = started && isExpired(err);
      if (!expired) ended2(messageOf(err));
    }
    await clock.sleep(REOPEN_MS, signal);
  }
};

// ../../../sdk/src/serving.ts
var BACKSTOP_MS3 = 2e3;
var LINE_MOST = 6e4;
var servingDue = (named3, atWork) => ({
  start: named3.filter((factory) => !atWork.some((one) => one.factory === factory)),
  leave: atWork.filter((one) => !one.leaving && !named3.includes(one.factory)).map((one) => one.factory)
});
var aboutFactory = (log2, factory) => (message) => {
  for (const line of message.split("\n"))
    for (let at = 0; at === 0 || at < line.length; at += LINE_MOST) log2(`[factory/${factory}] ${line.slice(at, at + LINE_MOST)}`);
};
var settled2 = async (atWork) => {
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
    const api2 = apiOf({ server, factory: name, token, signal: until });
    const working = { said, factory: name, stateDirectory, api: api2, clock, log: log2, failed, signal: until, atWork: /* @__PURE__ */ new Set() };
    await Promise.all([
      ...said.conditions.length + said.duties.length === 0 ? [] : [answering(working).catch(failed)],
      ...said.events.length === 0 ? [] : [hearing(working).catch(failed)]
    ]);
    await settled2(working.atWork);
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
  if (fs10.existsSync(file) && fs10.readFileSync(file, "utf8") === text) return;
  const hidden = path9.join(path9.dirname(file), `.${path9.basename(file)}.${process.pid}`);
  fs10.writeFileSync(hidden, text);
  fs10.renameSync(hidden, file);
};
var watched = (dir, signal, wake) => {
  try {
    fs10.watch(dir, { signal }, wake).on("error", () => {
    });
  } catch {
    return;
  }
};
var servingShared = async (running, dir) => {
  const { clock, log: log2, signal } = running;
  const atWork = /* @__PURE__ */ new Map();
  const ends2 = /* @__PURE__ */ new Set();
  let observedGeneration = 0;
  let wake = () => {
  };
  let unread;
  const say = () => {
    const serving = { observedGeneration, factories: [...atWork.keys()] };
    writtenWhole(path9.join(dir, "serving.json"), `${JSON.stringify(serving)}
`);
  };
  const begin = (factory) => {
    const { ended: ended2, leave } = attached(running, factory, aboutFactory(log2, factory.name));
    atWork.set(factory.name, { leaving: false, leave });
    const end = ended2.then(() => {
      ends2.delete(end);
      atWork.delete(factory.name);
      wake();
    });
    ends2.add(end);
  };
  const pass = () => {
    const told2 = JSON.parse(fs10.readFileSync(path9.join(dir, "factories.json"), "utf8"));
    const due = servingDue(
      told2.factories.map(({ name }) => name),
      [...atWork].map(([factory, { leaving }]) => ({ factory, leaving }))
    );
    for (const [name, one] of atWork)
      if (due.leave.includes(name)) {
        one.leaving = true;
        one.leave();
      }
    observedGeneration = told2.generation;
    const starting = told2.factories.filter(({ name }) => due.start.includes(name));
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
  await Promise.all(ends2);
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
  const ended2 = dir.trim() === "" ? attached(running, { name, stateDirectory }, log).ended : servingShared(running, dir);
  const late = new Promise((resolve) => signal.addEventListener("abort", resolve, { once: true })).then(
    () => CLOCK.sleep(STOP_MS, new AbortController().signal)
  );
  await Promise.race([ended2, late]);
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
await run2(github_default);
