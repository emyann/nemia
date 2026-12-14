/**
 * What a step's Tools tab decides of its fence rules: which are shown under its two filters (`ruleShown`, proved by
 * contracts/rule-shown.contract.ts), and how they are grouped (`ruleGroupsOf`).
 */
import type { RuleToolKind, WorkflowStepPage } from 'objects';
import type { RuleShown } from '../../contracts/rule-shown.contract.ts';

/**
 * Whether one rule is shown under the switch and the typed text: the switch keeps its verdict, and the text is empty or held in its words
 * or its tool's name. The caller folds both sides to lower case.
 * @param facts The rule's verdict, its words and its tool.
 * @param choice The switch and the text typed.
 */
export const ruleShown: RuleShown = (facts, choice) =>
  (choice.shown === 'all' || choice.shown === facts.verdict) &&
  (choice.text === '' || facts.rule.includes(choice.text) || facts.tool.includes(choice.text));

/** One fence rule as a step's page serves it. */
type FenceRule = WorkflowStepPage['shares']['step']['rules'][number];

/** The tool a group of whole tools goes under. */
export const WHOLE_TOOLS = 'Whole tools';

/** One tool's rules: its name, how its rules name it, and the rules in the order written. */
export type RuleGroup = { tool: string; named: string; kind: RuleToolKind; rules: FenceRule[] };

/** How a group's rules name its tool, in words a person reads. */
const namedBy = (tool: string, kind: RuleToolKind) =>
  kind === 'scoped' ? `${tool}(…)` : kind === 'server' ? `mcp__${tool}__…` : 'the tool whole';

/**
 * The rules of one verdict grouped by tool, in the order each tool first appears; the rules that name a tool whole are gathered into one
 * group, `Whole tools`, last.
 * @param rules The rules to group, each of one verdict as the caller filters them.
 */
export function ruleGroupsOf(rules: readonly FenceRule[]) {
  const groups = new Map<string, RuleGroup>();
  const whole: FenceRule[] = [];
  for (const rule of rules) {
    if (rule.kind === 'whole') {
      whole.push(rule);
      continue;
    }
    const key = `${rule.kind}:${rule.tool}`;
    const group = groups.get(key) ?? { tool: rule.tool, named: namedBy(rule.tool, rule.kind), kind: rule.kind, rules: [] };
    group.rules.push(rule);
    groups.set(key, group);
  }
  return [
    ...groups.values(),
    ...(whole.length ? [{ tool: WHOLE_TOOLS, named: namedBy(WHOLE_TOOLS, 'whole'), kind: 'whole' as const, rules: whole }] : []),
  ] satisfies RuleGroup[];
}
