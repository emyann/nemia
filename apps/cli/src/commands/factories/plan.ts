/**
 * What `nemia factory upgrade --dry-run` and `adopt --dry-run` print of the preview the api answers (`FactoryUpgradePlan`,
 * `FactoryAdoptPlan`): a templated factory's upgrade — what merges cleanly
 * and from which side, each conflict quoted, the plan's digest and the line that files it (`planLines`) — or a hand-made one's takeover
 * by a template (`adoptLines`); what a choice for a conflict did (`resolvedLines`); and the lines a person types to resolve a conflict
 * or approve a proposal. Ported word for word from the orchestrator's `planLines` (`factory/upgrade/merge.ts`) and `adoptLines`
 * (`adopt/adopt.ts`). Pure.
 */
import { wallFixLines } from '../runs/bare.ts';
import { askedLines, startedLines } from './lines.ts';
import type { FactoryAddPlan, FactoryAdoptPlan, FactoryResolved, FactoryUpgradePlan } from 'objects';

/** The version a base holds where no status names it, as the plan and the upgrade print it. */
export const UNKNOWN = 'a version no status names';

/**
 * The line that resolves the conflict `at` of the factory `name`, as a person types it.
 * @param name The factory's name.
 * @param at Where the conflict is, as the plan says it.
 * @param both Whether the conflict may take both sides.
 */
export const resolveLine = (name: string, at: string, both: boolean) =>
  `nemia factory resolve ${name} '${at}' --ours|--theirs|${both ? '--both|' : ''}--file <path>`;

/**
 * The line that approves the proposal `proposal` resolving conflicts of the factory `name`, as a person types it.
 * @param name The factory's name.
 * @param proposal The name of the proposal to approve.
 */
export const approveLine = (name: string, proposal: string) => `nemia proposals approve ${proposal} -n ${name}`;

/** Where a clean change came from, as the plan says it. */
const FROM = { template: 'the template', factory: 'your tree', both: 'both, merged' } as const;

/** The lines of `text`, each without its newline: none for an empty text. */
const linesOf = (text: string) => (text === '' ? [] : text.split(/(?<=\n)/).map((line) => line.replace(/\n$/, '')));

/** A side as the plan quotes it: each line indented under its name, or that it has none. */
function sideLines(name: string, text: string | null) {
  if (text === null) return [`    ${name}: none`];
  return [`    ${name}:`, ...linesOf(text).map((line) => `      | ${line}`)];
}

/** What the plan says of a conflict that may take both sides: which side reworded the base, which kept it, and the rewording. */
function bothSaid({ both, ours, theirs }: FactoryUpgradePlan['merge']['conflicts'][number]) {
  if (both === undefined) return [];
  const [who, kept, text] = both.reworded === 'ours' ? ['your tree', 'the template', ours] : ['the template', 'your tree', theirs];
  return sideLines(
    `both is available: ${who} reworded the base, which ${kept} kept; --both takes what ${kept} holds, with this in place of the base`,
    text,
  );
}

/** What an add-on's move does, in a line: attached, detached, renamed, or moved from a version to another. */
function moveLine({ name, was, from, to, as }: NonNullable<FactoryUpgradePlan['addOns']>[number]) {
  const named = as === undefined ? name : `${name} as ${as}`;
  if (from === undefined) return `attaches: ${named} ${to}`;
  if (to === undefined) return `detaches: ${named} ${from}`;
  return was === undefined ? `moves: ${named} ${from} → ${to}` : `renames: ${was} ${from} → ${named} ${to}`;
}

/**
 * The lines of the add-ons an upgrade changes, one each: attached, detached, renamed, or moved from a version to another; under it, one for
 * each of its programs renamed and each setting that gave way.
 * @param moves The add-ons as the api answers them; undefined where the upgrade changes none.
 */
export const addOnLines = (moves: FactoryUpgradePlan['addOns']) =>
  (moves ?? []).flatMap((move) => {
    const { trust, when, programs, settings } = move;
    const line = moveLine(move);
    const picked = when === undefined ? line : when === '' ? `${line} (declared)` : `${line} (declared: ${when})`;
    const renamed = (programs ?? []).map((one) => `renames: program ${one.from} → ${one.to}`);
    const gaveWay = (settings ?? []).flatMap(({ from, to, value, says }) => [
      `renames: setting ${from} → ${to}${value === undefined ? '' : ` = ${value === '' ? '(empty)' : String(value)}`}`,
      ...(says === undefined ? [] : [`  ${says}`]),
    ]);
    return [trust === undefined ? picked : `${picked} (${trust})`, ...renamed, ...gaveWay];
  });

