/**
 * A call Claude Code would prompt a person for, held as an ask where the session's task says a person can be asked (`config.mayAsk`):
 * on the path an `AskUserQuestion` takes (`decidedHere`, `attached-session.ts`), one question whose choices are the three answers.
 * `permissionAskOf` makes the ask of what the SDK hands `canUseTool`, and `permissionAnswered` turns the person's answer into what
 * `canUseTool` returns; both are proved by `contracts/permission.contract.ts`, and `rulesSaved` by `contracts/rules-saved.contract.ts`.
 *
 * The person is shown what the SDK handed over (`CanUseTool`'s `title`, `displayName`, `description`, `decisionReason` and
 * `blockedPath`, `sdk.d.ts:259`) and a shell call's command as typed, never words made from the call's input. Always allow returns the
 * SDK's `suggestions` whole as `updatedPermissions`, as its comment on them says (`sdk.d.ts:259-270`), each for this session alone: one for
 * a settings file would have Claude Code write rules in the session's own folder. The rules such a file would have kept are said on the
 * ask (`saves`), for the layer above to keep.
 */
import type { PermissionUpdate } from '@anthropic-ai/claude-agent-sdk';
import type { PermissionAnswered, PermissionAskOf } from '../../../contracts/permission.contract.ts';
import type { RulesSaved } from '../../../contracts/rules-saved.contract.ts';
import type { AskOption } from '../../core/index.ts';
import { ASK_CUT, PERMISSION_ONCE, PERMISSION_ALWAYS, PERMISSION_DENY, PERMISSION_DENIED, commandOf } from './permission-words.ts';

export { ASK_CUT, PERMISSION_ONCE, PERMISSION_ALWAYS, PERMISSION_DENY, commandOf } from './permission-words.ts';

/** Whether `s` is a word with something in it. */
const said = (s: string | undefined): s is string => s !== undefined && s !== '';

/** A rule the SDK suggests, as its settings spell one: `Bash(npm test:*)`, or the tool's name alone. */
const ruleOf = (rule: { toolName: string; ruleContent?: string }) =>
  said(rule.ruleContent) ? `${rule.toolName}(${rule.ruleContent})` : rule.toolName;

/**
 * The allow rules one of the SDK's suggestions would save for the sessions after this one, each as a settings file spells it: none for a
 * suggestion that ends with the session, or that gives no leave to run a call.
 * @param suggestion One update the SDK suggests an always allow applies.
 */
export const rulesSaved: RulesSaved = (suggestion) =>
  suggestion.type === 'addRules' &&
  suggestion.behavior === 'allow' &&
  suggestion.destination !== 'session' &&
  suggestion.destination !== 'cliArg'
    ? suggestion.rules.map(ruleOf)
    : [];

/** What an always allow of `suggestions` keeps for the sessions after this one, said only where there is some. */
const savesOf = (suggestions: PermissionUpdate[]) => {
  const saves = suggestions.flatMap(rulesSaved);
  return saves.length > 0 ? { saves } : {};
};

/** One suggested update, in a line: the rules it changes, the mode it sets or the folders it adds. */
const updateOf = (u: PermissionUpdate) =>
  u.type === 'addRules' || u.type === 'replaceRules' || u.type === 'removeRules'
    ? u.rules.map(ruleOf).join(', ')
    : u.type === 'setMode'
      ? `mode ${u.mode}`
      : u.directories.join(', ');

/** The three choices' lines, Always's naming what it allows from now on. */
const onceOption: AskOption = { label: PERMISSION_ONCE, description: 'Run this call, and ask again next time.' };
const denyOption: AskOption = { label: PERMISSION_DENY, description: 'Refuse this call. Words of your own are what the session is told.' };
const alwaysOption = (suggestions: PermissionUpdate[]) => ({
  label: PERMISSION_ALWAYS,
  description: `Run this call, and do not ask again for what Claude Code suggests: ${suggestions.map(updateOf).join('; ')}.`,
});

/**
 * The ask a call Claude Code would prompt for is held as: one question, titled by what the SDK handed over, whose choices are Allow
 * once, Always allow where the SDK suggests rules to save and does not suppress them, and Deny.
 * @param id The call's id, the ask's own.
 * @param at When the call was held, ISO.
 * @param tool The tool's name, as the call names it.
 * @param input The call's input, read for a shell call's command.
 * @param offer What the SDK handed `canUseTool` about the prompt: its words, its hints and the rules it suggests saving.
 */
export const permissionAskOf: PermissionAskOf = (id, at, tool, input, offer) => {
  const suggestions = offer.suggestions ?? [];
  const always = offer.suppressAlwaysAllowRule !== true && suggestions.length > 0;
  const command = commandOf(tool, input);
  const question = said(offer.title) ? offer.title : said(offer.displayName) ? offer.displayName : tool;
  return {
    id,
    at,
    kind: 'permission',
    questions: [
      {
        question,
        header: 'Permission',
        options: always ? [onceOption, alwaysOption(suggestions), denyOption] : [onceOption, denyOption],
        multiSelect: false,
      },
    ],
    permission: {
      tool,
      ...(command !== undefined ? { command } : {}),
      ...(offer.title !== undefined ? { title: offer.title } : {}),
      ...(offer.displayName !== undefined ? { displayName: offer.displayName } : {}),
      ...(offer.description !== undefined ? { description: offer.description } : {}),
      ...(offer.decisionReason !== undefined ? { decisionReason: offer.decisionReason } : {}),
      ...(offer.blockedPath !== undefined ? { blockedPath: offer.blockedPath } : {}),
      always,
      defaultToNo: offer.defaultToNo === true,
      ...(always ? savesOf(suggestions) : {}),
    },
  };
};

/**
 * What the held call returns to the SDK for the person's answer: Allow once runs it, Always allow runs it and applies the suggestions,
 * where they were offered, to this session alone, Deny or an empty answer refuses it, and any other words refuse it with those words as
 * what the session is told.
 * @param held What the held call kept while it waited: its input, whether Always was offered, and the SDK's suggestions.
 * @param given The person's answer, a choice's label or words of their own; absent where no answer reached the call (`ASK_CUT`).
 */
export const permissionAnswered: PermissionAnswered = (held, given) => {
  if (given === undefined) return { behavior: 'deny', message: ASK_CUT };
  if (given === PERMISSION_ONCE) return { behavior: 'allow', updatedInput: held.input };
  if (given === PERMISSION_ALWAYS)
    return held.always
      ? { behavior: 'allow', updatedInput: held.input, updatedPermissions: held.suggestions.map((u) => ({ ...u, destination: 'session' })) }
      : { behavior: 'allow', updatedInput: held.input };
  if (given === PERMISSION_DENY || given === '') return { behavior: 'deny', message: PERMISSION_DENIED };
  return { behavior: 'deny', message: given };
};
