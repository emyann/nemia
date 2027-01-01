/**
 * How a CI job reads: the lines of a failing one's log that say whose it is, and how a check of a commit reads (its name, whether it is
 * over, its verdict, the latest run of each, and the jobs that did not pass as a refusal
 * lists them), with what is said of a red at the merge. A job no line failed is still the change's where the command that failed
 * counted its own faults (`refusal`). It also decides whose a red job is and whether a red context is worth a second run
 * before the step hears of it (`toldOf`, `rerunDue`, proved by `contracts/second-run.contract.ts`). Pure.
 */
import type { RerunDue, Second, Told, ToldOf } from '../../contracts/second-run.contract.ts';

export type { Second, Told };

/** The most lines the refusal prints of one failing job's log: enough to read, never a log in a closeout. */
const JOB_LINES = 40;

/** The most lines from the end of a job's log the refusal prints where the log names no failing test: a typecheck, a lint, a build. */
const TAIL_LINES = 30;

/** How far past a line naming a failing test its assertion is looked for, in lines of the log, and how many of them are kept. */
const AFTER_LINES = 30;
const DETAIL_LINES = 14;

/** The byte order mark GitHub opens a job's log with, built from its code so no raw mark sits in this file. */
const BOM = String.fromCharCode(0xfeff);

/** The terminal's escape and bell, built from their codes so no raw one sits in this file. */
const [ESC, BEL] = [String.fromCharCode(0x1b), String.fromCharCode(0x07)];

/**
 * A terminal escape sequence, which a job's log is full of: a control sequence (`ESC [ … m`, a colour), an operating system command
 * (`ESC ] … BEL`, or ended by `ESC \`: a link, a title), or a two-byte escape. The next try reads plain lines.
 */
const ESCAPES = new RegExp(String.raw`${ESC}\[[0-?]*[ -/]*[@-~]|${ESC}\][^${BEL}${ESC}]*(?:${BEL}|${ESC}\\)|${ESC}[@-_]`, 'g');

/**
 * A line of a job's log as GitHub serves it, without its escape sequences (`ESCAPES`), the timestamp it prefixes each with and the mark
 * it opens the log with.
 */
const unstamped = (line: string) =>
  line
    .replace(ESCAPES, '')
    .replace(BOM, '')
    .replace(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z ?|\r$/g, '');

/** A line without the prefix a monorepo's task runner gave it (`pkg:test: `), as Nemia's own check reads one. */
const bare = (line: string) => line.replace(/^\S+:\S+: /, '');

/**
 * A runner's own line for a subject that failed, `<tool>: FAILED — <subject>: <why>`, also said by one of its workers as `<tool>: worker
 * <n> FAILED — …` and relayed with the worker's tag before it (`[w<n>] `): its subject, which names the page or the case, and the rest.
 * The runner prints one such failure several times — by the worker, by the runner, again in a headline — so the subject, never the whole
 * line, is what says it once.
 */
const SUBJECT_FAILED = /^\s*(?:\[[^\]\s]+\] )?[\w.-]+: (?:worker \d+ )?FAILED — (.+)$/;

/** The subject of a runner's failed line (`SUBJECT_FAILED`): what it says before its first `: `, or all of it where it says no reason. */
const subjectOf = (line: string) => {
  const said = SUBJECT_FAILED.exec(bare(line))?.[1];
  return said === undefined ? undefined : said.split(': ')[0].trim();
};

/**
 * A test Vitest's reporters say failed, by the two lines its default reporter prints of one. Where the test ran, ` × <test> <ms>ms`, under
 * its suites, each on a `❯ <suite>` line of its own above it: its own name alone. In its summary of the failed tests, ` FAIL  <file> >
 * <suite> > <test>`, the badge of its project before the file where it has several (` <project> ` padded with spaces where it colours,
 * `|<project>|` where it does not), the file's line after it where it is asked to, ` FAIL  <file> [ <file> ]` for a file that failed
 * before a test of it ran. `key` says each once (`keyOf`): the summary by its file, the last word before its first ` > `, without its
 * line, and the suites and the test after it, so no badge is read; the line where it ran by its name, dropped where a summary names that
 * test (`failures`).
 */