/**
 * What the first add-ons of a factory made from no template leave as it is.
 * @param name The factory's name.
 */
export const firstLine = (name: string) => `${name}: its first add-ons; its own workflows, hires, rules and instruction stay`;

/**
 * What the upgrade would break once written, a workflow that would not load, or a file that names what the factory no longer has, under a
 * heading that says the upgrade would be held, for the person to fix before filing it.
 * @param breaks Each line, as the api answers it; undefined where nothing breaks.
 */
const breaksLines = (breaks: FactoryUpgradePlan['breaks']) =>
  breaks === undefined
    ? []
    : [
        'breaks: the merge would break what is listed here, so the upgrade is held and the tree left as it is',
        ...breaks.map((line) => `  ${line}`),
      ];

/** The heading of each part of what an upgrade installs, in the order a person reads them. */
const INSTALLS = {
  runs: 'runs on the machine',
  roles: 'can do in Nemia',
  servers: 'connects to',
  secrets: 'given secrets',
  steps: 'changes',
  reads: 'agents reading new text',
  settings: 'new settings',
} as const;

/**
 * What an upgrade installs beyond what the factory had, a line per part that holds anything, for the person to approve.
 * @param installs What it installs, as the api answers it; undefined where it installs nothing new.
 */
export const installsLines = (installs: FactoryUpgradePlan['installs'] | FactoryAddPlan['installs']) =>
  installs === undefined
    ? []
    : (Object.keys(INSTALLS) as (keyof typeof INSTALLS)[]).flatMap((part) =>
        installs[part].length ? [`${INSTALLS[part]}: ${installs[part].join(', ')}`] : [],
      );

/**
 * What `nemia factory add --template --dry-run` prints of the preview the api answers: the template, where a catalog's the repository at
 * its commit, its trust label, what it installs, the settings it asks, the plan's digest and the line that makes the factory.
 * @param plan The preview, as the api answers it.
 */
export function addPlanLines(plan: FactoryAddPlan) {
  const { name, template, installs, asked, trust, digest, line, personOnly } = plan;
  const at = template.from === undefined ? '' : ` from ${template.from.repository}@${template.from.commit.slice(0, 7)}`;
  return [
    `${name}: made from ${template.source} at ${template.version}${at}`,
    ...(trust === undefined ? [] : [`catalog trust: ${trust}`]),
    ...(personOnly === undefined ? [] : [`person only: ${PERSON}`]),
    ...startedLines(template.addOns),
    ...installsLines(installs),
    ...askedLines(asked, 'pick another:'),
    `plan: ${digest}`,
    `${line} makes it; the daemon renders its tree on its next pass.`,
  ];
}

/** What a plan says where an agent's session cannot file it. */
const PERSON =
  "only a person who holds unvouched-code files it: it runs code from a catalog nobody vouched for, or brings a role that sets the factory's Secrets, so type the line below yourself";

/** Where a person gives the factory what it lacks, by its kind. */
const GIVE = { repository: 'a Volume whose spec.readOnly is false', server: 'an McpServer' } as const;

/**
 * What the workflows an upgrade brings rely on, a line each: what the factory has, what it lacks and what gives it, and what a machine
 * need is.
 * @param name The factory's name.
 * @param relies The things relied on, as the api answers them; undefined where there is none.
 */
const reliesLines = (name: string, relies: FactoryUpgradePlan['relies']) =>
  (relies ?? []).map((one) => {
    const what = one.kind === 'repository' ? 'a repository' : one.kind === 'server' ? `the MCP server ${one.name}` : one.name;
    const head = `relies on: ${what} (${one.workflows.join(', ')})`;
    if (one.kind === 'need') return `${head}: ${one.message ?? ''}; checked once it is added`;
    return one.has === true
      ? `${head}: ${name} has it`
      : `${head}: ${name} has none; nemia apply -n ${name} -f <file> with ${GIVE[one.kind]}`;
  });

/**
 * What the workflows an upgrade brings suggest starts them, a line each: that it is accepted, or the line that accepts it.
 * @param name The factory's name.
 * @param suggests The starts as the api answers them; undefined where none is suggested.
 */
