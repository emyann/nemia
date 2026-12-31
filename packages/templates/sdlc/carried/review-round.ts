/**
 * `node review-round.ts` — whether what a review signed off with holds together: the check of the review step of build and of quick on
 * its own closeout. A review sends the work back exactly when one of its findings is serious, and one that lets the work go on with a
 * minor finding files one follow-up card that holds every finding.
 *
 * Reads the closeout at `WF_CLOSEOUT`, flat: its `again`, its `findings`, each with its `file`, `line` and `severity`, and its
 * `followUp`, a list of changes to cards; and the run's name in `WF_RUN`. `reviewRound` decides; this file narrows the closeout to the
 * facts it takes and words each refusal. A closeout whose `outcome` is not `done` passes unread: a person settles it.
 *
 * Prints a line and exits 0. Exits 1 with the fix on stderr where the closeout does not hold together, which its reviewer mends in the
 * same session. Exits 78 (`PERSONS_EXIT`) where a variable is not set, or the closeout does not read or lacks one of those fields: the
 * environment's or the factory's to mend, never the reviewer's.
 */
import fs from 'node:fs';
import type { FollowUp, ReviewRound, RoundRefusal, Severity } from '../../contracts/review-round.contract.ts';

/** What a refusal only a person can answer exits with, the code the review steps name in their `checkFailurePolicy:`. */
const PERSONS_EXIT = 78;

/** The labels that, held together, start a card on their own: the selector of the front door's trigger. */
const STARTS = ['sdlc/stage=sprint', 'sdlc/state=ready-to-work'];

/** The severities a finding may have. */
const SEVERITIES: readonly Severity[] = ['serious', 'minor', 'nit'];

/** A reason the closeout cannot be judged: said on stderr, exit 78. */
class Unread extends Error {}

/** One finding as this check reads it. */
type Finding = { file: string; line: number | null; severity: Severity };

/** What to change in the closeout, by why it is refused. */
const FIX: Record<RoundRefusal, string> = {
  'passes-serious': 'a finding is serious and `again` is false: set `again` true, or lower the severity where nothing serious is wrong',
  'sends-back-for-less':
    'no finding is serious and `again` is true: set `again` false, since the work goes on with its minor findings and nits',
  undue: '`followUp` holds a card and none is due: empty it, since a card is filed only where the work goes on with a minor finding',
  missing: 'a finding is minor, the work goes on, and `followUp` is empty: write one card there that holds every finding',
  several: '`followUp` holds more than one change: write one card that holds every finding',
  'not-a-new-card': '`followUp` does not file a new card: give it `kind` Card and `action` create',
  starts: `the follow-up card would start on its own: leave out the labels ${STARTS.join(' and ')}, so it waits for a person`,
  partial: 'the follow-up card leaves something out: add to its `body`, each as it is written here,',
};

/**
 * Whether what a review signed off with holds together, or why not.
 * @param said Whether it asks for another round, how serious each finding is, and its follow-ups.
 */
export const reviewRound: ReviewRound = (said) => {
  const serious = said.severities.some((s) => s === 'serious');
  if (serious && !said.again) return { kind: 'refused', reason: 'passes-serious' };
  if (!serious && said.again) return { kind: 'refused', reason: 'sends-back-for-less' };
  const [due, count] = [!serious && said.severities.some((s) => s === 'minor'), said.followUps.length];
  if (!due) return count > 0 ? { kind: 'refused', reason: 'undue' } : { kind: 'fit' };
  const card = said.followUps.at(0);
  if (card === undefined) return { kind: 'refused', reason: 'missing' };
  if (count > 1) return { kind: 'refused', reason: 'several' };
  if (!card.files) return { kind: 'refused', reason: 'not-a-new-card' };
  if (card.starts) return { kind: 'refused', reason: 'starts' };
  return card.whole ? { kind: 'fit' } : { kind: 'refused', reason: 'partial' };
};

/** The object `value` is, or none. */
const objectOf = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

/** The value of the variable `name`; refuses where it is not set. */
function given(name: string) {
  const value = process.env[name];
  if (!value) throw new Unread(`${name} is not set: this check reads it in a run, which sets it`);
  return value;
}

/** The closeout at `file`, an object; refuses where it does not read as one. */
function closeoutAt(file: string) {
  let read: unknown;
  try {
    read = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Unread(`the closeout at ${file} does not read: ${(err as Error).message}`);
  }
  const closeout = objectOf(read);
  if (!closeout) throw new Unread(`the closeout at ${file} is not a JSON object`);
  return closeout;
}

