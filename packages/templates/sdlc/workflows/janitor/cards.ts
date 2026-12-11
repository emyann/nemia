/**
 * `node cards.ts check <closeout.json> --labels "<rules>" --sign-runs <n> --skill-window-days <n> --kept "<names>"` — Argus's check
 * on the cards he proposes, before his gate: it holds what sdlc judges of them and writes nothing. The cards are filed after the gate by
 * the run's `file-cards` card node (`card: create`, over his `cards`); this check sends Argus back where a card it would file is not fit.
 *
 * Takes the path of Argus's closeout, flat (`WF_CLOSEOUT`): its `period` and `against`, each a `from` and a `to` day, its `skillWindow`,
 * its `cards` (each a card node's item: a `name`, a `body` whose first line is its title, its `labels`, each `<key>=<value>`) and
 * its `corrections`, one for each of those cards by its `name`: its `kind` and, for a skill card, its `skill`. And the factory's label
 * rules, `--labels`, which its pull request is labelled by: apart by spaces, each `<key>=<value>:<label>`, empty where it names none.
 *
 * It holds each card to a body whose first line, its title, is one line, not empty, not another card's, and not the title of a card
 * the run's factory's inbox already holds (read with `nemia get cards -n <that factory> -o json`, compared without case or spacing, the
 * run's factory being the namespace `nemia get runs/<WF_RUN> -o json` serves the run in); to labels each spelled `<key>=<value>`, no key
 * twice, and, where there are rules, at least one rule reading them, so the run it starts can open its pull request.
 *
 * A correction of the kind `new-skill` or `retire-skill` carries a `skill` (what it names, where it goes, when to load it, what it
 * covers, the steps, the skill it retires and the signs it cites), and the closeout a `skillWindow`, a `from` and a `to` of
 * `--skill-window-days` days ending on the period's last. Where there is such a card, the check reads `nemia stats --json --factory
 * <the run's factory> --from --to --tally <key>` over the window, once for each tally key a sign is counted by, each answered
 * whole, and holds each to `skillCardVerdict` (`skill-cards.ts`): a skill retired only where a step was offered it and none loaded it
 * in the window, never one of `--kept`; a new skill only on a sign `--sign-runs` runs or more came back in.
 *
 * Prints a line, and exits 0. Exits 1, naming the fix on stderr, when no closeout reached it, the first word is not `check`,
 * `--labels` is not given or holds a rule that is not `<key>=<value>:<label>`, `cards` or `corrections` is not a list of what it
 * should be, a card has no correction or a correction no card, a card's name is not a short lowercase word or is given twice, a title is
 * empty, two cards share a title or one is in the inbox already, a label is not spelled `<key>=<value>`, a key twice, or,
 * where there are rules, labels no rule reads, the run's factory is not known, or `against` is not as long as `period` or does not end
 * the day before it starts, the `skillWindow` is not as long as asked or does not end on the period's last day, or a skill card breaks the
 * verdict.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { SIGN_TALLY_KEYS, skillCardFacts, skillCardVerdict, type SkillOfCard, type SkillStats } from './skill-cards.ts';

/** One card Argus proposes, as a card node's item: its name, its whole body, whose first line is its title, and its labels. */
type Card = { name: string; body: string; labels: string[] };

/** The correction a card is: its kind and, for a skill card, its skill, which the check judges. */
type Correction = { card: string; kind: string; skill: SkillOfCard | null };

/** A label rule of the factory's: a run whose label `key` is `value` gives its pull request the label `label`. */
export type LabelRule = { key: string; value: string; label: string };

/** The factory's rules, read, or the first that is not `<key>=<value>:<label>`. */
export type Rules = { kind: 'rules'; rules: LabelRule[] } | { kind: 'refused'; rule: string };

/**
 * Why `labelsChecked` will not file a card's labels: one not spelled `<key>=<value>`, a key given twice, or labels no rule reads.
 */
export type LabelRefusal = 'form' | 'twice' | 'unmatched';

/** A card's labels by key, or why not, with the label refused by its index (-1 where it is the labels together). */
export type Labelled = { kind: 'labelled'; labels: Record<string, string> } | { kind: 'refused'; reason: LabelRefusal; label: number };

/** A rule as written: a key with no `=`, a value with no `:`, and the label, each non-empty and with no whitespace. */
const RULE = /^([^=\s]+)=([^:\s]+):(\S+)$/;