export const suggestLines = (name: string, suggests: FactoryUpgradePlan['suggests']) =>
  (suggests ?? []).map(({ name: start, accepted, spec: { when, target } }) => {
    const said =
      when.kind === 'time'
        ? `start ${target.name} at ${when.cron}${when.tz === undefined ? '' : ` (${when.tz})`}, asked: ${when.brief}`
        : `start ${target.name} on each card labelled ${when.labelSelector}`;
    return accepted === true
      ? `suggests, accepted: ${said}`
      : `suggests: ${said}; to take it up, nemia factory upgrade ${name} --accept ${start} --dry-run`;
  });

/** The head of an upgrade's plan: the versions, or, for a switch, both templates and that the merge has no common base. */
function headLines({ name, from, to, switched, addOns, first }: FactoryUpgradePlan) {
  if (first) return [firstLine(name)];
  const was = from ?? UNKNOWN;
  if (switched === undefined)
    return [was === to ? `${name}: its ${addOns === undefined ? 'settings' : 'add-ons'} at ${to}` : `${name}: ${was} → ${to}`];
  return [
    `${name}: ${switched.from} ${was} → ${switched.to} ${to}`,
    `switch: ${switched.to} is another template than ${switched.from}, the one ${name}'s base was rendered from, so the merge has no common base: nothing tells your own work from what ${switched.from} left, and each conflict below, a file only your tree holds among them, asks your choice`,
  ];
}

/**
 * What `nemia factory upgrade --dry-run` prints of a templated factory's upgrade: where it is a switch, both templates; what merges
 * cleanly, then
 * each conflict, its base side where it has one, the settings the upgrade drops where any, the plan's digest, and the line that files
 * it; then, where there are conflicts, the line that resolves each, after the upgrade's, since a resolve is taken for a filed upgrade.
 * @param plan The upgrade's plan as the api answers it: the factory, the merge and what the upgrade files.
 */
export function planLines(plan: FactoryUpgradePlan) {
  const { name, merge, next } = plan;
  const lines = [
    ...headLines(plan),
    ...unwalledLines(plan),
    ...(plan.personOnly === undefined ? [] : [`person only: ${PERSON}`]),
    ...addOnLines(plan.addOns),
    ...(plan.rewrites === undefined ? [] : [`rewrites: ${plan.rewrites.join(', ')}`]),
    ...breaksLines(plan.breaks),
    ...installsLines(plan.installs),
    ...reliesLines(plan.name, plan.relies),
    ...suggestLines(name, plan.suggests),
  ];
  lines.push(`merges cleanly: ${merge.merged.length}`);
  for (const merged of merge.merged) lines.push(`  ${merged.at}  from ${FROM[merged.from]}`);
  lines.push(`conflicts: ${merge.conflicts.length}`);
  for (const conflict of merge.conflicts)
    lines.push(
      `  ${conflict.at}`,
      ...(conflict.message === undefined ? [] : [`    ${conflict.message}`]),
      ...(merge.base === 'none' ? [] : sideLines('base', conflict.base)),
      ...sideLines('ours', conflict.ours),
      ...sideLines('theirs', conflict.theirs),
      ...bothSaid(conflict),
    );
  if (next.removed !== undefined) lines.push(`removed: ${next.removed.join(', ')}`);
  if (next.dropped.length) lines.push(`dropped: ${next.dropped.join(', ')}`);
  lines.push(`plan: ${next.digest}`);
  if (!merge.conflicts.length) return [...lines, `${next.line} files it; the daemon merges it on its next pass.`];
  return [
    ...lines,
    `first, ${next.line} files it; then a choice for each conflict:`,
    ...merge.conflicts.map((conflict) => `    ${resolveLine(name, conflict.at, conflict.both !== undefined)}`),
    'the daemon merges once each conflict is resolved.',
  ];
}

/**
 * What `nemia factory resolve` prints of the choice the api kept: where it was both sides, the text they compose, for the person to read;
 * the object proposed where one was; and each conflict still waiting with the line that resolves it, or what the merge waits on.
 */
export function resolvedLines({ name, at, to, file, text, left, leftBoth, proposed, waits }: FactoryResolved) {
  return [
    `${name}: ${at} resolved for the upgrade to ${to} — ${file}`,
    ...(text === undefined ? [] : sideLines('composed of both', text)),
    ...(proposed === undefined
      ? []
      : [
          `the ${proposed.kind} ${proposed.name} is proposed as your choices compose it, ${proposed.proposal}: ${approveLine(name, proposed.proposal)}`,
        ]),
    left.length
      ? `${left.length} conflict${left.length === 1 ? '' : 's'} still wait for a choice: ${left.map((c) => resolveLine(name, c, leftBoth.includes(c))).join('; ')}`
      : waits.length
        ? `every conflict has a choice: the daemon merges once ${waits.join(', ')} applied (${waits.map((p) => approveLine(name, p)).join('; ')})`
        : 'every conflict has a choice: the daemon merges on its next pass (nemia up)',
  ];
}

