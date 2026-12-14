# The Template inspector's laws under tsverify 0.9.2: what was measured

Why three laws of `settingsShown` are held by a test (`apps/web/test/template-inspector.test.ts`) and not by the verifier
(`apps/web/contracts/template-inspector.contract.ts`, `settingsTestedSpec`). Measured on 2026-12-12.

At the default `--work` (15,000,000), which is the budget `tools/contracts/prove.ts` runs CI with.

## After this change (`npx tsverify apps/web/src/lib/template-inspector/templateInspector.ts`)

- hiresOf: 6 of 6 laws proved (it was 1 proved, 5 bounded).
- settingsShown: 7 proved, 3 bounded (it was 6 proved, 4 bounded). `ungroupedLast` is newly proved.
  - Still bounded: `changedShowsTheChanged`, `allShowsEvery` and `noEmptyHeading`. Each one ran out of work on the proof query, with no counterexample on arrays of up to 4 elements.

## The one-line spec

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

## Under tsverify 0.10.0 (measured 2026-12-13)

`npx tsverify apps/web/src/lib/template-inspector/templateInspector.ts`, the contract as it is on main, at the default `--work`:

- 0.9.2: 13 of 13 laws proved, 30 s.
- 0.10.0: 5 proved, 8 bounded, 140 s. `settingsShown`'s `eachUnderItsGroup`, `eachHeadingOnce`, `groupsInFirstNamedOrder` and
  `namesInTemplateOrder`, and `hiresOf`'s `everyStepOnce`, `noOtherStep`, `theFactoryDoesIt` and `templateOrderFirst`, each out of
  work after 13 to 20 s, with no counterexample with arrays of up to 4 elements. Under 0.9.2 each took under half a second, but
  `everyStepOnce` (18 s).
- Unchanged by writing either `requires` with `.findIndex` in place of the guarded `.every`, or `firsts` in the code with `.findIndex`.

The laws `settingsTestedSpec` holds, moved into `settingsShownSpec` under 0.10.0: `noEmptyHeading` proved (2.9 s) and
`changedIsCounted` proved (16 ms); `changedShowsTheChanged`, `allShowsEvery` and `atDefaultCounted` bounded (out of work, 16 to 19 s).
