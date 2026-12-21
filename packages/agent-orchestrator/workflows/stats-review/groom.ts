/**
 * `node groom.ts <closeout.json>` — the stats review's verdicts on the inbox's cards, checked against the lists the reviewer signed off
 * with and turned
 * into a report a person reads at his gate. The run's applying node carries out the changes once they approve (`delete` items
 * remove, `patch` items amend); this check writes no card and no plan.
 *
 * Takes the path of the reviewer's closeout, flat (`WF_CLOSEOUT`): its `period` (`to`, the last day read), its `verdicts`, one per card in
 * play, each a `card` by its name, a `verdict` (`done`, `replaced`, `stale` or `standing`), its `why`, the `commit` that merged a done
 * card's work, what replaced a replaced one (`by`), and a stale one's `facts`, each what the card says (`was`), what is true now (`now`)
 * and why; and its `remove` and `amend` lists, each item a card node's `{ name, resourceVersion, body, labels, files }`. It
 * grooms the cards of the run's own factory alone: the namespace `nemia get runs/<WF_RUN> -o json` serves the run in, a card of another
 * factory being neither judged nor asked for. It reads them with `nemia get cards -n <that factory> -o json`, run in `WF_WORKSPACE`,
 * each read bounded at 64 MiB of output (`OUTPUT_BYTES`), and checks the whole closeout before it writes anything.
 *
 * For each card a verdict or a list item names, `listingOf` (proved by `contracts/groom-lists.contract.ts`) holds the lists to the
 * verdict: a done or replaced card in play is listed once in `remove`, a stale one once in `amend` with the body `amendment` makes of
 * the card's body as served and his facts, a card no verdict asks an act on in neither, each at the `resourceVersion` the card stands at.
 * Then, under `WF_ARTIFACTS`, it writes `groom.md`, every verdict with what approval does to it (a done or replaced card is removed, a
 * stale one amended), and prints a line per done, replaced or stale card, the count of standing ones, and the path of `groom.md`, and
 * exits 0. A verdict on a card no longer in play, or gone, is skipped with a line: a person may have removed it while the reviewer read.
 *
 * Exits 1, naming the fix on stderr and writing nothing, when no closeout reached it, it holds no `verdicts`, `remove` or `amend` list, a
 * list item is not what its act needs (a card to remove with a body or labels, one to amend with labels), a verdict's word is not one of
 * the four, a card has two verdicts, a done card's commit is not on the base (`WF_BASE_REF`, which must be set, `git merge-base
 * --is-ancestor`), a replaced card says nothing replaced it, a stale card has no facts or one `amendment` cannot place, a card of the run's
 * factory in play filed before the period's last day has no verdict, or the lists do not hold a card as its verdict asks; and when
 * `WF_ARTIFACTS` or `WF_RUN` is unset, the run serves no namespace, or `nemia` fails or prints more than it reads. Whether the factory
 * lands on GitHub or in the checkout, it reads and writes the same: the base is the branch the run's work lands on. In a run of folders
 * (no `WF_BASE_REF`: the factory has no repository) it grooms nothing, and refuses a closeout that lists a card to remove or amend.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { GroomVerdict, Listed, Listing, ListingOf, ListingVerdict } from '../../contracts/groom-lists.contract.ts';
import { withLists } from './changes-lists.ts';

/** What a card's body says, what is true now, and why. */
export type Fact = { was: string; now: string; why: string };

/** Why `amendment` will not place a fact: none given, an empty `was`, `was` the same as `now`, `was` not in the body, or more than once. */
export type AmendmentRefusal = 'no-facts' | 'empty' | 'unchanged' | 'missing' | 'twice';

/** A body amended, or the first fact it could not place, by its index (-1 where there are none). */
export type Amendment = { kind: 'amended'; body: string } | { kind: 'refused'; reason: AmendmentRefusal; fact: number };

/**
 * `body` with each fact's `was` replaced by its `now`, in order, each found exactly once in the body as the facts before it left it;
 * refused at the first fact that is empty, unchanged, missing or found twice, so no amendment is a guess.
 */