/**
 * What an upgrade warns of where the version counts on the machine's wall and the machine cannot make one: what it lacks, and
 * each command that mends it, as `nemia bare` prints it.
 * @param plan The upgrade's plan as the api answers it.
 */
export const unwalledLines = (plan: Pick<FactoryUpgradePlan, 'name' | 'to' | 'unwalled'>) =>
  plan.unwalled === undefined
    ? []
    : [
        `no wall: ${plan.name} at ${plan.to} counts on a wall around each session, and this machine cannot make one: ${plan.unwalled.message}`,
        ...wallFixLines(plan.unwalled.fixes),
      ];

/** `names` as a list a person reads, or `none`. */
const listed = (names: readonly string[]) => (names.length ? names.join(', ') : 'none');

/** A hire's change as a line: the step, and the agent it had and has. */
const hireLine = (h: FactoryAdoptPlan['plan']['hires'][number]) =>
  h.kind === 'added'
    ? `  + ${h.step}: ${h.now ?? ''}`
    : h.kind === 'dropped'
      ? `  - ${h.step}: ${h.was ?? ''}`
      : `  ~ ${h.step}: ${h.was ?? ''} → ${h.now ?? ''}`;

/** The runs a takeover finds waiting or in flight, and the policy they follow after it. */
const runsLine = ({ ids, policy }: FactoryAdoptPlan['plan']['runs']) =>
  ids.length
    ? `runs waiting or in flight: ${ids.join(', ')} — each keeps the workflow frozen on its record; ${policy === 'follow' ? "under follow, each takes the tree's hires and rules at its next step" : 'under pinned, each keeps what it resolved'}`
    : 'runs waiting or in flight: none';

/**
 * What `nemia factory adopt --dry-run` prints of a hand-made factory's takeover: what stays, the settings dropped, what the template
 * rewires, whether only a person takes it over, what the template installs, the rules no longer read and the line that writes them into
 * the tree, the runs waiting or in flight, what it would strand, and the line to type, which carries the plan's digest. Nothing is written.
 */
export function adoptLines({ plan, installs, personOnly, digest, line }: FactoryAdoptPlan) {
  const { factory, kept, workflows, hires, revisions, rules, stranded, dropped } = plan;
  const blocked = stranded.cards.length > 0 || stranded.schedules.length > 0;
  return [
    `${factory}: taken over by the template, in place — nothing is written until nemia factory adopt`,
    `stays: its name, its schedules (${listed(kept.schedules)}), ${kept.instruction ? 'its instruction' : 'no instruction'}, its volumes, the repositories it works on among them (${listed(kept.volumes)}), its harness settings (${listed(kept.settings)}), its cards, its runs and its stats`,
    ...(dropped.length ? [`settings dropped: ${dropped.join(', ')}`] : []),
    `workflows: + ${listed(workflows.added)}; - ${listed(workflows.dropped)}; kept ${listed(workflows.kept)}`,
    hires.length ? 'hires:' : 'hires: unchanged',
    ...hires.map(hireLine),
    revisions.was === revisions.now ? `revisions: ${revisions.now}, unchanged` : `revisions: ${revisions.was} → ${revisions.now}`,
    ...(personOnly === undefined ? [] : [`person only: ${PERSON}`]),
    ...installsLines(installs),
    ...(rules === null
      ? []
      : [
          `rules: ${rules} will no longer be read; the tree's are. To keep them, write them into the tree once it is taken over: nemia factory words ${factory} --rules ${rules}`,
        ]),
    runsLine(plan.runs),
    ...stranded.cards.map((c) => `stranded: the card ${c.name}, filed for ${c.workflow ?? ''}, which the template does not offer`),
    ...stranded.schedules.map(
      (w) => `stranded: the schedule of ${w}, which the template does not offer — nemia delete schedules/${w} -n ${factory}`,
    ),
    `plan: ${digest}`,
    blocked ? 'nemia factory adopt refuses this takeover until nothing is stranded.' : `to take it over: ${line}`,
  ];
}
