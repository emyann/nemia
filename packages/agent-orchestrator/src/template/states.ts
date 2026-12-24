/**
 * The states a program declares it gives each condition it writes (`states:` of `programs/<name>/program.yaml`, beside `writes:`), and why
 * one is refused: read as the template is written (`programRefusals`, check.ts), so no factory takes a declaration no write could keep.
 * Pure.
 */
import { type ConditionReason, isConditionReason } from 'objects';

/** One program's declaration as its document says it. */
type StatesDeclared = { readonly name: string; readonly writes: unknown; readonly states: unknown };

/** The conditions `states` names, each with what it lists. */
const listed = (states: unknown) =>
  typeof states === 'object' && states !== null
    ? Object.entries(states).map(([condition, words]) => ({ condition, words: Array.isArray(words) ? (words as unknown[]) : [] }))
    : [];

/**
 * Why each state a program declares is refused, at its place in the program's spec: its condition is none the program writes, its list is
 * empty, or its word is no condition's reason. Pure.
 * @param declared The program's document.
 */
export const statesRefused = ({ name, writes, states }: StatesDeclared) =>
  listed(states).flatMap(({ condition, words }) => {
    const at: (string | number)[] = ['states', condition];
    if (!Array.isArray(writes) || !writes.includes(condition))
      return [
        {
          at,
          message: `the program ${name} declares the states of \`${condition}\`, which it does not write: add it to its writes:, or take it out of states:.`,
        },
      ];
    if (words.length === 0)
      return [
        {
          at,
          message: `the program ${name} declares no state for \`${condition}\`, so no write of it could be kept: list its states, or take it out of states:.`,
        },
      ];
    return words.flatMap((word, i) =>
      isConditionReason(word)
        ? []
        : [
            {
              at: [...at, i],
              message: `the program ${name} declares the state \`${String(word)}\` for \`${condition}\`: a state is a CamelCase code from a capital, letters and digits only, such as Queued.`,
            },
          ],
    );
  });

/**
 * The states a program's document declares, by condition; undefined where it declares none. What `statesRefused` refuses is left out. Pure.
 * @param states The document's `states:`.
 */
export const statesOf = (states: unknown) => {
  const kept = listed(states).map(({ condition, words }) => [condition, words.filter(isConditionReason)] as const);
  return kept.length === 0 ? undefined : (Object.fromEntries(kept) satisfies Record<string, ConditionReason[]>);
};