export function amendment(body: string, facts: readonly Fact[]) {
  if (facts.length === 0) return { kind: 'refused', reason: 'no-facts', fact: -1 } satisfies Amendment;
  let now = body;
  for (const [i, fact] of facts.entries()) {
    if (fact.was === '') return { kind: 'refused', reason: 'empty', fact: i } satisfies Amendment;
    if (fact.was === fact.now) return { kind: 'refused', reason: 'unchanged', fact: i } satisfies Amendment;
    const at = now.indexOf(fact.was);
    if (at < 0) return { kind: 'refused', reason: 'missing', fact: i } satisfies Amendment;
    if (now.indexOf(fact.was, at + 1) >= 0) return { kind: 'refused', reason: 'twice', fact: i } satisfies Amendment;
    now = now.slice(0, at) + fact.now + now.slice(at + fact.was.length);
  }
  return { kind: 'amended', body: now } satisfies Amendment;
}

/**
 * Whether the lists hold one card as the verdict on it asks: `holds`, or the refusal due, in the order the contract's laws name them.
 * @param l The card as the check reads it: its verdict, where it is listed, and the versions and body to compare.
 */
export const listingOf: ListingOf = (l) => {
  if (l.listed === 'twice') return 'twice';
  const asked: Listed = !l.inPlay
    ? 'nowhere'
    : l.verdict === 'done' || l.verdict === 'replaced'
      ? 'remove'
      : l.verdict === 'stale'
        ? 'amend'
        : 'nowhere';
  if (l.listed === 'nowhere') return asked === 'nowhere' ? 'holds' : 'unlisted';
  if (asked === 'nowhere') return 'unasked';
  if (l.listed !== asked) return 'misplaced';
  if (l.versionRead !== l.versionNow) return 'moved';
  if (l.listed === 'amend' && !l.bodyAsFacts) return 'body';
  return 'holds';
};

/** A verdict's word. */
const VERDICTS = ['done', 'replaced', 'stale', 'standing'] as const;

type Verdict = { card: string; verdict: (typeof VERDICTS)[number]; why: string; commit: string; by: string; facts: Fact[] };

/** A card as `nemia get` serves it, the fields read here. */
type Served = {
  metadata: { name: string; creationTimestamp: string; resourceVersion?: string } & Record<string, unknown>;
  spec: { body?: string } & Record<string, unknown>;
  status?: { inPlay?: boolean; title?: string };
} & Record<string, unknown>;

/** A reason the closeout is refused: said on stderr, exit 1. */
class Refusal extends Error {}

const WHY_NOT: Record<AmendmentRefusal, string> = {
  'no-facts': 'it has no facts: say each fact that moved, or call the card standing',
  empty: 'its `was` is empty: quote what the card says',
  unchanged: 'its `was` and `now` are the same: drop the fact',
  missing: 'its `was` is not in the card: quote the card exactly, as it reads now',
  twice: 'its `was` is in the card more than once: quote enough around it that it is found once',
};

/** The closeout at `file`, parsed; refuses a missing argument, a file that does not read, or one that is not a JSON object. */
function readCloseout(file: string | undefined) {
  if (!file) throw new Refusal('no closeout reached the check: WF_CLOSEOUT is empty, so there are no verdicts to read');
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Refusal(`no closeout reached the check: ${file} does not read as JSON (${(err as Error).message})`, { cause: err });
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new Refusal(`no closeout reached the check: ${file} is not an object`);
  return parsed as Record<string, unknown>;
}

/** The period's last day, `YYYY-MM-DD`; refuses one that is not a day. */
function lastDay(closeout: Record<string, unknown>) {
  const to = (closeout.period as { to?: unknown } | undefined)?.to;
  if (typeof to !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(to))
    throw new Refusal(`period.to is ${JSON.stringify(to)}, not a day: say it YYYY-MM-DD, in UTC`);
  return to;
}

/**
 * Verdict `i`, checked field by field; refuses a field of the wrong type, a word not known, a replaced with no `by`, a done with no
 * commit. A stale card's facts are `amendment`'s to refuse, once the card is read.
 */
