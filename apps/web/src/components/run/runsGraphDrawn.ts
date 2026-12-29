import { createContext } from 'react';
import type { PartListed } from '@/lib/runsGraph';
import { CARD_WIDTH, type Drawn } from '@/lib/runsGraphPlaces';

/** What the zoom draws in every place, which a place and the links at it read in the same render, so a link never leaves its shape. */
export const DrawnAs = createContext<Drawn>({ card: false, scale: 1, picked: null, pickedWide: CARD_WIDTH });

/** The parts of an opened fold: still being read, why they could not be, or each in its order. */
export type FoldParts = 'reading' | { readonly trouble: string } | readonly PartListed[];

/** What a person did to the graph, which its places and links are drawn by, and what a press on one does. */
type GraphPresses = {
  /** The ids of what is lit, the rest dim; null where nothing is and all is drawn alike. */
  readonly lit: ReadonlySet<string> | null;
  /** The folds that are open, or on their way. */
  readonly open: ReadonlySet<string>;
  /** The parts of each open fold, by the fold's id. */
  readonly parts: Readonly<Record<string, FoldParts>>;
  /** A press on a run, by its id. */
  readonly onRun: (id: string) => void;
  /** A press on a fold, by its id. */
  readonly onFold: (id: string) => void;
};

/** What is lit and open on the graph around, and what a press does. */
export const Presses = createContext<GraphPresses>({ lit: null, open: new Set(), parts: {}, onRun: () => {}, onFold: () => {} });

/**
 * Whether something on the graph is dim: something is lit, and it is not.
 * @param lit What is lit, null where nothing is.
 * @param ids The run or the parts, or both ends of a link.
 */
export const dimOf = (lit: GraphPresses['lit'], ...ids: string[]) => lit !== null && !ids.every((id) => lit.has(id));