const vitestTest = (line: string) => {
  const said = /^\s*(FAIL|×)\s+(.+?)$/.exec(bare(line));
  if (said === null) return undefined;
  const [, mark, rest] = said;
  if (mark === '×') {
    const name = rest.replace(/ \d+(?:\.\d+)?m?s$/, '').trim();
    return { key: `× — ${name}`, name, summary: false };
  }
  const path = rest.replace(/ \[ [^\]]+ \]$/, '').trim();
  const at = path.indexOf(' > ');
  if (at === -1) return { key: `FAIL — ${path.split(/\s+/).at(-1) ?? path}`, name: path, summary: true };
  const file = (path.slice(0, at).split(/\s+/).at(-1) ?? '').replace(/:\d+$/, '');
  const named = path.slice(at + 3);
  return { key: `FAIL — ${file} > ${named}`, name: named.split(' > ').at(-1) ?? named, summary: true };
};

/**
 * Whether `line` fails a job: a test node's reporters name, `✖` (spec) or `not ok ` (TAP) after its indent — never the heading
 * `✖ failing tests:` the spec reporter lists them again under, the rule of Nemia's own check, copied, since a program imports
 * nothing — a test Vitest says failed (`vitestTest`), a runner's failed subject (`SUBJECT_FAILED`), a TypeScript error
 * (`<path>(<line>,<col>): error TS<n>: …`) or oxlint's ` x <rule>: …` (`×` where it draws). A contract tsverify
 * did not prove is read with the lines under it (`contractAt`), since its own line alone may say `✓`.
 */
const failing = (line: string) => {
  const said = bare(line);
  const test = /^\s*((?:✖|not ok ).*)$/.exec(said);
  if (test !== null) return !test[1].startsWith('✖ failing tests:');
  return (
    vitestTest(line) !== undefined ||
    subjectOf(line) !== undefined ||
    /^\s*\S.*?(?:\(\d+,\d+\)|:\d+:\d+)(?::| -) error TS\d+: /.test(said) ||
    /^\s*[x×] \S+: /.test(said)
  );
};

/** The marks a contract verifier prints before a verdict that is not proved: every verdict's mark but `✓`, proved. */
const UNPROVED = '✗⊘◐○~?!';

/**
 * A contract as tsverify's text report prints one: two spaces in, the mark of the worst of its laws (`✓` or one of `UNPROVED`), its
 * name padded, then `not verified` or its tally (`3 laws`, `2 bounded, 1 proved`). The lines under it, further in, are tsverify's own
 * words of each law and obligation (a division, an element write) not proved; the line above it at no indent names its file.
 */
const CONTRACT = new RegExp(
  `^ {2}[✓${UNPROVED}] \\S+ {2,}(?:not verified|.*?\\b\\d+ (?:laws?|proved|inconsistent|unmeetable|counterexample|unsupported|undecided|unknown|bounded|vacuous)\\b)`,
  'u',
);

/** How far in `line` is said, in spaces. */
const indentOf = (line: string) => line.length - line.trimStart().length;

/**
 * The contract not proved at `at` in `all` (`CONTRACT`), as the lines that say it: its file, the contract's line, then each line further
 * in under it, at most `DETAIL_LINES`; and what says it once, its file and its line, since a report can print it again in a closing
 * section. A contract is not proved where its own mark, or that of a line under it, is one of `UNPROVED`: an obligation not proved fails
 * the run under a contract whose laws all hold, marked `✓`. `undefined` where the line is no contract, or one proved.
 */