function verdictOf(value: unknown, i: number) {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const wrong = ['card', 'verdict', 'why', 'commit', 'by'].filter((k) => typeof v[k] !== 'string');
  const facts = Array.isArray(v.facts) ? v.facts : null;
  if (!facts || facts.some((f) => !f || typeof f !== 'object' || ['was', 'now', 'why'].some((k) => typeof f[k] !== 'string')))
    wrong.push('facts');
  if (wrong.length) throw new Refusal(`verdict #${i + 1}: ${wrong.join(', ')} must be text (facts a list of was, now and why)`);
  const verdict = { ...v, card: (v.card as string).trim() } as Verdict;
  const on = `verdict #${i + 1}, on ${JSON.stringify(verdict.card)}`;
  if (!verdict.card) throw new Refusal(`verdict #${i + 1} names no card: give the card's name, as nemia get cards lists it`);
  if (!VERDICTS.includes(verdict.verdict))
    throw new Refusal(`${on}: its verdict is ${JSON.stringify(verdict.verdict)}, not one of ${VERDICTS.join(', ')}`);
  if (verdict.verdict === 'replaced' && !verdict.by.trim())
    throw new Refusal(`${on}: a replaced card says what replaced it, in \`by\`: the decision or the card`);
  if (verdict.verdict === 'done' && !/^[0-9a-f]{7,40}$/i.test(verdict.commit.trim()))
    throw new Refusal(`${on}: a done card names the commit that merged its work, by its hash, in \`commit\``);
  return verdict;
}

/** The closeout's verdicts, checked whole; refuses a closeout with no list, and two verdicts on one card. */
function verdictsOf(closeout: Record<string, unknown>) {
  if (!Array.isArray(closeout.verdicts))
    throw new Refusal('the closeout names no `verdicts` list: sign off with one verdict per card in play, empty when none is');
  const verdicts = closeout.verdicts.map(verdictOf);
  const seen = new Set<string>();
  for (const v of verdicts) {
    if (seen.has(v.card)) throw new Refusal(`two verdicts are on the card ${v.card}: give each card one`);
    seen.add(v.card);
  }
  return verdicts;
}

/** Where `nemia` and `git` run: the run's workspace. */
const workspace = () => process.env.WF_WORKSPACE || process.cwd();

/**
 * The most `nemia` may print to one read here, 64 MiB, as the repository's own scripts bound git: Node's default, 1 MiB, is less than
 * a factory's card listing grows to, since the listing serves each card's body.
 */
const OUTPUT_BYTES = 64 << 20;

/** `nemia <args>`, its stdout parsed as JSON; refuses, naming the command, when it fails or prints more than `OUTPUT_BYTES`. */
function nemia(args: readonly string[]) {
  const ran = spawnSync('nemia', args, { cwd: workspace(), encoding: 'utf8', timeout: 60_000, maxBuffer: OUTPUT_BYTES });
  if (ran.error && 'code' in ran.error && ran.error.code === 'ENOBUFS')
    throw new Refusal(
      `nemia ${args.join(' ')} printed more than the ${OUTPUT_BYTES >> 20} MiB the groom reads, and running it again prints as much: ` +
        'take the cards that are done or replaced out of the inbox with `nemia delete cards/<card>`, ' +
        "or raise OUTPUT_BYTES in groom.ts of the stats-review workflow",
    );
  if (ran.status !== 0)
    throw new Refusal(
      `nemia ${args.join(' ')} failed (${ran.error?.message ?? `exit ${ran.status}`}): ${(ran.stderr ?? '').trim()}; run the check again once it answers`,
    );
  const out = (ran.stdout ?? '').trim();
  if (!out) return null;
  try {
    return JSON.parse(out);
  } catch (err) {
    throw new Refusal(`nemia ${args.join(' ')} did not print JSON (${(err as Error).message}): run the check again once it does`, {
      cause: err,
    });
  }
}

/**
 * The factory this run is in: its namespace, as `nemia get runs/<WF_RUN>` serves the run. Refuses where `WF_RUN` is unset or the run
 * does not read: no other factory's cards are this review's to judge.
 */
function factory() {
  const run = process.env.WF_RUN;
  if (!run) throw new Refusal('WF_RUN is not set, so the factory whose cards are groomed is not known: run this check in a run');
  const served = nemia(['get', `runs/${run}`, '-o', 'json']) as { metadata?: { namespace?: unknown } } | null;
  const namespace = served?.metadata?.namespace;
  if (typeof namespace !== 'string' || !namespace)
    throw new Refusal(`the run ${run} is served with no namespace, so its factory is not known: check nemia get runs/${run} -o yaml`);
  return namespace;
}

