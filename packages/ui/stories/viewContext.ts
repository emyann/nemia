/** What the stories of a view's parts are drawn from: a context of facts a story alters. */
import { readContextOf, type ViewContext, type ViewPlain } from '../src/facts/viewContext.ts';

type Over = {
  state?: ViewContext['state'];
  data?: Partial<ViewPlain['data']>;
  does?: Partial<ViewContext['does']>;
  lends?: ViewContext['lends'];
};

/** A context read only, settled with no approval; what a story gives alters what it reads, what it can do and what it is lent. */
export const contextOf = ({ data = {}, does = {}, state = 'settled', lends }: Over = {}) => {
  const read = readContextOf({ state, data: { run: 'r-1', step: 'design', output: {}, ...data } });
  const writes = Boolean(does.answer ?? does.amounts ?? does.changes ?? does.files);
  return {
    ...read,
    may: { answer: writes, tick: writes },
    does: { ...read.does, ...does },
    lends: lends ?? read.lends,
  } satisfies ViewContext;
};
