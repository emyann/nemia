/**
 * What the board decides of a step's fence rules on its page's Tools tab (apps/web, src/lib/ruleGroups.ts): whether one rule is shown
 * under the tab's two filters (`ruleShown`), the switch (All, Allowed or Denied) and the text typed in its filter field.
 *
 * The text is matched as the caller hands it: the page folds the typed text and the rule's words to lower case before it asks, so the
 * law speaks of the words as handed.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RuleVerdict } from 'objects';

/** The switch's three choices: every rule, or the rules of one verdict. */
export type RuleSwitch = 'all' | RuleVerdict;

/** What the filter reads of a rule: its verdict, the rule as written and the tool it groups under. */
export type RuleFacts = {
  readonly verdict: RuleVerdict;
  readonly rule: string;
  readonly tool: string;
};

/** The tab's two filters: the switch, and the text typed, empty where none is. */
export type RuleChoice = {
  readonly shown: RuleSwitch;
  readonly text: string;
};

/** Whether the switch keeps a rule of `verdict`. */
const switchKeeps = (shown: RuleSwitch, verdict: RuleVerdict) => shown === 'all' || shown === verdict;

/** Whether the typed text names the rule: empty, or held in the rule as written or in its tool's name. */
const textNames = (text: string, facts: RuleFacts) => text === '' || facts.rule.includes(text) || facts.tool.includes(text);

const ruleShownSpec = spec<(facts: RuleFacts, choice: RuleChoice) => boolean>({
  ensures: {
    allWithNoTextShowsEvery: {
      description: 'With All picked and nothing typed, every rule is shown',
      condition: ({ input: [, choice], output }) => !(choice.shown === 'all' && choice.text === '') || output,
    },
    otherVerdictHidden: {
      description: 'Allowed picked hides a denied rule, and Denied picked hides an allowed one',
      condition: ({ input: [facts, choice], output }) => !(choice.shown !== 'all' && choice.shown !== facts.verdict) || !output,
    },
    unnamedHidden: {
      description: 'A rule whose words and tool both lack the typed text is hidden',
      condition: ({ input: [facts, choice], output }) =>
        !(choice.text !== '' && !facts.rule.includes(choice.text) && !facts.tool.includes(choice.text)) || !output,
    },
    namedByToolShown: {
      description:
        'A rule the switch keeps is shown where its tool holds the typed text, though its own words do not: Bash finds every Bash rule',
      condition: ({ input: [facts, choice], output }) =>
        !(switchKeeps(choice.shown, facts.verdict) && facts.tool.includes(choice.text)) || output,
    },
    shownWhereBothKeep: {
      description: 'A rule both filters keep is shown: they combine, and nothing else hides it',
      condition: ({ input: [facts, choice], output }) =>
        !(switchKeeps(choice.shown, facts.verdict) && textNames(choice.text, facts)) || output,
    },
  },
});
export type RuleShown = Implementation<typeof ruleShownSpec>;