/** The cards the api serves in the factory `namespace`, by name. */
function cards(namespace: string) {
  const page = nemia(['get', 'cards', '-n', namespace, '-o', 'json']) as { items?: Served[] } | null;
  return new Map((page?.items ?? []).map((card) => [card.metadata.name, card]));
}

/**
 * Refuses a done card whose commit is not on the base.
 * @param verdicts The closeout's verdicts.
 * @param base The branch the run's work lands on (`WF_BASE_REF`).
 */
function checkMerged(verdicts: readonly Verdict[], base: string) {
  const done = verdicts.filter((v) => v.verdict === 'done');
  for (const v of done) {
    const ran = spawnSync('git', ['merge-base', '--is-ancestor', v.commit.trim(), base], {
      cwd: workspace(),
      encoding: 'utf8',
      timeout: 60_000,
    });
    if (ran.status !== 0)
      throw new Refusal(
        `the card ${v.card} is said done by ${v.commit.trim()}, which is not on the base ${base}: name the commit on the base that merged it, or give another verdict`,
      );
  }
}

/** One item of the reviewer's `remove` or `amend` list, as a card node reads it. */
type Item = { name: string; resourceVersion: string | null; body: string | null; labels: string[]; files: string[] };

/**
 * What each list asks of its items: a card to remove carries no body, no labels and no files, one to amend carries a body and no labels
 * or files, so the card's own files stay.
 */
const LISTS = { remove: 'no body, no labels and no files', amend: 'its whole body, and no labels or files' } as const;

/** The closeout's list `key`, each item checked as the card node reads it; refuses a missing list and an item the act cannot use. */
function itemsOf(closeout: Record<string, unknown>, key: keyof typeof LISTS) {
  const list = closeout[key];
  if (!Array.isArray(list))
    throw new Refusal(
      `the closeout names no \`${key}\` list: sign off with one, empty when no card is to be ${key === 'remove' ? 'removed' : 'amended'}`,
    );
  return list.map((value, i) => {
    const c = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    const at = `\`${key}\` item #${i + 1}`;
    if (typeof c.name !== 'string' || !c.name.trim())
      throw new Refusal(`${at} names no card: give the card's name, as nemia get cards lists it`);
    if (typeof c.resourceVersion !== 'string' || !c.resourceVersion)
      throw new Refusal(`${at}, ${c.name}: give the resourceVersion you read the card at, as nemia get cards -o json serves it`);
    if (!Array.isArray(c.labels) || c.labels.length)
      throw new Refusal(`${at}, ${c.name}: a card to ${key} carries ${LISTS[key]}: give labels as []`);
    if (!Array.isArray(c.files) || c.files.length)
      throw new Refusal(`${at}, ${c.name}: a card to ${key} carries ${LISTS[key]}: give files as []`);
    if (key === 'remove' && c.body !== null)
      throw new Refusal(`${at}, ${c.name}: a card to remove carries ${LISTS.remove}: give body as null`);
    if (key === 'amend' && (typeof c.body !== 'string' || !c.body.trim()))
      throw new Refusal(`${at}, ${c.name}: a card to amend carries ${LISTS.amend}: write the card's body with each fact applied`);
    return { name: c.name.trim(), resourceVersion: c.resourceVersion, body: c.body as string | null, labels: [], files: [] } satisfies Item;
  });
}

/** The first line at which `given` is not `wanted`, 1-based, and what each says there. */
function firstDifference(given: string, wanted: string) {
  const a = given.split('\n');
  const b = wanted.split('\n');
  const at = a.findIndex((line, i) => line !== b[i]);
  const i = at < 0 ? b.length : at;
  return `line ${i + 1}: you wrote ${JSON.stringify(a[i] ?? '(nothing)')}, and the facts applied give ${JSON.stringify(b[i] ?? '(nothing)')}`;
}

