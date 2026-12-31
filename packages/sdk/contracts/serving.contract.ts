/**
 * Which factories a shared program starts to serve and which it stops serving (@nemia/sdk, src/serving.ts, `servingDue`), from those
 * Nemia names now and those it is at work for. One it left and that is ending its hooks is at work until the last has ended, so a factory
 * named again meanwhile waits for that end and is then started afresh: never served twice at once. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A factory the program is at work for: served, or left and ending its hooks. */
export type AtWork = { readonly factory: string; readonly leaving: boolean };

/** What is due: the factories to start serving, and those to leave. */
export type ServingDue = { readonly start: readonly string[]; readonly leave: readonly string[] };

/** Whether the program is at work for `factory`, served or leaving. */
const isAtWork = (atWork: readonly AtWork[], factory: string) => atWork.some((one) => one.factory === factory);

/** Whether the program serves `factory` and was not told to leave it. */
const isServed = (atWork: readonly AtWork[], factory: string) => atWork.some((one) => one.factory === factory && !one.leaving);

const servingDueSpec = spec<(named: readonly string[], atWork: readonly AtWork[]) => ServingDue>({
  /** Nemia names each factory once, and the program is at work for each once. */
  requires: ({ input: [named, atWork] }) =>
    named.every((a, i) => named.every((b, j) => i === j || a !== b)) &&
    atWork.every((a, i) => atWork.every((b, j) => i === j || a.factory !== b.factory)),
  ensures: {
    startsWhatIsNamedAndNotAtWork: {
      description: 'A factory is started exactly when it is named and the program is not at work for it, one still ending included',
      condition: ({ input: [named, atWork], output }) =>
        output.start.every((f) => named.includes(f) && !isAtWork(atWork, f)) &&
        named.every((f) => isAtWork(atWork, f) || output.start.includes(f)),
    },
    leavesWhatIsNamedNoMore: {
      description: 'A factory is left exactly when it is served and named no more: the others are not disturbed',
      condition: ({ input: [named, atWork], output }) =>
        output.leave.every((f) => isServed(atWork, f) && !named.includes(f)) &&
        atWork.every((one) => one.leaving || named.includes(one.factory) || output.leave.includes(one.factory)),
    },
  },
});

/** `servingDue`'s type, which `src/serving.ts` takes. */
export type ServingDueOf = Implementation<typeof servingDueSpec>;
