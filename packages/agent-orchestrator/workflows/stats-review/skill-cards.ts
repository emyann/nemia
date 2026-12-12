/**
 * Whether one of the stats review's skill cards may be filed (`skillCardVerdict`, proved by `contracts/skill-cards.contract.ts`), and the
 * facts of one card read off `nemia stats --json` (`skillCardFacts`): `cards.ts check` narrows the stats of the run's factory, over the
 * the stats review's skill window, to what one card needs, and hands them here. Pure and never run alone (`node skill-cards.ts` does
 * nothing):
 * `node cards.ts` imports it. The words of a refusal are `cards.ts`'s; this decides which.
 */
import type { Retires, SignFound, SkillCardFacts, SkillCardKind, SkillCardVerdictOf } from '../../contracts/skill-cards.contract.ts';

/**
 * One sign a new-skill card cites: a refused call, a review finding's rule, or a topic a session worked out, in the step it was
 * seen in.
 */
export type Sign = { kind: 'refused' | 'finding' | 'worked-out'; step: string; key: string };

/** The skill a card is about, as the closeout declares it; every field is empty for what the card's kind does not use. */
export type SkillOfCard = {
  name: string;
  where: '' | 'home' | 'repository';
  load: string;
  covers: string[];
  steps: string[];
  retires: string;
  written: '' | 'ours' | 'vendored';
  signs: Sign[];
};

/** What of a step's row of `nemia stats --json` the facts read. */
type StepStats = {
  step: string;
  denials?: Array<{ call: string; runs: number; commands: Array<{ command: string; runs: number }> }>;
  skills?: Array<{ skill: string; count: number; offered: number | null }>;
  listing?: { tokens: number; budget: number | null };
};

/** What of `nemia stats --json` the facts read: each step's rows, and each tally's row with the runs it came back in. */
export type SkillStats = { all?: { steps?: StepStats[]; tallies?: Array<{ step: string; tally: string; total: { runs: number } }> } };

/** The tally each kind of sign is counted by, as the workflows declare them: its prefix, and the key after `=`. */
const TALLY_OF = { finding: 'findings.rule=', 'worked-out': 'workedOut.topic=' } as const;

/**
 * The tally keys the signs are counted by, each asked of `nemia stats` whole (`--tally`), since a key keeps only its most counted values
 * else.
 */
export const SIGN_TALLY_KEYS = Object.values(TALLY_OF).map((prefix) => prefix.slice(0, -1));

/** The bare name of a skill, as a session loads it: the text after the last `:`. */
const bareOf = (name: string) => name.slice(name.lastIndexOf(':') + 1);

/**
 * How many tokens a skill's listing would add: its name and its `load` line, four characters a token, as the stats count a listing.
 * @param skill The skill the card names.
 */
const listedTokensOf = (skill: SkillOfCard) => Math.ceil(`${skill.name}: ${skill.load}`.length / 4);

/**
 * The tries a skill was offered in on one step, and its loads there, over the step rows of that step.
 * @param rows The step's rows in the stats.
 * @param name The skill's name.
 */
const offeredOn = (rows: readonly StepStats[], name: string) =>
  rows.some((r) => (r.skills ?? []).some((k) => bareOf(k.skill) === bareOf(name) && (k.offered ?? 0) > 0));

/** One sign as the stats hold it: found, and the runs it came back in. */
function signFound(sign: Sign, stats: SkillStats) {
  const rows = (stats.all?.steps ?? []).filter((r) => r.step === sign.step);
  if (sign.kind !== 'refused') {
    const named = `${TALLY_OF[sign.kind]}${sign.key}`;
    const tally = (stats.all?.tallies ?? []).filter((t) => t.step === sign.step && t.tally === named);
    return { found: tally.length > 0, runs: tally.reduce((n, t) => Math.max(n, t.total.runs), 0) } satisfies SignFound;
  }
  const calls = rows.flatMap((r) => r.denials ?? []);
  const byCall = calls.filter((d) => d.call === sign.key);
  const byCommand = calls.flatMap((d) => d.commands.filter((c) => c.command === sign.key));
  const runs = [...byCall, ...byCommand].reduce((n, d) => Math.max(n, d.runs), 0);
  return { found: byCall.length + byCommand.length > 0, runs } satisfies SignFound;
}

/**
 * One card's facts, narrowed off the stats of its factory over the skill window.
 * @param kind The card's kind.
 * @param skill The skill the card is about.
 * @param stats `nemia stats --json` of the run's factory over the skill window.
 * @param kept The skills the person chose to keep (`keptSkills`).
 */
export function skillCardFacts(kind: SkillCardKind, skill: SkillOfCard, stats: SkillStats, kept: readonly string[]) {
  const all = stats.all?.steps ?? [];
  const named = all.filter((r) => skill.steps.includes(r.step));
  const loadsOf = (rows: readonly StepStats[], name: string) =>
    rows.flatMap((r) => r.skills ?? []).reduce((n, k) => n + (bareOf(k.skill) === bareOf(name) ? k.count : 0), 0);
  const retires: Retires =
    skill.retires === '' ? 'none' : named.length > 0 && named.every((r) => offeredOn([r], skill.retires)) ? 'offered' : 'unoffered';
  return {
    kind,
    kept: kept.some((k) => bareOf(k) === bareOf(skill.name)),
    offeredSteps: all.filter((r) => offeredOn([r], skill.name)).length,
    loads: loadsOf(all, skill.name),
    alreadyOffered: named.some((r) => offeredOn([r], skill.name)),
    signs: skill.signs.map((s) => signFound(s, stats)),
    full: named.some((r) => r.listing?.budget != null && r.listing.tokens + listedTokensOf(skill) > r.listing.budget),
    retires,
  } satisfies SkillCardFacts;
}

/**
 * Whether a skill card may be filed, or why not (the contract's laws).
 * @param facts The card's facts (`skillCardFacts`).
 * @param signRuns How many runs a sign must come back in to suggest a skill on.
 */
export const skillCardVerdict: SkillCardVerdictOf = (facts, signRuns) => {
  if (facts.kind === 'retire-skill') {
    if (facts.kept) return { kind: 'refused', reason: 'kept' };
    if (facts.offeredSteps === 0) return { kind: 'refused', reason: 'unoffered' };
    if (facts.loads > 0) return { kind: 'refused', reason: 'loaded' };
    return { kind: 'fit' };
  }
  if (facts.alreadyOffered) return { kind: 'refused', reason: 'exists' };
  if (!facts.signs.every((s) => s.found)) return { kind: 'refused', reason: 'unseen' };
  if (!facts.signs.some((s) => s.found && s.runs >= signRuns)) return { kind: 'refused', reason: 'thin' };
  if (facts.retires === 'unoffered') return { kind: 'refused', reason: 'retires-unoffered' };
  if (facts.full && facts.retires === 'none') return { kind: 'refused', reason: 'full' };
  return { kind: 'fit' };
};
