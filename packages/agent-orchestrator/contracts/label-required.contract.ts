/**
 * Which label keys a factory requires that a card does not carry (agent-orchestrator, src/label-spelling/label-spelling.ts,
 * `labelsMissing`): a factory names the keys every card of it carries (its `requiredLabels`), and a card whose labels hold no value for
 * one of them is answered as missing it, with the values the factory takes for that key (its `labelValues`), so the warning names the
 * fix. A missing key is a warning and never a refusal: the card is filed, written or labelled all the same, which the doors hold, not
 * this function. A label set empty takes its key's value away, so it carries nothing. The warning's words and which doors answer it are
 * the code's: tests hold those.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { LabelGiven, LabelValueRule } from './label-values.contract.ts';

/** A key the card misses: the key, and the values the factory takes for it, none where the factory lists none. */
export type LabelMissing = { readonly key: string; readonly takes: readonly string[] };

/** Whether `labels` give `key` a value: a label of that key whose value is not empty. */
const carried = (labels: readonly LabelGiven[], key: string) => labels.some((label) => label.key === key && label.value !== '');

/** Whether the factory requires `key`. */
const required = (keys: readonly string[], key: string) => keys.includes(key);

/** Whether a rule of the factory names `key`. */
const named = (rules: readonly LabelValueRule[], key: string) => rules.some((rule) => rule.key === key);

/** Whether `takes` lists the values a rule of the factory names for `key`, no more and no fewer. */
const takesOf = (rules: readonly LabelValueRule[], key: string, takes: readonly string[]) =>
  rules.some(
    (rule) =>
      rule.key === key && rule.values.every((value) => takes.includes(value)) && takes.every((value) => rule.values.includes(value)),
  );

const labelsMissingSpec = spec<
  (keys: readonly string[], rules: readonly LabelValueRule[], labels: readonly LabelGiven[]) => readonly LabelMissing[]
>({
  ensures: {
    everyMissingAnswered: {
      description: 'A key the factory requires that no label of the card gives a value is answered as missing',
      condition: ({ input: [keys, , labels], output }) =>
        keys.every((key) => carried(labels, key) || output.some((missing) => missing.key === key)),
    },
    onlyRequiredAndAbsent: {
      description:
        'Every key answered is one the factory requires and the card gives no value: a key it requires not, or one the card carries, is never answered',
      condition: ({ input: [keys, , labels], output }) =>
        output.every((missing) => required(keys, missing.key) && !carried(labels, missing.key)),
    },
    eachKeyOnce: {
      description: 'A key is answered once, however many times the factory names it',
      condition: ({ output }) => output.every((missing, i) => output.every((other, j) => j <= i || other.key !== missing.key)),
    },
    saysWhatTheKeyTakes: {
      description:
        'Each key answered says the values the factory takes for it, as its labelValues lists them, and none where it lists none',
      condition: ({ input: [, rules], output }) =>
        output.every((missing) =>
          named(rules, missing.key) ? takesOf(rules, missing.key, missing.takes) : missing.takes.length === 0,
        ),
    },
  },
});

/** `labelsMissing`'s type, which src/label-spelling/label-spelling.ts takes: it then imports nothing of tsverify. */
export type LabelsMissing = Implementation<typeof labelsMissingSpec>;