const contractAt = (all: readonly string[], at: number) => {
  const line = all[at] ?? '';
  const said = bare(line);
  if (!CONTRACT.test(said)) return undefined;
  const file = all
    .slice(0, at)
    .reverse()
    .find((line) => line.trim() !== '' && indentOf(bare(line)) === 0);
  const under: string[] = [];
  for (const next of all.slice(at + 1)) {
    if (next.trim() === '' || indentOf(bare(next)) <= 2) break;
    under.push(next);
  }
  const marked = (said: string) => UNPROVED.includes(said.trimStart()[0] ?? ' ');
  if (![said, ...under.map(bare)].some(marked)) return undefined;
  return {
    key: `contract — ${file?.trim() ?? ''} ${said.trim()}`,
    lines: [...(file === undefined ? [] : [file]), line, ...under.slice(0, DETAIL_LINES)],
  };
};

/** What says a failing line once: a test Vitest failed by its name, a runner's failure by its subject, any other by the line itself. */
const keyOf = (line: string) => {
  const test = vitestTest(line);
  if (test !== undefined) return test.key;
  const subject = subjectOf(line);
  return subject === undefined ? bare(line).trim() : `FAILED — ${subject}`;
};

/**
 * Whether `line` ends the lines that tell one failing test: the next test, a pass (`✔`, Vitest's `✓`), a summary, the spec reporter's
 * location line, the rule Vitest draws between two failures (`⎯`).
 */
