/**
 * The factory's label rules (`pullRequestLabels`) read one word at a time, for `pushed.ts`: a rule, or why the word is none a run could
 * ever match. A rule whose `key=value` no run can carry is refused as a malformed one is, since the label it asks for is one `nemia
 * label` would refuse. What a label may be is Nemia's to say; the lists here are held to it by `test/landing-fixes.boundary.test.ts`,
 * which gives the real verb the same labels. Pure, importing nothing.
 */

/** A rule: a run labelled `key=value` has its pull request labelled `label`. */
export type LabelRule = { key: string; value: string; label: string };

/** A rule as written: a key with no `=`, a value with no `:`, and the label, each non-empty and with no whitespace. */
const RULE = /^([^=\s]+)=([^:\s]+):(\S+)$/;

/** The label keys Nemia keeps for itself, which no run carries. */
const KEPT = ['run', 'step', 'agent', 'kind', 'reason', 'on', 'via', 'type', 'waits', 'source', 'message'];

/** The label keys Nemia sets on every run, which a rule may read and no person may set. */
const SET = ['factory', 'workflow'];

/** A label's value, or its key's name: letters and digits at both ends, `-`, `_` and `.` between, 63 characters at most. */
const NAME = /^(?=.{1,63}$)[A-Za-z0-9](?:[-A-Za-z0-9_.]*[A-Za-z0-9])?$/;

/** The prefix a label's key may have before its one `/`: a DNS subdomain. */
const PREFIX = /^(?=.{1,253}$)[a-z0-9](?:[-a-z0-9]*[a-z0-9])?(?:\.[a-z0-9](?:[-a-z0-9]*[a-z0-9])?)*$/;

/** Whether `key` is spelled as a label's key: a name, after a prefix and a `/` where it has one. */
const spelt = (key: string) => {
  const [name = '', prefix, ...more] = key.split('/').reverse();
  return more.length === 0 && NAME.test(name) && (prefix === undefined || PREFIX.test(prefix));
};

/**
 * The rule `word` says, or why it is none.
 * @param word One word of the setting.
 */
export function ruleOf(word: string) {
  const [, key, value, label] = RULE.exec(word) ?? [];
  if (!key || !value || !label)
    return { why: `\`${word}\` is no rule of the factory's \`pullRequestLabels\`, which are each \`<key>=<value>:<label>\`` };
  const never = `\`${word}\` is a rule of the factory's \`pullRequestLabels\` that no run can match`;
  if (KEPT.includes(key)) return { why: `${never}: \`${key}\` is a label key Nemia keeps for itself` };
  if (!spelt(key) || !NAME.test(value)) return { why: `${never}: \`${key}=${value}\` is not spelled as a label` };
  return { rule: { key, value, label } satisfies LabelRule };
}

/**
 * Whether a person may give a run the label `rule` reads.
 * @param rule The rule.
 */
export const settable = (rule: LabelRule) => !SET.includes(rule.key);