/** A key or a value of a label, as the store holds one: a name segment of 63 characters at most, alphanumeric at each end. */
const SEGMENT = /^[A-Za-z0-9](?:[-A-Za-z0-9_.]{0,61}[A-Za-z0-9])?$/;

/**
 * The factory's label rules, read from `given` as the pull request's script reads them; none where it is empty.
 *
 * @param given The rules as the check line hands them, apart by whitespace, each `<key>=<value>:<label>`.
 */
export function labelRules(given: string) {
  const rules: LabelRule[] = [];
  for (const rule of given.split(/\s+/).filter(Boolean)) {
    const named = RULE.exec(rule);
    if (!named) return { kind: 'refused', rule } satisfies Rules;
    rules.push({ key: named[1], value: named[2], label: named[3] });
  }
  return { kind: 'rules', rules } satisfies Rules;
}

/**
 * A card's labels checked against the factory's rules: each spelled `<key>=<value>`, no key twice, and, where there are rules, at least
 * one rule reading them, as the pull request's script asks of the run the card starts.
 *
 * @param labels The card's labels, each `<key>=<value>`.
 * @param rules The factory's label rules; none asks no match.
 */
export function labelsChecked(labels: readonly string[], rules: readonly LabelRule[]) {
  const byKey: Record<string, string> = {};
  for (const [i, label] of labels.entries()) {
    const at = label.indexOf('=');
    const key = label.slice(0, at);
    const value = label.slice(at + 1);
    if (at < 0 || !SEGMENT.test(key) || !SEGMENT.test(value)) return { kind: 'refused', reason: 'form', label: i } satisfies Labelled;
    if (Object.hasOwn(byKey, key)) return { kind: 'refused', reason: 'twice', label: i } satisfies Labelled;
    byKey[key] = value;
  }
  if (rules.length && !rules.some((r) => byKey[r.key] === r.value))
    return { kind: 'refused', reason: 'unmatched', label: -1 } satisfies Labelled;
  return { kind: 'labelled', labels: byKey } satisfies Labelled;
}

/** Two days, the first and the last, `YYYY-MM-DD` in UTC. */
type Period = { from: string; to: string };

/** A reason the closeout is refused: said on stderr, exit 1. */
class Refusal extends Error {}

const KINDS = ['fence', 'body', 'skill', 'on-purpose', 'new-skill', 'retire-skill'];

/** The kinds of card that suggest a skill, held to the stats. */
const SKILL_KINDS = ['new-skill', 'retire-skill'] as const;

/** Why a skill card is not filed, and the fix: what `skillCardVerdict` refuses. */
const SKILL_WHY = {
  kept: 'a person chose to keep this skill (the factory parameter keptSkills): suggest nothing for it',
  unoffered: 'no step of the skill window was offered it: there is nothing to take off offer',
  loaded: 'a step loaded it in the skill window: a skill in use is not retired',
  exists: 'a step it names is offered a skill of that name already: name a skill that is not offered',
  unseen: 'a sign it cites is none the stats hold: cite the key exactly as `nemia stats` names it, on the step it was seen in',
  thin: 'no sign it cites came back in enough runs: wait for one that did, or cite it',
  'retires-unoffered': 'the skill it pairs with retiring is not offered on a step it names: name one the step is offered',
  full: "a step it names would list its skills past its harness's budget: name a skill of that step to retire with it",
} as const;

const WHY_NOT: Record<LabelRefusal, string> = {
  form: 'it is not <key>=<value>, each a name of letters, digits, -, _ and . up to 63 characters: spell it so',
  twice: 'its key is given twice: give each key one value',
  unmatched: 'no rule of the factory reads them: give the labels at least one rule reads',
};

const DAY_MS = 86_400_000;

/**
 * What the check hands cards.ts past the closeout: the factory's label rules, the runs a sign must come back in, the skill
 * window's days, and the kept skills.
 */
type Options = { rules: LabelRule[]; signRuns: number; windowDays: number; kept: string[] };

