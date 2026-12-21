/**
 * Whether reading a run needs the steps it froze (agent-orchestrator, src/pinned/pinned.ts, `owesFrozenSteps`): a step's record filed
 * before `declared` was kept carries only the digest of its closeout schema (`closeoutHash`), and `keptDeclared` gives it its fields from
 * the frozen steps where that digest has not moved. A record that keeps `declared`, or that carries no digest, takes nothing from them,
 * so a run all of whose records are such is read without its frozen steps (`keptSteps`, src/runs/records.store.ts).
 *
 * Not proved here: that `keptDeclared` leaves a run that owes nothing as it was (its tests), and that the Run door asks this before it
 * reads the frozen steps (the door's test).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A step's record as this question reads it: the digest of its closeout schema and the fields it was filed with, each where kept. */
export type FiledRecord = { readonly closeoutHash?: string; readonly declared?: readonly string[] };

/** Whether `record` was filed before `declared`: a digest and no fields. */
const filedBeforeDeclared = (record: FiledRecord) => record.closeoutHash !== undefined && record.declared === undefined;

const owesFrozenStepsSpec = spec<(records: readonly FiledRecord[]) => boolean>({
  ensures: {
    aRecordFiledBeforeDeclaredOwes: {
      description: 'A run with a step record that carries a closeout digest and no declared fields needs its frozen steps',
      condition: ({ input: [records], output }) => !records.some(filedBeforeDeclared) || output,
    },
    otherwiseNothingIsOwed: {
      description: 'A run every record of which keeps its declared fields, or carries no digest, is read without its frozen steps',
      condition: ({ input: [records], output }) => records.some(filedBeforeDeclared) || !output,
    },
  },
});

/** Whether a run whose step records are `records` needs its frozen steps to be read. */
export type OwesFrozenSteps = Implementation<typeof owesFrozenStepsSpec>;
