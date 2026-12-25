/**
 * Whether what a landing would merge is what a person accepted, which `land.ts` imports: the gates of a run that ask a yes for each file
 * its branch changes (`gate.files` of a step, as the api serves it), read where they stand before the land step (`gatesBefore`); whether
 * each accepted the very head that would land (`acceptedAt`, `acceptedHere`); and the accepted files the base changed too, which a merge
 * may blend into a content nobody accepted (`blendedWith`). It names no add-on and reads no closeout: any step before the landing whose
 * gate asks about files is one. Every read of git is made in the folder the process is in.
 */
import { type Branch, descends } from './landing.ts';
import { git } from './exec.ts';

/** The files a step's gate asks about, as the api serves them: the commit they were read at, those still asked, those accepted before. */
type GateFiles = {
  head: string | null;
  items: readonly { path: string; accepted: boolean }[];
  kept?: readonly { path: string }[];
};

/** A served run, as far as its gates are read: what each step waits on, and each step's gate. */
export type GatedRun = {
  spec: { steps: readonly { name: string; after: readonly string[] }[] };
  status: { steps: readonly { name: string; current: unknown; gate?: { files?: GateFiles } | null }[] };
};

/** A gate that asks about files, by the step it is on. */
export type Gate = { step: string; files: GateFiles };

/**
 * The gates that ask about files among the steps `land` waits on, directly or through others, that the run reached.
 * @param run The served run.
 * @param land The land step.
 */
export function gatesBefore(run: GatedRun, land: string) {
  const before = new Set<string>();
  const waiting = [land];
  for (let at = waiting.pop(); at !== undefined; at = waiting.pop())
    for (const name of run.spec.steps.find((step) => step.name === at)?.after ?? [])
      if (!before.has(name)) {
        before.add(name);
        waiting.push(name);
      }
  return run.status.steps.flatMap(({ name, current, gate }) =>
    before.has(name) && current !== null && gate?.files ? [{ step: name, files: gate.files } satisfies Gate] : [],
  );
}

/** The files the gates still ask a yes for. */
const owedIn = (gates: readonly Gate[]) => gates.flatMap(({ files }) => files.items.filter((it) => !it.accepted).map((it) => it.path));

/**
 * Whether every gate read the commit `head` and each file it lists there is accepted; true where there is no gate.
 * @param gates The run's gates.
 * @param head The commit that would land.
 */
export const acceptedAt = (gates: readonly Gate[], head: string) =>
  gates.every(({ files }) => files.head === head) && owedIn(gates).length === 0;

/** The branches of `named` whose tip the commit a gate read does not hold; all of them where it read none. */
const unheldBy = ({ files }: Gate, named: readonly Branch[]) =>
  named.filter(({ tip }) => files.head === null || !descends(tip, files.head));

/**
 * Whether every gate read a commit that holds the tip of each branch merged, and each file it lists is accepted.
 * @param gates The run's gates.
 * @param named The run's result branches, each with its tip.
 */
export const acceptedHere = (gates: readonly Gate[], named: readonly Branch[]) =>
  gates.every((gate) => unheldBy(gate, named).length === 0) && owedIn(gates).length === 0;

/** The paths git says differ between two commits, each file by its own name. */
const differing = (from: string, to: string) =>
  git(`what differs between ${from.slice(0, 12)} and ${to.slice(0, 12)}`, 'diff', '--name-only', '--no-renames', '-z', from, to)
    .split('\0')
    .filter(Boolean);

/**
 * The files accepted at a gate, or asked about there, that `onto` changed too since `head` forked from it and holds with another content:
 * git may merge the two into a third that nobody accepted.
 * @param gates The run's gates.
 * @param onto The base's commit, or a name of it.
 * @param head The commit that would land.
 */
export function blendedWith(gates: readonly Gate[], onto: string, head: string) {
  const asked = [...new Set(gates.flatMap(({ files }) => [...files.items, ...(files.kept ?? [])].map((it) => it.path)))];
  if (asked.length === 0) return [];
  const fork = git(`where ${head.slice(0, 12)} forked from ${onto}`, 'merge-base', onto, head);
  const [theirs, ours, apart] = [differing(fork, onto), differing(fork, head), differing(onto, head)].map((paths) => new Set(paths));
  return asked.filter((path) => theirs?.has(path) && ours?.has(path) && apart?.has(path)).sort();
}

/** The most files a message names; the rest are counted. */
const NAMED = 10;

/** The files of `paths` in a sentence: the first ten, and how many more. */
export const filesSaid = (paths: readonly string[]) =>
  `${paths.slice(0, NAMED).join(', ')}${paths.length > NAMED ? ` and ${paths.length - NAMED} more` : ''}`;

/**
 * What `landed` waits on while a gate has yet to accept what would land: the files still asked, with the command that answers them, or the
 * commit its gate has not read.
 * @param id The run.
 * @param gates The run's gates.
 * @param named The run's result branches that would land.
 */
export function awaitingFiles(id: string, gates: readonly Gate[], named: readonly Branch[]) {
  const owed = owedIn(gates);
  const steps = gates.map(({ step }) => step).join(', ');
  if (owed.length)
    return {
      reason: 'AwaitingFiles' as const,
      owed: true,
      message: `${owed.length} ${owed.length === 1 ? 'file waits' : 'files wait'} for a yes at the gate of ${steps}: ${filesSaid(owed)}. Nothing lands until each is accepted: nemia decide ${id}`,
    };
  const unheld = [...new Set(gates.flatMap((gate) => unheldBy(gate, named).map((it) => it.branch)))];
  return {
    reason: 'AwaitingFiles' as const,
    owed: false,
    message: `the gate of ${steps} has not read ${unheld.map((it) => `\`${it}\``).join(', ') || 'the head that would land'} as it is now: Nemia's next pass reads the branch it asks about, and a person merges any other branch of the run into that one`,
  };
}
