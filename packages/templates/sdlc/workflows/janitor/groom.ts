/**
 * `node groom.ts <closeout.json>` — the janitor's verdicts on the inbox's cards, checked and turned into a report a person reads at
 * Argus's gate and a plan the run acts on once they approve (`clean.ts`); it changes no card.
 *
 * Takes the path of Argus's closeout, flat (`WF_CLOSEOUT`): its `period` (`to`, the last day read) and its `verdicts`, one per card in
 * play, each a `card` by its name, a `verdict` (`done`, `replaced`, `stale` or `standing`), its `why`, the `commit` that landed a done
 * card's work, what replaced a replaced one (`by`), and a stale one's `facts`, each what the card says (`was`), what is true now (`now`)
 * and why. It grooms the cards of the run's own factory alone: the namespace `nemia get runs/<WF_RUN> -o json` serves the run in, a
 * card of another factory being neither judged nor asked for. It reads them with `nemia get cards -n <that factory> -o json`, run in
 * `WF_WORKSPACE`, each read bounded at 64 MiB of output (`OUTPUT_BYTES`), and checks the whole closeout before it writes
 * anything. Then, under `WF_ARTIFACTS`, it writes `groom/<card>.json` for each stale card, the card as `nemia get cards/<card> -o json`
 * served it with each fact's `was` replaced by its `now` in its body and its `status` dropped, `groom.md`, every verdict with what
 * approval does to it (a done or replaced card is removed, a stale one amended), and `groom/plan.json`, `{ namespace, to, actions }`:
 * for each done, replaced or stale card in play its `card`, `verdict`, the `resourceVersion` it was read at, the amended `body` (empty
 * but for a stale card) and the `file` of its amendment (null but for a stale card), so what is acted on is what the person read. It
 * prints a line per done, replaced or stale card, the count of standing ones, and the path of `groom.md`, and exits 0. A verdict on a
 * card no longer in play, or gone, is skipped with a line: a person may have removed it while Argus read. Run again on the same
 * closeout and the same inbox, it writes the same files.
 *
 * Exits 1, naming the fix on stderr and writing nothing, when no closeout reached it, it holds no `verdicts` list, a verdict's word is
 * not one of the four, a card has two verdicts, a done card's commit is not on the base (`WF_BASE_REF`, which must be set, `git
 * merge-base --is-ancestor`), a replaced card says nothing replaced it, a stale card has no facts or one `amendment` cannot place, or a
 * card of the run's factory in play filed before the period's last day has no verdict; and when `WF_ARTIFACTS` or `WF_RUN` is unset,
 * the run serves no namespace, or `nemia` fails or prints more than it reads. Whether the
 * factory lands on GitHub or in the checkout, it reads and writes the same: the base is the branch the run's work lands on.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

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
    throw new Refusal(`${on}: a done card names the commit that landed its work, by its hash, in \`commit\``);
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
        "or raise OUTPUT_BYTES in the janitor's groom.ts by a change to the template",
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
 * does not read: no other factory's cards are this janitor's to judge.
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

/** Refuses a done card whose commit is not on the base, or a base that is not named. */
function checkLanded(verdicts: readonly Verdict[]) {
  const done = verdicts.filter((v) => v.verdict === 'done');
  if (!done.length) return;
  const base = process.env.WF_BASE_REF;
  if (!base)
    throw new Refusal(
      'WF_BASE_REF is not set, so no done card can be checked as landed: run this check in a run, which sets it to the base',
    );
  for (const v of done) {
    const ran = spawnSync('git', ['merge-base', '--is-ancestor', v.commit.trim(), base], {
      cwd: workspace(),
      encoding: 'utf8',
      timeout: 60_000,
    });
    if (ran.status !== 0)
      throw new Refusal(
        `the card ${v.card} is said done by ${v.commit.trim()}, which is not on the base ${base}: name the commit on the base that landed it, or give another verdict`,
      );
  }
}

