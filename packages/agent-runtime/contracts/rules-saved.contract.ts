/**
 * The allow rules one of the Agent SDK's suggestions would save for the sessions after this one (agent-runtime,
 * src/harness/claude/permission.ts, `rulesSaved`): said on the ask that offers Always allow (`PermissionFacts.saves`), for the layer above
 * to keep, since no session writes a settings file for them (`permission.contract.ts`, `alwaysHoldsForTheSession`).
 *
 * A suggestion for the session alone (a mode, a folder, a rule for it) ends with the session, and a removal, a replacement, an ask or a
 * deny is no leave to run a call. That each rule is spelled as a settings file spells it is held by `test/attached-asks.boundary.test.ts`:
 * the verifier reads a template string as an unknown one.
 */
import type { PermissionUpdate } from '@anthropic-ai/claude-agent-sdk';
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Whether the suggestion adds rules that let calls run to a settings file, the one kind that outlives the session.
 * @param u The suggestion.
 */
export const outlives = (u: PermissionUpdate) =>
  u.type === 'addRules' && u.behavior === 'allow' && u.destination !== 'session' && u.destination !== 'cliArg';

const rulesSavedSpec = spec<(suggestion: PermissionUpdate) => string[]>({
  ensures: {
    onlyLeaveThatOutlivesTheSession: {
      description: 'A suggestion that is no allow rule for a settings file saves nothing',
      condition: ({ input: [u], output }) => outlives(u) || output.length === 0,
    },
    oneForEachRuleItSuggests: {
      description: 'An allow suggestion for a settings file saves one rule for each it suggests',
      condition: ({ input: [u], output }) => (u.type === 'addRules' && outlives(u) ? output.length === u.rules.length : true),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type RulesSaved = Implementation<typeof rulesSavedSpec>;