/** A title as two cards are compared on: no heading mark, no case, its spacing one space. */
const normal = (title: string) =>
  title
    .replace(/^#+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** The closeout at `file`, parsed; refuses a missing argument, a file that does not read, or one that is not a JSON object. */
function readCloseout(file: string | undefined) {
  if (!file) throw new Refusal('no closeout reached the check: WF_CLOSEOUT is empty, so there are no cards to file');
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

/** The day `day` names, as milliseconds since the epoch; refuses one that is not a `YYYY-MM-DD` day. */
function dayOf(day: unknown, what: string) {
  const ms = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
  if (Number.isNaN(ms)) throw new Refusal(`${what} is ${JSON.stringify(day)}, not a day: say it YYYY-MM-DD, in UTC`);
  return ms;
}

/** The closeout's `key`, checked as a period whose last day is not before its first: its days, in milliseconds. */
function periodOf(closeout: Record<string, unknown>, key: string) {
  const p = (closeout[key] ?? {}) as Period;
  const start = dayOf(p.from, `${key}.from`);
  const end = dayOf(p.to, `${key}.to`);
  if (end < start) throw new Refusal(`the ${key} ends before it starts: ${p.to} is before ${p.from}`);
  return { from: p.from, to: p.to, start, end, days: (end - start) / DAY_MS + 1 };
}

/** Refuses an `against` that is not as long as `period`, or does not end the day before it starts. */
function checkPeriods(closeout: Record<string, unknown>) {
  const period = periodOf(closeout, 'period');
  const against = periodOf(closeout, 'against');
  if (against.days !== period.days)
    throw new Refusal(
      `against, ${against.from} to ${against.to}, is ${against.days} days, and the period ${period.days}: compare as many days as are read`,
    );
  const before = new Date(period.start - DAY_MS).toISOString().slice(0, 10);
  if (against.end !== period.start - DAY_MS)
    throw new Refusal(`against ends ${against.to}, not ${before}, the day before the period starts: compare the days just before it`);
  return { period, against };
}

/** Refuses a `skillWindow` that is not `days` days long or does not end on the period's last day. */
function checkWindow(closeout: Record<string, unknown>, days: number, periodTo: string) {
  const window = periodOf(closeout, 'skillWindow');
  if (window.days !== days)
    throw new Refusal(
      `skillWindow, ${window.from} to ${window.to}, is ${window.days} days, and the skill window is ${days}: read ${days} days`,
    );
  if (window.to !== periodTo) throw new Refusal(`skillWindow ends ${window.to}, not ${periodTo}, the period's last day: end it there`);
  return window;
}

/** What a skill card's `skill` must hold of a sign: its kind, the step it was seen in and its key. */
const signRefusal = (sign: Record<string, unknown>) =>
  !['refused', 'finding', 'worked-out'].includes(String(sign.kind)) ||
  typeof sign.step !== 'string' ||
  typeof sign.key !== 'string' ||
  !sign.key.trim();

/** A list of text at `key` of `skill`, or null where it is none. */
const textsOf = (skill: Record<string, unknown>, key: string) => {
  const list = skill[key];
  return Array.isArray(list) && list.every((x) => typeof x === 'string') ? list : null;
};

/** A skill card's `skill`, checked field by field: its name and, for a new skill, where it goes, when to load it and what it covers. */
function skillOf(value: unknown, i: number, kind: string) {
  const s = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const text = (k: string) => (typeof s[k] === 'string' ? s[k].trim() : '');
  const at = `card #${i + 1}, a ${kind} card`;
  const covers = textsOf(s, 'covers');
  const steps = textsOf(s, 'steps');
  const signs = Array.isArray(s.signs) ? (s.signs as Array<Record<string, unknown>>) : null;
  if (!text('name') || !covers || !steps || !signs || typeof s.retires !== 'string')
    throw new Refusal(
      `${at}: its skill needs a name, its covers and steps as lists, its signs as a list and the skill it retires as text (empty for none)`,
    );
  if (kind === 'new-skill') {
    const missing = !['home', 'repository'].includes(text('where')) || !text('load') || !covers.length || !steps.length || !signs.length;
    if (missing)
      throw new Refusal(
        `${at}: name where the skill goes (home or repository), when to load it, what it covers, the steps it is for and the signs it stands on`,
      );
    if (signs.some(signRefusal))
      throw new Refusal(`${at}: each sign is a kind (refused, finding or worked-out), the step it was seen in and its key`);
  } else if (!['ours', 'vendored'].includes(text('written')))
    throw new Refusal(`${at}: say whether the factory wrote the skill (ours) or took it as it was (vendored)`);
  return {
    name: text('name'),
    where: text('where'),
    load: text('load'),
    covers,
    steps,
    retires: text('retires'),
    written: text('written'),
    signs,
  } as SkillOfCard;
}

/**
 * The longest a card's name may be. The card is filed as `<run>-file-cards-<name>`, a file of the inbox under the file system's 255-byte
 * limit (`inboxNameRefusal` sets none): a run's id is about 33 characters, so 33 + 12 + 40 + `.md` is under 90, and fits a far longer id.
 */
const NAME_LENGTH = 40;

/** A card's name: a lowercase word of letters, digits and dashes, as the card node files one. */
const NAME = /^[a-z0-9][a-z0-9-]*$/;

/** The first line of a card's body, past its frontmatter: what `nemia get cards` lists as its title. */
function firstLine(text: string) {
  const body = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/^---\n[\s\S]*?\n---(\n|$)/, '');
  return body.split('\n').find((line) => line.trim()) ?? '';
}

/** Item `i` of `cards`, checked field by field; refuses a field that is not text, or a name that is not a short lowercase word. */
function cardOf(value: unknown, i: number) {
  const c = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const at = `card #${i + 1}`;
  if (typeof c.name !== 'string' || typeof c.body !== 'string' || !Array.isArray(c.labels) || c.labels.some((l) => typeof l !== 'string'))
    throw new Refusal(`${at}: its name and body must be text, and its labels a list of text`);
  if (!NAME.test(c.name) || c.name.length > NAME_LENGTH)
    throw new Refusal(
      `${at}: its name ${JSON.stringify(c.name)} is not a lowercase word of ${NAME_LENGTH} characters or fewer (letters, digits, dashes): name it so`,
    );
  if (!firstLine(c.body).trim())
    throw new Refusal(`${at}, ${c.name}: its body is empty: write its title on the first line, then the correction and the evidence`);
  return { name: c.name, body: c.body, labels: c.labels as string[] } satisfies Card;
}

/** Correction `i` of `corrections`, checked field by field: a card by its name, a kind known, and a skill where the kind asks one. */
function correctionOf(value: unknown, i: number) {
  const c = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const at = `correction #${i + 1}`;
  if (typeof c.card !== 'string' || typeof c.kind !== 'string') throw new Refusal(`${at}: its card and kind must be text`);
  if (!KINDS.includes(c.kind))
    throw new Refusal(`${at}, on ${c.card}: its kind is ${JSON.stringify(c.kind)}, not one of ${KINDS.join(', ')}`);
  const skill = SKILL_KINDS.some((k) => k === c.kind) ? skillOf(c.skill, i, c.kind) : null;
  return { card: c.card, kind: c.kind, skill } satisfies Correction;
}

/** The title a card is filed under: the first line of its body, without a heading mark. */
const titleOf = (card: Card) =>
  firstLine(card.body)
    .replace(/^#+\s*/, '')
    .trim();

/**
 * The closeout's cards and corrections, checked whole; refuses a closeout with no lists, a name twice, a card with no correction
 * or a correction with no card, and two cards with the same title.
 */
function cardsOf(closeout: Record<string, unknown>) {
  if (!Array.isArray(closeout.cards) || !Array.isArray(closeout.corrections))
    throw new Refusal('the closeout names no `cards` and `corrections` lists: sign off with both, empty when nothing is to correct');
  const cards = closeout.cards.map(cardOf);
  const corrections = closeout.corrections.map(correctionOf);
  const names = new Set<string>();
  const titles = new Set<string>();
  for (const card of cards) {
    if (names.has(card.name)) throw new Refusal(`two cards are named ${card.name}: give each card a name of its own`);
    names.add(card.name);
    const title = normal(titleOf(card));
    if (titles.has(title)) throw new Refusal(`two cards are titled "${title}": file one card per correction`);
    titles.add(title);
    if (!corrections.some((c) => c.card === card.name))
      throw new Refusal(`the card ${card.name} has no entry in \`corrections\`: add one, its card the card's name, with its kind`);
  }
  const seen = new Set<string>();
  for (const c of corrections) {
    if (!names.has(c.card))
      throw new Refusal(`a correction names the card ${JSON.stringify(c.card)}, which \`cards\` does not hold: name a card of the list`);
    if (seen.has(c.card)) throw new Refusal(`two corrections name the card ${c.card}: give each card one`);
    seen.add(c.card);
  }
  return { cards, corrections };
}

/**
 * The titles of the cards in the run's factory's inbox, as `nemia get cards -n <factory>` serves them, compared as `normal` makes them.
 * @param factory The run's factory, whose inbox a card is filed in.
 */
function inboxTitles(factory: string) {
  const ran = spawnSync('nemia', ['get', 'cards', '-n', factory, '-o', 'json'], {
    cwd: process.env.WF_WORKSPACE || process.cwd(),
    encoding: 'utf8',
    timeout: 60_000,
    maxBuffer: 64 << 20,
  });
  if (ran.status !== 0)
    throw new Refusal(
      `nemia get cards -n ${factory} failed (${ran.error?.message ?? `exit ${ran.status}`}): ${(ran.stderr ?? '').trim()}; ` +
        'the titles already filed are not known, so run the check again once it answers',
    );
  const served = JSON.parse(ran.stdout || '{}') as { items?: { spec?: { body?: string }; status?: { title?: string } }[] };
  return new Set((served.items ?? []).map((card) => normal(card.status?.title ?? firstLine(card.spec?.body ?? '')))) satisfies Set<string>;
}

/**
 * The options the check line hands the script after the closeout, read: `--labels "<rules>"`, `--sign-runs <n>`, `--skill-
 * window-days <n>` and `--kept "<names>"`.
 */
function optionsOf(args: readonly string[]) {
  const given = new Map<string, string>();
  for (let i = 0; i < args.length; i += 2) given.set(args[i], args[i + 1] ?? '');
  const names = ['--labels', '--sign-runs', '--skill-window-days', '--kept'];
  if (args.length !== names.length * 2 || names.some((n) => !given.has(n)))
    throw new Refusal(
      'the check gives cards.ts, after the closeout, `--labels "<rules>" --sign-runs <n> --skill-window-days <n> --kept "<names>"` and nothing else: ' +
        "give them as the janitor's check line does, empty where the factory names none",
    );
  const whole = (flag: string) => {
    const n = Number(given.get(flag));
    if (!Number.isInteger(n) || n < 1)
      throw new Refusal(
        `${flag} takes a whole number of at least 1, not ${JSON.stringify(given.get(flag))}: correct the factory's parameter`,
      );
    return n;
  };
  const read = labelRules(given.get('--labels') ?? '');
  if (read.kind === 'refused')
    throw new Refusal(
      `\`${read.rule}\` is no label rule, which is each \`<key>=<value>:<label>\`, the rules apart by spaces: ` +
        "correct the factory's pullRequestLabels parameter",
    );
  return {
    rules: read.rules,
    signRuns: whole('--sign-runs'),
    windowDays: whole('--skill-window-days'),
    kept: (given.get('--kept') ?? '').split(/[\s,]+/).filter(Boolean),
  } satisfies Options;
}

/**
 * The factory this run is in: its namespace, as `nemia get runs/<WF_RUN>` serves the run. Refuses where `WF_RUN` is unset or the run
 * does not read: the rules are this factory's, so a card is held to them only where it is filed for it.
 */
function runFactory() {
  const run = process.env.WF_RUN;
  if (!run) throw new Refusal('WF_RUN is not set, so the factory whose label rules these are is not known: run this check in a run');
  const ran = spawnSync('nemia', ['get', `runs/${run}`, '-o', 'json'], {
    cwd: process.env.WF_WORKSPACE || process.cwd(),
    encoding: 'utf8',
    timeout: 60_000,
  });
  let namespace: unknown;
  try {
    namespace = (JSON.parse(ran.stdout) as { metadata?: { namespace?: unknown } }).metadata?.namespace;
  } catch {
    namespace = undefined;
  }
  if (ran.status !== 0 || typeof namespace !== 'string' || !namespace)
    throw new Refusal(
      `nemia get runs/${run} -o json served no namespace (${ran.error?.message ?? `exit ${ran.status}`}: ${(ran.stderr ?? '').trim()}), ` +
        `so the factory whose label rules these are is not known: check nemia get runs/${run} -o yaml`,
    );
  return namespace;
}

/** `nemia stats --json` of `factory` over the skill window with the tally key `key` answered whole; refuses where the read fails. */
function statsOfKey(factory: string, window: Period, key: string) {
  const ran = spawnSync('nemia', ['stats', '--json', '--factory', factory, '--from', window.from, '--to', window.to, '--tally', key], {
    cwd: process.env.WF_WORKSPACE || process.cwd(),
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 256 << 20,
  });
  if (ran.status !== 0)
    throw new Refusal(
      `nemia stats --factory ${factory} --tally ${key} failed (${ran.error?.message ?? `exit ${ran.status}`}): ${(ran.stderr ?? '').trim()}; the skill cards are held to it, so the check run again answers once it does`,
    );
  return JSON.parse(ran.stdout || '{}') as SkillStats;
}

/**
 * The stats of `factory` over the skill window as `skill-cards.ts` reads them: the step rows of the first read, and each sign's tally
 * rows from the read that asked its key whole (`SIGN_TALLY_KEYS`), since the stats answer one key whole at a time.
 */
function statsOf(factory: string, window: Period) {
  const reads = SIGN_TALLY_KEYS.map((key) => ({ key, stats: statsOfKey(factory, window, key) }));
  const tallies = reads.flatMap(({ key, stats }) => (stats.all?.tallies ?? []).filter((t) => t.tally.startsWith(`${key}=`)));
  return { all: { steps: reads[0]?.stats.all?.steps ?? [], tallies } } satisfies SkillStats;
}

/** Refuses the first card whose labels break the rules, or whose title the factory's inbox already holds. */
function checkCards(cards: readonly Card[], rules: readonly LabelRule[], factory: string) {
  const there = inboxTitles(factory);
  for (const [i, card] of cards.entries()) {
    const title = titleOf(card);
    if (there.has(normal(title)))
      throw new Refusal(`card #${i + 1}, "${title}": the inbox already holds a card of that title: drop it, or title it as what it adds`);
    const checked = labelsChecked(card.labels, rules);
    if (checked.kind === 'refused')
      throw new Refusal(
        `card #${i + 1}, "${title}": ${checked.label < 0 ? 'its labels' : `its label ${JSON.stringify(card.labels[checked.label])}`}: ${WHY_NOT[checked.reason]} ` +
          `(the rules: ${rules.map((r) => `${r.key}=${r.value}:${r.label}`).join(' ') || 'none'})`,
      );
  }
}

/**
 * Holds each skill correction to the stats of the factory over the window (`skillCardVerdict`); refuses the first that breaks it.
 * @param corrections The closeout's corrections.
 * @param cards The closeout's cards, which name each correction's title.
 * @param factory The run's factory, whose stats are read once.
 * @param window The skill window.
 * @param options What the check line handed.
 */
function checkSkillCards(corrections: readonly Correction[], cards: readonly Card[], factory: string, window: Period, options: Options) {
  let stats: SkillStats | null = null;
  for (const c of corrections) {
    if (!c.skill) continue;
    stats ??= statsOf(factory, window);
    const facts = skillCardFacts(c.kind as 'new-skill' | 'retire-skill', c.skill, stats, options.kept);
    const verdict = skillCardVerdict(facts, options.signRuns);
    if (verdict.kind === 'refused') {
      const card = cards.find((x) => x.name === c.card);
      throw new Refusal(
        `card ${c.card}, "${card ? titleOf(card) : ''}": ${SKILL_WHY[verdict.reason]} (${options.signRuns} runs, ${options.windowDays} days)`,
      );
    }
  }
}

/** Checks the closeout whole, and writes nothing. */
function main() {
  if (process.argv[2] !== 'check')
    throw new Refusal(
      'the first word is check: type `node cards.ts check <closeout> --labels "<rules>" --sign-runs <n> --skill-window-days <n> --kept "<names>"`',
    );
  const closeout = readCloseout(process.argv[3]);
  const options = optionsOf(process.argv.slice(4));
  const periods = checkPeriods(closeout);
  const window = checkWindow(closeout, options.windowDays, periods.period.to);
  const { cards, corrections } = cardsOf(closeout);
  if (!cards.length) return console.log('nemia janitor: Argus proposed no correction, so no card is to be filed');
  const factory = runFactory();
  checkCards(cards, options.rules, factory);
  checkSkillCards(corrections, cards, factory, window, options);
  console.log(`nemia janitor: ${cards.length} card(s) checked, each fit to file`);
}

if (import.meta.main) {
  try {
    main();
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    console.error(`nemia janitor: ${err.message}`);
    process.exitCode = 1;
  }
}
