# The Template inspector's laws under tsverify 0.10.1: what was measured

Why three laws of `settingsShown` are held by a test (`apps/web/test/template-inspector.test.ts`) and not by the verifier
(`apps/web/contracts/template-inspector.contract.ts`, `settingsTestedSpec`).

At the default `--work` (15,000,000), which is the budget `tools/contracts/prove.ts` runs CI with.

## Now (`npx tsverify apps/web/src/lib/template-inspector/templateInspector.ts`)

- hiresOf: 6 of 6 laws proved.
- settingsShown: 9 of 9 laws proved, 9.4 s for the file. `noEmptyHeading` (28 ms) and `changedIsCounted` (7 ms), held by the
  test under 0.9.2, are proved: tsverify 0.10 counts a filtered array, and reads the nested `flatMap`s of the headings.
- Still bounded, each out of work with no counterexample on arrays of up to 4 elements: `changedShowsTheChanged` (13 s),
  `allShowsEvery` (14 s) and `atDefaultCounted` (15 s).

tsverify 0.10.0 left 8 of this file's 13 laws `bounded`, which 0.9.2 had proved; 0.10.1 proves them again.

## The one-line spec (measured on 0.9.2)

```ts
const firstsSpec = spec<(xs: readonly string[]) => readonly string[]>({
  ensures: { everyOneListed: ({ input: [xs], output }) => xs.every((x) => output.includes(x)) },
});
export const firsts: Firsts = (xs) => xs.flatMap((x, i) => (xs.every((y, j) => j >= i || y !== x) ? [x] : []));
```

- Default work: bounded, out of work (19 s).
- `--work 150000000` (ten times the default): bounded, out of work (160 s).

`changedShowsTheChanged` and `allShowsEvery` need exactly this fact: every group a shown setting names gets a heading. To prove it, the solver must find each group's first setting, which is an induction (a smallest index). Z3 does not do that induction.

## Shapes tried for the group list, none fully proved

- `.find(...)?.name === s.name` as the first-of-group test, in a `flatMap` and in a `filter`: out of work on membership.
- `.findIndex`: not read by tsverify.
- Comparing objects (`=== s`): not verified.
- A `for` loop with written invariants (helper spec `groupsNamed`). Membership and "each once" are proved. The order invariant (a setting of g before every setting of h) floods the solver: with it assumed, even `out.includes(group)` after a push runs out of work.
- A ghost invariant ("every group has a first setting") on the counting loop: not proved kept.
- Helper functions with their own specs, called per heading: everything else came back bounded.

`noEmptyHeading` runs out of work on the proof query in every shape tried (`names.length > 0 ? [h] : []`, `.filter(g => g.names.length > 0)`, with or without the counts). Its bound is in how the nested `flatMap`s are encoded, not in its law.
