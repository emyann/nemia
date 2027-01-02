/**
 * What the Storage page says under its lists of how long finished runs are kept (`retentionLine`, apps/web, src/lib/storage.ts). Each
 * factory has days of its own, and the read says those of the parts it holds alone: a factory with no transcript says none for them. The
 * line gives days only where every factory that says them says the same, and never one factory's days as if they were all's.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The days of one clock: a number, null for never, undefined where nothing of the factory is under it. */
export type ClockDays = number | null | undefined;

/** The days of the three clocks a finished run has. */
export type LineDays = { readonly succeeded: ClockDays; readonly failed: ClockDays; readonly transcripts: ClockDays };

/** What the line says: nothing, the days all keep, or that the factories keep different ones. */
export type RetentionLine =
  | { readonly says: 'Nothing' }
  | { readonly says: 'Days'; readonly days: LineDays }
  | { readonly says: 'Differ' };

/** Whether any clock is said. */
const isSaid = (days: LineDays) => days.succeeded !== undefined || days.failed !== undefined || days.transcripts !== undefined;

/** Whether two factories agree on a clock: one that says nothing of it agrees with any. */
const agree = (a: ClockDays, b: ClockDays) => a === undefined || b === undefined || a === b;

/** Whether two factories agree on the three. */
const agreeOnAll = (a: LineDays, b: LineDays) =>
  agree(a.succeeded, b.succeeded) && agree(a.failed, b.failed) && agree(a.transcripts, b.transcripts);

const retentionLineSpec = spec<(factories: readonly LineDays[]) => RetentionLine>({
  ensures: {
    nothingExactlyWhenNoneIsSaid: {
      description: 'The line is left out exactly where no factory says any days',
      condition: ({ input: [factories], output }) => (output.says === 'Nothing') === !factories.some(isSaid),
    },
    differExactlyWhenTwoDisagree: {
      description: 'The line says the days differ exactly where two factories keep the same thing for different days',
      condition: ({ input: [factories], output }) =>
        (output.says === 'Differ') === factories.some((one) => factories.some((other) => !agreeOnAll(one, other))),
    },
    daysAreEveryFactorys: {
      description: 'Days the line gives are those of every factory that says them',
      condition: ({ input: [factories], output }) =>
        output.says !== 'Days' ||
        factories.every(
          (one) =>
            (one.succeeded === undefined || one.succeeded === output.days.succeeded) &&
            (one.failed === undefined || one.failed === output.days.failed) &&
            (one.transcripts === undefined || one.transcripts === output.days.transcripts),
        ),
    },
    noDaysOfNobody: {
      description: 'The line gives no days no factory says',
      condition: ({ input: [factories], output }) =>
        output.says !== 'Days' ||
        ((output.days.succeeded === undefined || factories.some((one) => one.succeeded === output.days.succeeded)) &&
          (output.days.failed === undefined || factories.some((one) => one.failed === output.days.failed)) &&
          (output.days.transcripts === undefined || factories.some((one) => one.transcripts === output.days.transcripts))),
    },
  },
});

/** `retentionLine`'s type, which src/lib/storage.ts takes. */
export type RetentionLineOf = Implementation<typeof retentionLineSpec>;
