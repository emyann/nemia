/** What the Run door's lists are narrowed by, and a run as they answer it by its columns (`run-pages.store.ts`). Pure. */
import type { RunPhase } from '../phase/phase.ts';

/** What a read of runs is narrowed by, every part given held: each is a filter of the `runs` table. */
export type RunWhere = {
  /** Started from this card. */
  readonly card?: string;
  /** Started by this run. */
  readonly parent?: string;
  /** Started from any card. */
  readonly fromCard?: true;
  /** Started from a card, or by another run. */
  readonly inWork?: true;
  /** Not finished, not yet judged, or opened again by a write since. */
  readonly inPlay?: true;
  readonly uncancelled?: true;
  readonly unpruned?: true;
  /** Of these ids. */
  readonly among?: readonly string[];
  /** Observed by the run controller. */
  readonly observed?: true;
  /** Waiting on the person, as the run controller observed it. */
  readonly waiting?: true;
  /** Naming this text in its record or its hold: a coarse net, whose catch the caller reads. */
  readonly naming?: string;
};

/**
 * A run by its row's columns alone: its id, the card it was started from, the run that started it and for which of its steps, when it was
 * made, and the phase the run controller last observed it in, none where it has observed none.
 */
export type RunRef = {
  readonly id: string;
  readonly from?: { readonly inbox: string };
  readonly startedBy?: { readonly run: string; readonly node: string; readonly part?: string };
  readonly createdAt: string;
  readonly phase?: RunPhase;
};
