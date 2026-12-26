/** What the stories of a view's parts are drawn from: the run's facts a closeout's view reads, and a context of facts a story alters. */
import type { ViewContext, ViewRun } from '../../src/lib/viewContext';

/** A run at rest, named `id`, of which nothing waits on the person. */
export const atRestRun = (id = 'r-1') => ({ id, cancelledAt: null, waitingOnYou: [] }) satisfies ViewRun;

/** A context read only, settled with no approval; `data` and `does` alter what it reads and what it can do. */
export const contextOf = ({
  data = {},
  does = {},
  state = 'settled',
}: { state?: ViewContext['state']; data?: Partial<ViewContext['data']>; does?: Partial<ViewContext['does']> } = {}) =>
  ({
    state,
    may: { answer: does.answer !== undefined && does.answer !== null },
    data: {
      run: 'r-1',
      step: 'design',
      output: {},
      questions: () => null,
      draft: {},
      given: null,
      budgets: null,
      changes: null,
      asks: null,
      files: [],
      ...data,
    },
    does: { answer: null, readAll: null, ...does },
  }) satisfies ViewContext;