const ends = (line: string) => /^\s*(?:✔|✓|ℹ|ok |# Subtest|test at |⎯)/.test(bare(line)) || failing(line);

/**
 * Whether `line` tells why a test failed: an error's line (`AssertionError …`, `Error: …`), the diff (`+ actual - expected`, `+`, `-`), the
 * location oxlint draws under its rule (`,-[src/a.ts:3:7]`, `╭─[…]`), and Vitest's error under a test where it ran (`→ <message>`) and the
 * frame it draws under an error (`❯ <file>:<line>`).
 */
const detail = (line: string) => {
  const said = bare(line).trim();
  return (
    /^[+-](?:\s|$)/.test(said) ||
    /^(?:,-|╭─)\[/.test(said) ||
    /^(?:❯ \S+:\d+|→ \S)/.test(said) ||
    (/error/i.test(said) && !said.startsWith('at '))
  );
};

/**
 * Whether `line` tells why a runner's subject failed: what it looked like as the runner pictured it (`what it looked like: <file>`) and,
 * where it says one, what it then failed on — its indented `what …: ` lines, and none of the call log or server lines around them.
 */
const told = (line: string) => /^\s*(?:\[[^\]\s]+\] )?\s*what [^:]*: \S/.test(bare(line));

/**
 * Whether `line` is GitHub's own after the job's steps ran: the post-job cleanup, the git commands it runs there, the orphans it ends.
 * A tail drops them, and everything from `Post job cleanup.` on: none of it says why the job failed.
 */
const postJob = (line: string) => /^(?:Post job cleanup\.?|\[command\]\/usr\/bin\/git |Cleaning up orphan processes)/.test(line.trim());

/**
 * What a failing job's log says of why it failed: each line that fails it (`failing`) once, in order, with the lines after it that tell
 * why (`detail`, or `told` of a runner's failed subject) — the occurrence that tells most, since the spec reporter prints the test bare
 * where it ran and with its error under `✖ failing tests:`, and a runner its failure where it failed, again from the worker that ran
 * it and again in a headline, and Vitest a test where it ran and again in its summary, which alone is kept where both are — bounded by
 * `JOB_LINES`; a contract not proved with its file and the lines under it (`contractAt`), once. A log with no such line gives its
 * last `TAIL_LINES` before GitHub's post-job lines (`postJob`) instead.
 */
export function failures(log: string) {
  const all = log.split('\n').map(unstamped);
  const seen = new Map<string, string[]>();
  all.forEach((line, i) => {
    const contract = contractAt(all, i);
    if (contract !== undefined) {
      if ((seen.get(contract.key)?.length ?? -1) <= contract.lines.length) seen.set(contract.key, contract.lines);
      return;
    }
    if (!failing(line)) return;
    const [after, why] = [[] as string[], subjectOf(line) === undefined ? detail : told];
    for (const next of all.slice(i + 1, i + 1 + AFTER_LINES)) {
      if (ends(next)) break;
      if (why(next) && after.length < DETAIL_LINES) after.push(next);
    }
    const key = keyOf(line);
    if ((seen.get(key)?.length ?? -1) <= after.length) seen.set(key, [line, ...after]);
  });
  const tests = all.map(vitestTest);
  const summarised = new Set(tests.flatMap((test) => (test?.summary ? [test.name] : [])));
  const ran = new Set(tests.flatMap((test) => (test && !test.summary && summarised.has(test.name) ? [test.key] : [])));
  const kept = [...seen].filter(([key]) => !ran.has(key));
  if (kept.length) return { lines: kept.flatMap(([, lines]) => lines).slice(0, JOB_LINES), tests: true };
  const cleanup = all.findIndex((line) => /^Post job cleanup\.?$/.test(line.trim()));
  const before = cleanup === -1 ? all : all.slice(0, cleanup);
  return { lines: before.filter((line) => line.trim() && !postJob(line)).slice(-TAIL_LINES), tests: false };
}

/** What opens a runner's line for a step that failed, and the whole line where the step's command ended by itself and was not cut off. */
const ERRED = '##[error]';
const EXITED = /^##\[error\]Process completed with exit code \d+\.?$/;

/** The line a runner opens a step's log with, its command under it, and the line that closes that heading. */
const [OPENS, OPENED] = ['##[group]Run ', '##[endgroup]'];

/**
 * A command's own count of what it refused, a count above zero and the word for what it counts: `<tool>: 24 faults: …`, `Found 3 errors`,
 * `3 errors, 1 warning`. The count ends what is said there, so one of what was mended (`2 problems fixed`) is none. The name it says its
 * lines under, where it has one, and the count.
 */
const COUNTED =
  /^\s*([\w@./-]+: )?(?:found )?([1-9]\d*) (?:fault|error|problem|failure|violation)s?(?: found| generated)?(?=$|[:.]| \(| in |,? (?:and )?\d)/i;

/** Where the last line of `lines` that `is` holds of stands; -1 where it holds of none. */
const lastOf = (lines: readonly string[], is: (line: string) => boolean) => lines.map(is).lastIndexOf(true);

/** The most faults `refusal` quotes of one job, beside the count, and the most characters it keeps of a line. */
const FAULTS = 4;
const LINE_CHARS = 240;

/**
 * What the command that failed a job says it refused, where it counted its faults itself: the first `FAULTS` of them, then its count
 * (`COUNTED`), each cut at `LINE_CHARS`. This is what tells such a job from one the machine failed, whatever the tool: a command that got
 * as far as counting what is wrong with the work judged the work, where an install, a network step or a runner lost ends with no count.
 * Read only in the last step that failed, and only where its command ended by itself (`EXITED`), so a step cut off at its time limit, and
 * a count printed by an earlier step, one the job went on from included, say nothing. A line is quoted whole, with the file and the line
 * it names. A count of `n` is of the `n` lines before it said under the same name, or of the `n` lines before it where the command
 * names itself on none. Empty where there is no such count.
 * @param log The job's log, as GitHub serves it.
 */
export function refusal(log: string) {
  const all = log.split('\n').map((line) => unstamped(line).trimEnd());
  const exit = lastOf(all, (line) => line.startsWith(ERRED));
  if (!EXITED.test(all[exit] ?? '')) return [];
  const step = all.slice(0, exit);
  const ran = step.slice(lastOf(step, (line) => line.startsWith(OPENS)) + 1);
  const said = ran.slice(ran.indexOf(OPENED) + 1).filter((line) => line.trim());
  const at = lastOf(said, (line) => COUNTED.test(bare(line)));
  const [count, name = '', faults] = COUNTED.exec(bare(said[at] ?? '')) ?? [];
  if (count === undefined) return [];
  const counted = said.slice(0, at).filter((line) => bare(line).trimStart().startsWith(name));
  return [...counted.slice(-Number(faults)).slice(0, FAULTS), said[at] ?? ''].map((line) =>
    line.length > LINE_CHARS ? `${line.slice(0, LINE_CHARS)}…` : line,
  );
}

/**
 * A check of a commit, a check run or a status context, as either script reads one: each field absent where GitHub gives none.
 * `startedAt` is when a check run started; Go's zero time (`0001-01-01T00:00:00Z`) for one still queued.
 */
export type Check = Partial<Record<CheckField, string>>;
type CheckField = 'name' | 'context' | 'status' | 'state' | 'conclusion' | 'detailsUrl' | 'targetUrl' | 'workflowName' | 'startedAt';

/** The one conclusion that is a pass: a skipped, cancelled or neutral CI context is no verdict to land on. */
export const PASSED = 'SUCCESS';

/** The states of a check that is not over: anything else is a verdict. */
const PENDING = new Set(['QUEUED', 'IN_PROGRESS', 'WAITING', 'PENDING', 'REQUESTED', 'EXPECTED']);

/** The name of a check, a check run's or a status context's. */
export const nameOf = (entry: Check) => entry.name ?? entry.context ?? '';

/** Whether a check is not over yet. */
export const pending = (entry: Check) => PENDING.has((entry.status ?? entry.state ?? '').toUpperCase());

/** The verdict of a check, a check run's conclusion or a status context's state, upper-cased; empty where it has neither. */
export const verdict = (entry: Check) => (entry.conclusion ?? entry.state ?? '').toUpperCase();

/** Where a person reads the check: a check run's details, a status context's target. */
export const linkOf = (entry: Check) => entry.detailsUrl ?? entry.targetUrl ?? '';

/** How `ours`, the CI context's checks of a commit, read now. */
export function seenOf(ours: readonly Check[]) {
  if (ours.length === 0) return 'absent';
  if (ours.every(pending)) return 'pending';
  return ours.every((entry) => verdict(entry) === PASSED) ? 'passed' : 'failed';
}

/** When `entry` started, in milliseconds; a run not started yet — no time, one that does not parse, or Go's zero time — is the newest. */
const startOf = (entry: Check) => {
  const at = Date.parse(entry.startedAt ?? '');
  return Number.isNaN(at) || at < 0 ? Number.POSITIVE_INFINITY : at;
};

/** What makes two rollup entries runs of one check: a status context's name, or a check run's name within its workflow. */
const checkKey = (entry: Check) =>
  entry.context !== undefined ? `status ${entry.context}` : `run ${entry.name ?? ''}\u0000${entry.workflowName ?? ''}`;

/**
 * The latest run of each check in `entries`, in the rollup's order: a check re-run, or run again on another event of the same head (a
 * `labeled` after an `opened`), leaves its earlier runs in the rollup, and only the newest is its verdict, as GitHub's branch protection
 * and `gh pr checks` read it. The newest by `startedAt`, one not started counting as newest; of two that tie, the later in the rollup.
 */
export function latest<T extends Check>(entries: readonly T[]) {
  const newest = new Map<string, number>();
  entries.forEach((entry, i) => {
    const was = newest.get(checkKey(entry));
    const prior = was === undefined ? undefined : entries[was];
    if (prior === undefined || startOf(entry) >= startOf(prior)) newest.set(checkKey(entry), i);
  });
  const kept = new Set(newest.values());
  return entries.filter((_, i) => kept.has(i));
}

/** The verdicts of a job that did not fail it: a job that is over with any other did not pass. */
const NOT_FAILED: ReadonlySet<string> = new Set([PASSED, 'SKIPPED', 'NEUTRAL']);

/** The entries of `entries` named `check`. */
export const named = <T extends Check>(entries: readonly T[], check: string) => entries.filter((entry) => nameOf(entry) === check);

/** The most jobs that did not pass a refusal names, and whose log `ci.ts` reads. */
export const JOBS = 10;

/** `listed` by name and verdict, or state where it has none yet, with its URL, one a line, at most `JOBS` of them. */
export const listing = (listed: readonly Check[]) => [
  ...listed.slice(0, JOBS).map((e) => `    ${nameOf(e)}: ${verdict(e) || e.status?.toLowerCase() || 'no verdict'} ${linkOf(e)}`.trimEnd()),
  ...(listed.length > JOBS ? [`    … and ${listed.length - JOBS} more`] : []),
];

/**
 * A landing as the words on CI at the merge name it: its pull request's number and address, its merge commit, the base
 * branch it is on, and the CI context waited on.
 */
export type Landing = { number: number; url: string; oid: string; onto: string; check: string };

/**
 * Where a person reads a commit of the repository the landing's pull request is of.
 * @param l The landing.
 * @param sha The commit.
 */
export const commitUrl = (l: Landing, sha: string) => `${l.url.replace(/\/pull\/\d+$/, '')}/commit/${sha}`;

/** What every refusal of a red merge says: the merge stands, and nothing was taken back. */
const stands = (l: Landing) => `  The merge stands and nothing was taken back: #${l.number} is on \`${l.onto}\`.`;

/** Why the merge's own `ours`, `superseded`, carry no verdict: every run cancelled, or none reported. */
export const noVerdict = (ours: readonly Check[]) =>
  ours.length
    ? "the merge's own run was cancelled, most likely replaced by a newer run of the base's CI"
    : "the merge's own was not reported there";

/**
 * Why a red context at `sha` on the base is refused: where — the merge, which turned the base red, or the base's tip, which holds the
 * merge that had `none` of its own — and the jobs that did not pass with their URLs.
 * @param l The landing.
 * @param sha The commit that is red.
 * @param entries The commit's checks.
 * @param none Why the merge has no verdict of its own, where the red is the tip's.
 * @param rerun The lines that say why nothing was re-run, after the first line.
 * @param twice Whether the jobs were re-run once and are red again.
 */
export function reddened(l: Landing, sha: string, entries: readonly Check[], none?: string, rerun: string[] = [], twice = false) {
  const [at, merge] = [sha.slice(0, 12), `the merge of #${l.number}`];
  return [
    none === undefined
      ? `\`${l.check}\` is red on \`${l.onto}\` at ${at}, ${merge}: this landing turned the base branch red.`
      : `\`${l.check}\` is red on \`${l.onto}\` at ${at}, the base's tip, which holds ${l.oid.slice(0, 12)}, ${merge}: ${none}. ` +
        'The base branch is red there.',
    ...rerun,
    stands(l),
    `  The jobs that did not pass (${commitUrl(l, sha)}):`,
    ...listing(entries.filter((entry) => !pending(entry) && !NOT_FAILED.has(verdict(entry)))),
    ...(twice ? [`  Red twice, the second time after a re-run: this is a real break of \`${l.onto}\`, not a flake.`] : []),
  ];
}

/**
 * Whose a red job is: the change's, the machine's, or untold where its failure's log could not be read.
 * @param job The red job, by its conclusion and what its log said.
 */
export const toldOf: ToldOf = (job) => {
  if (job.verdict !== 'FAILURE') return 'machine';
  if (job.reading === 'failing' || job.reading === 'refused') return 'change';
  return job.reading === 'unread' ? 'untold' : 'machine';
};

/**
 * Whether a red context is re-run once, or reported now.
 * @param told Whose each of its red jobs is.
 */
export const rerunDue: RerunDue = (told) => (told.includes('change') ? 'report' : 'rerun');
