/**
 * What a workflow's steps table says of a step under its name (`stepTags`, src/lib/stepTags.ts), read from the step's own keys and
 * the graph's route edges into it, so no sentence is drawn that the workflow's files cannot produce: that it waits for a person's approval
 * (`gate`), the routes a condition answers (`routes`), the routes of a condition that start it (`onlyOn`), the step it loops back to and
 * its rounds (`loop`, `rounds`), the conditions a wait waits on (`waitsFor`), and the list it runs once for each item of (`forEach`).
 * Each tag is said once, in that order; a step that sets none of them and that no route leads to says nothing.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What the table reads of a step: its keys, each null where the step leaves it unset, as a workflow's status resolves them, and `onlyOn`,
 * no key of the step but the routes that lead to it in the workflow's graph, empty where none does.
 */
export type StepTagKeys = {
  readonly gate: true | null;
  readonly routes: readonly string[] | null;
  readonly onlyOn: readonly string[];
  readonly loop: string | null;
  readonly rounds: number | null;
  readonly waitsFor: readonly string[] | null;
  readonly forEach: string | null;
};

/** One thing the table says of a step: each kind one of `StepTagKeys`, carrying what it holds. */
export type StepTag =
  | { readonly kind: 'gate' }
  | { readonly kind: 'routes'; readonly routes: readonly string[] }
  | { readonly kind: 'only'; readonly routes: readonly string[] }
  | { readonly kind: 'loop'; readonly to: string; readonly rounds: number | null }
  | { readonly kind: 'waits'; readonly on: readonly string[] }
  | { readonly kind: 'each'; readonly of: string };

/** Where a kind of tag stands in the order they are read in: gate, routes, only, loop, waits, each. */
const rank = (kind: StepTag['kind']) =>
  kind === 'gate' ? 0 : kind === 'routes' ? 1 : kind === 'only' ? 2 : kind === 'loop' ? 3 : kind === 'waits' ? 4 : 5;

/** Whether two lists of names hold the same names in the same order. */
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((name, i) => name === b.at(i));

/** Whether a list key is set: given, and naming at least one. */
const listed = (list: readonly string[] | null) => list !== null && list.length > 0;

const stepTagsSpec = spec<(keys: StepTagKeys) => readonly StepTag[]>({
  ensures: {
    gateExactlyWhereSet: {
      description: 'A step says it waits for your approval exactly where its file sets gate',
      condition: ({ input: [keys], output }) => output.some((tag) => tag.kind === 'gate') === (keys.gate === true),
    },
    routesExactlyWhereListed: {
      description: 'A condition says the routes it may answer exactly where it lists some, and says them as listed',
      condition: ({ input: [keys], output }) => {
        const tag = output.find((one) => one.kind === 'routes');
        return listed(keys.routes) ? tag?.kind === 'routes' && same(tag.routes, keys.routes ?? []) : tag === undefined;
      },
    },
    onlyExactlyWhereRouted: {
      description: 'A step says the routes it runs only on exactly where a route leads to it, and says each as given',
      condition: ({ input: [keys], output }) => {
        const tag = output.find((one) => one.kind === 'only');
        return listed(keys.onlyOn) ? tag?.kind === 'only' && same(tag.routes, keys.onlyOn) : tag === undefined;
      },
    },
    loopExactlyWhereSet: {
      description: 'A step says the step it goes back to, and its rounds as written, exactly where its file sets loop',
      condition: ({ input: [keys], output }) => {
        const tag = output.find((one) => one.kind === 'loop');
        return keys.loop !== null
          ? tag?.kind === 'loop' &&
              tag.to === keys.loop &&
              (tag.rounds === keys.rounds || (Number.isNaN(tag.rounds) && Number.isNaN(keys.rounds)))
          : tag === undefined;
      },
    },
    waitsExactlyWhereListed: {
      description: 'A wait says the conditions it waits on exactly where it lists some, and says them as listed',
      condition: ({ input: [keys], output }) => {
        const tag = output.find((one) => one.kind === 'waits');
        return listed(keys.waitsFor) ? tag?.kind === 'waits' && same(tag.on, keys.waitsFor ?? []) : tag === undefined;
      },
    },
    eachExactlyWhereSet: {
      description: 'A step says the list it runs once for each item of exactly where its file sets forEach, as written',
      condition: ({ input: [keys], output }) => {
        const tag = output.find((one) => one.kind === 'each');
        return keys.forEach !== null ? tag?.kind === 'each' && tag.of === keys.forEach : tag === undefined;
      },
    },
    eachKindOnceInReadingOrder: {
      description: 'Each tag is said once, gate first, then routes, only, loop, waits and each',
      condition: ({ output }) => output.every((tag, i) => i === 0 || rank(output.at(i - 1)?.kind ?? 'gate') < rank(tag.kind)),
    },
  },
});

/** `stepTags`' type, which src/lib/stepTags.ts takes. */
export type StepTagsOf = Implementation<typeof stepTagsSpec>;