/** The stale card `v`, amended, as `nemia apply -f` reads it: refuses a fact `amendment` cannot place. */
function amended(v: Verdict, namespace: string) {
  const served = nemia(['get', `cards/${v.card}`, '-n', namespace, '-o', 'json']) as Served;
  const result = amendment(served.spec.body ?? '', v.facts);
  if (result.kind === 'refused')
    throw new Refusal(`the card ${v.card} is stale, and its fact #${result.fact + 1} cannot be placed: ${WHY_NOT[result.reason]}`);
  const { status: _status, ...object } = served;
  return { ...object, spec: { ...served.spec, body: result.body } };
}

/** What approval does to a card judged `verdict`, none for a standing one. */
const DOES = { done: 'Removed once approved.', replaced: 'Removed once approved.', stale: 'Amended once approved.' } as const;

/** The report's section on `v`, with what approval does to it where it does anything. */
function section(v: Verdict, card: Served, does: string | null) {
  const lines = [`## ${v.card}: ${v.verdict}`, '', card.status?.title ?? '(no title)', '', v.why.trim()];
  if (v.verdict === 'done') lines.push('', `Landed by ${v.commit.trim()}.`);
  if (v.verdict === 'replaced') lines.push('', `Replaced by ${v.by.trim()}.`);
  for (const f of v.verdict === 'stale' ? v.facts : []) lines.push('', `- It says: ${f.was}`, `  Now: ${f.now}`, `  Why: ${f.why}`);
  if (does) lines.push('', does);
  return lines.join('\n');
}

/** Checks the closeout whole, then writes the amended cards and the report, and prints what to type. */
function main() {
  const closeout = readCloseout(process.argv[2]);
  const to = lastDay(closeout);
  const verdicts = verdictsOf(closeout);
  const artifacts = process.env.WF_ARTIFACTS;
  if (!artifacts) throw new Refusal('WF_ARTIFACTS is not set, so there is nowhere to write the report: run this check in a run');
  checkLanded(verdicts);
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
  const acted = verdicts.filter((v) => inPlay(v.card));
  const dir = path.resolve(artifacts, 'groom');
  const amendments = new Map(acted.filter((v) => v.verdict === 'stale').map((v) => [v.card, amended(v, namespace)]));

  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const sections: string[] = [];
  const actions: { card: string; verdict: string; resourceVersion: string; body: string; file: string | null }[] = [];
  for (const v of acted) {
    if (v.verdict === 'standing') {
      sections.push(section(v, served.get(v.card) as Served, null));
      continue;
    }
    const card = served.get(v.card) as Served;
    const amendment = amendments.get(v.card);
    const file = amendment ? `${v.card}.json` : null;
    if (amendment && file) fs.writeFileSync(path.join(dir, file), `${JSON.stringify(amendment, null, 2)}\n`);
    actions.push({
      card: v.card,
      verdict: v.verdict,
      resourceVersion: card.metadata.resourceVersion ?? '',
      body: amendment?.spec.body ?? '',
      file,
    });
    sections.push(section(v, card, DOES[v.verdict]));
    console.log(`nemia groom: ${v.card} is ${v.verdict}: ${DOES[v.verdict].toLowerCase()}`);
  }
  fs.writeFileSync(path.join(dir, 'plan.json'), `${JSON.stringify({ namespace, to, actions }, null, 2)}\n`);
  for (const v of verdicts.filter((v) => !inPlay(v.card)))
    console.log(`nemia groom: ${v.card} is no longer in play, so its verdict is skipped`);
  const standing = acted.filter((v) => v.verdict === 'standing').length;
  const report = path.resolve(artifacts, 'groom.md');
  fs.writeFileSync(
    report,
    [
      `# The inbox groomed, to ${to}`,
      '',
      "Each card in play, with its verdict. Approving this report at Argus's gate removes the cards judged done or replaced and amends the cards judged stale, each only if it has not been written since it was read here. Sending it back changes nothing.",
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