/** What each refusal of `listingOf` asks of the reviewer. */
const WHY_LISTED: Record<Exclude<ListingVerdict, 'holds'>, string> = {
  twice: 'is listed more than once: list a card once, in the one list its verdict asks',
  unasked:
    'is listed, and its verdict asks no act on it (a card is removed only when done or replaced, amended only when stale, and only while in play): take it out of the lists',
  unlisted: 'has a verdict that asks an act, and is in neither list: list a done or replaced card in `remove`, a stale one in `amend`',
  misplaced: 'is in the wrong list for its verdict: a done or replaced card goes in `remove`, a stale one in `amend`',
  moved:
    'was written since you read it, so the version you give is not the one it stands at: read it again with nemia get cards -o json, and judge it again',
  body: 'is amended with a body that is not its facts applied: write the body as it is now with each fact placed, and nothing else changed',
};

/** The facts of a stale card in play applied to its body as served: its amended body, or the refusal of the first fact it cannot place. */
function appliedFacts(name: string, verdict: Verdict | undefined, card: Served | undefined, namespace: string) {
  if (!card || card.status?.inPlay !== true || verdict?.verdict !== 'stale') return null;
  const whole = nemia(['get', `cards/${name}`, '-n', namespace, '-o', 'json']) as Served;
  const facts = amendment(whole.spec.body ?? '', verdict.facts);
  if (facts.kind === 'refused')
    throw new Refusal(`the card ${name} is stale, and its fact #${facts.fact + 1} cannot be placed: ${WHY_NOT[facts.reason]}`);
  return facts.body;
}

/**
 * Holds the lists to the verdict on one card: `listingOf`'s word, and the refusal due where it is not `holds`.
 * @param name The card's name.
 * @param verdict the reviewer's verdict on it, if any.
 * @param card The card as served in the run's factory, if it is there.
 * @param wanted The body the verdict's facts make of the card, where it is stale and in play.
 * @param items The items of both lists that name it, each with the list it is in.
 */
function checkListed(
  name: string,
  verdict: Verdict | undefined,
  card: Served | undefined,
  wanted: string | null,
  items: { remove: readonly Item[]; amend: readonly Item[] },
) {
  const { remove, amend } = items;
  const listed: Listed = remove.length + amend.length > 1 ? 'twice' : remove.length ? 'remove' : amend.length ? 'amend' : 'nowhere';
  const given = (amend[0]?.body ?? '').trimEnd();
  const listing = {
    verdict: (verdict?.verdict ?? 'none') satisfies GroomVerdict,
    inPlay: card?.status?.inPlay === true,
    listed,
    versionRead: (remove[0] ?? amend[0])?.resourceVersion ?? '',
    versionNow: card?.metadata.resourceVersion ?? '',
    bodyAsFacts: wanted !== null && listed === 'amend' && given === wanted.trimEnd(),
  } satisfies Listing;
  const result = listingOf(listing);
  if (result === 'holds') return;
  const detail = result === 'body' && wanted !== null ? ` (${firstDifference(given, wanted.trimEnd())})` : '';
  throw new Refusal(`the card ${name} ${WHY_LISTED[result]}${detail}`);
}

/**
 * Holds the lists to the verdicts, card by card, and refuses the first card they do not hold.
 * @param verdicts The closeout's verdicts.
 * @param lists the reviewer's `remove` and `amend` items.
 * @param served The factory's cards, by name.
 * @param namespace The run's factory.
 */
function checkLists(
  verdicts: readonly Verdict[],
  lists: { remove: readonly Item[]; amend: readonly Item[] },
  served: ReadonlyMap<string, Served>,
  namespace: string,
) {
  const wanted = new Map(verdicts.map((v) => [v.card, appliedFacts(v.card, v, served.get(v.card), namespace)]));
  const named = [...verdicts.map((v) => v.card), ...lists.remove.map((i) => i.name), ...lists.amend.map((i) => i.name)];
  for (const name of [...new Set(named)].sort())
    checkListed(
      name,
      verdicts.find((v) => v.card === name),
      served.get(name),
      wanted.get(name) ?? null,
      {
        remove: lists.remove.filter((i) => i.name === name),
        amend: lists.amend.filter((i) => i.name === name),
      },
    );
}

/** What approval does to a card judged `verdict`, none for a standing one. */
const DOES = { done: 'Removed once approved.', replaced: 'Removed once approved.', stale: 'Amended once approved.' } as const;

