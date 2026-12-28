/** What the stories of a view's parts are drawn from: a context of facts a story alters. */
import type { ViewContext } from '../../src/lib/viewContext';

/** A context read only, settled with no approval; `data` and `does` alter what it reads and what it can do. */
export const contextOf = ({
  data = {},
  does = {},
  state = 'settled',
}: { state?: ViewContext['state']; data?: Partial<ViewContext['data']>; does?: Partial<ViewContext['does']> } = {}) =>
  ({
    state,
    may: { answer: does.answer !== undefined && does.answer !== null, tick: false },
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
      route: null,
      conditions: null,
      ...data,
    },
    does: { answer: null, readAll: null, ...does },
  }) satisfies ViewContext;