/** The list the closeout holds as `field`; refuses where it holds none. */
function listOf(closeout: Record<string, unknown>, field: string) {
  const value = closeout[field];
  if (!Array.isArray(value)) throw new Unread(`the closeout has no list \`${field}\`: declare it in the reviewer's output`);
  return value as unknown[];
}

/** The finding `value` is; refuses one with no file, line or severity. */
function findingOf(value: unknown) {
  const { file, line, severity } = objectOf(value) ?? {};
  const known = SEVERITIES.find((one) => one === severity);
  if (typeof file !== 'string' || (line !== null && typeof line !== 'number') || known === undefined)
    throw new Unread(
      `a finding has no \`file\`, \`line\` or \`severity\` (${SEVERITIES.join(', ')}): declare them in the reviewer's output`,
    );
  return { file, line, severity: known } satisfies Finding;
}

/** The place of a finding, as a card's text names it: its file, and its line where it has one. */
const placeOf = ({ file, line }: Finding) => (line === null ? file : `${file}:${line}`);

/** What may not stand before and after a run's name, which is then part of a longer name. */
const NAME_EDGES = ['(?<![\\w-])', '(?![\\w-])'] as const;

/** What may not stand before and after a finding's place, which is then part of a longer path, name or number. */
const PLACE_EDGES = ['(?<![\\w-]|[\\w-][./])', '(?![\\w-]|[./][\\w-])'] as const;

/** Whether `text` names `word` whole, between `edges`. */
const names = (text: string, word: string, [before, after]: readonly [string, string]) =>
  new RegExp(`${before}${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${after}`).test(text);

/** What the text `body` leaves out of what a follow-up card holds: the run, and the place of each finding. */
const leftOut = (body: string, run: string, findings: readonly Finding[]) => [
  ...(names(body, run, NAME_EDGES) ? [] : [run]),
  ...new Set(findings.map(placeOf).filter((place) => !names(body, place, PLACE_EDGES))),
];

/** The text of a follow-up, empty where it has none. */
const bodyOf = (item: unknown) => {
  const body = objectOf(item)?.body;
  return typeof body === 'string' ? body : '';
};

/** One item of `followUp` as the facts `reviewRound` takes. */
function followUpOf(item: unknown, run: string, findings: readonly Finding[]) {
  const { kind, action, labels } = objectOf(item) ?? {};
  const held = Array.isArray(labels) ? labels.map((label) => String(label).trim()) : [];
  return {
    files: kind === 'Card' && action === 'create',
    starts: STARTS.every((label) => held.includes(label)),
    whole: leftOut(bodyOf(item), run, findings).length === 0,
  } satisfies FollowUp;
}

/** Judges the closeout: the line to print where it holds together, or the fix where it does not. */
function judged() {
  const closeout = closeoutAt(given('WF_CLOSEOUT'));
  if (closeout.outcome !== 'done') return { fit: true, line: 'the review is blocked, and a person settles it' };
  const run = given('WF_RUN');
  const { again } = closeout;
  if (typeof again !== 'boolean') throw new Unread("the closeout has no `again`, true or false: declare it in the reviewer's output");
  const findings = listOf(closeout, 'findings').map(findingOf);
  const items = listOf(closeout, 'followUp');
  const verdict = reviewRound({
    again,
    severities: findings.map((finding) => finding.severity),
    followUps: items.map((item) => followUpOf(item, run, findings)),
  });
  if (verdict.kind === 'fit') return { fit: true, line: again ? 'a serious finding sends the work back' : 'the work goes on' };
  const places = verdict.reason === 'partial' ? ` ${leftOut(bodyOf(items[0]), run, findings).join(', ')}` : '';
  return { fit: false, line: `${FIX[verdict.reason]}${places}. Mend the closeout and sign off again` };
}

/** The whole run: exit 0 with a line on stdout, or the refusal on stderr with 1, or 78 where a person mends it. */
function main() {
  try {
    const { fit, line } = judged();
    (fit ? process.stdout : process.stderr).write(`nemia review: ${line}\n`);
    return fit ? 0 : 1;
  } catch (err) {
    if (!(err instanceof Unread)) throw err;
    process.stderr.write(`nemia review: ${err.message}\n`);
    return PERSONS_EXIT;
  }
}

if (import.meta.main) process.exitCode = main();