/** The report's section on `v`, with what approval does to it where it does anything. */
function section(v: Verdict, card: Served, does: string | null) {
  const lines = [`## ${v.card}: ${v.verdict}`, '', card.status?.title ?? '(no title)', '', v.why.trim()];
  if (v.verdict === 'done') lines.push('', `Merged by ${v.commit.trim()}.`);
  if (v.verdict === 'replaced') lines.push('', `Replaced by ${v.by.trim()}.`);
  for (const f of v.verdict === 'stale' ? v.facts : []) lines.push('', `- It says: ${f.was}`, `  Now: ${f.now}`, `  Why: ${f.why}`);
  if (does) lines.push('', does);
  return lines.join('\n');
}

/**
 * What the check does in a run of folders, which has no repository and no base (`WF_BASE_REF` unset): nothing is groomed, so the closeout
 * may list no card to remove or amend. Refuses one that does, saying so.
 * @param closeout The closeout, parsed.
 */
function folderRun(closeout: Record<string, unknown>) {
  const asked = (['remove', 'amend'] as const).filter((key) => Array.isArray(closeout[key]) && closeout[key].length > 0);
  if (asked.length)
    throw new Refusal(
      `a factory with no repository grooms nothing, and the closeout lists cards in ${asked.join(' and ')}: give ${asked.join(' and ')} empty, and a verdict for none`,
    );
  console.log('nemia groom: this factory has no repository, so no card is groomed');
}

/** Checks the closeout whole, then holds the lists to the verdicts and writes the report. */
function main() {
  const closeout = withLists(readCloseout(process.argv[2]), (message) => {
    throw new Refusal(message);
  });
  const base = process.env.WF_BASE_REF;
  if (!base) return folderRun(closeout);
  const to = lastDay(closeout);
  const verdicts = verdictsOf(closeout);
  const artifacts = process.env.WF_ARTIFACTS;
  if (!artifacts) throw new Refusal('WF_ARTIFACTS is not set, so there is nowhere to write the report: run this check in a run');
  checkMerged(verdicts, base);
  const namespace = factory();
  const served = cards(namespace);
  const inPlay = (name: string) => served.get(name)?.status?.inPlay === true;
  const judged = new Set(verdicts.map((v) => v.card));
  const unjudged = [...served.values()]
    .filter((c) => c.status?.inPlay === true && !judged.has(c.metadata.name) && c.metadata.creationTimestamp.slice(0, 10) < to)
    .map((c) => c.metadata.name)
    .sort();
  if (unjudged.length)
    throw new Refusal(
      `no verdict on ${unjudged.join(', ')}, in play before ${to}: give every card in play a verdict, standing where none moved`,
    );
  const lists = { remove: itemsOf(closeout, 'remove'), amend: itemsOf(closeout, 'amend') };
  checkLists(verdicts, lists, served, namespace);
  const acted = verdicts.filter((v) => inPlay(v.card));
  const sections: string[] = [];
  for (const v of acted) {
    const card = served.get(v.card) as Served;
    if (v.verdict === 'standing') {
      sections.push(section(v, card, null));
      continue;
    }
    sections.push(section(v, card, DOES[v.verdict]));
    console.log(`nemia groom: ${v.card} is ${v.verdict}: ${DOES[v.verdict].toLowerCase()}`);
  }
  for (const v of verdicts.filter((v) => !inPlay(v.card)))
    console.log(`nemia groom: ${v.card} is no longer in play, so its verdict is skipped`);
  const standing = acted.filter((v) => v.verdict === 'standing').length;
  fs.mkdirSync(artifacts, { recursive: true });
  const report = path.resolve(artifacts, 'groom.md');
  fs.writeFileSync(
    report,
    [
      `# The inbox groomed, to ${to}`,
      '',
      "Each card in play, with its verdict. Approving this report at the reviewer's gate removes the cards judged done or replaced and amends the cards judged stale, each only if it has not been written since it was read here, and files the new cards. Sending it back changes nothing.",
      '',
      ...sections.flatMap((s) => [s, '']),
    ].join('\n'),
  );
  console.log(`nemia groom: ${standing} card${standing === 1 ? '' : 's'} standing; the report is ${report}`);
}

if (import.meta.main) {
  try {
    main();
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    console.error(`nemia groom: ${err.message}`);
    process.exitCode = 1;
  }
}
