/**
 * The calls a session was refused, those judged apart from those nobody judged (agent-orchestrator, src/keys/denied-apart.ts,
 * `deniedApart`), by what the runtime recorded on each (`DeniedCall.unchecked`). Every reader of a denial splits by it alike: a rule
 * is offered, a finding counted and a call worded `denied` for a judged one alone, since a rule would allow nothing the fence refused
 * where the call only lacked its safety check; the others read `not checked`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { DeniedCall } from './denials-measured.contract.ts';

/** The calls refused: those a rule, a mode or a check judged (`denied`), and those no check judged (`unchecked`). */
export type DeniedSplit = { readonly denied: readonly DeniedCall[]; readonly unchecked: readonly DeniedCall[] };

/** Whether nobody judged the call: its record says why. */
const isUnchecked = (call: DeniedCall) => call.unchecked !== undefined;

const deniedApartSpec = spec<(calls: readonly DeniedCall[]) => DeniedSplit>({
  ensures: {
    deniedWereJudged: {
      description: 'No call nobody judged is among the denied, so none is offered a rule',
      condition: ({ output }) => !output.denied.some(isUnchecked),
    },
    uncheckedWereNot: {
      description: 'Every call among the unchecked says why nobody judged it',
      condition: ({ output }) => output.unchecked.every(isUnchecked),
    },
    everyJudgedIsDenied: {
      description: 'Every judged call is among the denied, one per call, a call refused twice being two',
      condition: ({ input: [calls], output }) => output.denied.length === calls.filter((call) => !isUnchecked(call)).length,
    },
    everyUncheckedIsSaid: {
      description: 'Every call nobody judged is among the unchecked, one per call, so none goes unsaid',
      condition: ({ input: [calls], output }) => output.unchecked.length === calls.filter(isUnchecked).length,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type DeniedApart = Implementation<typeof deniedApartSpec>;
