/**
 * A closeout's view as the board reads it: the nodes the api serves with a closeout (`closeout.view`, objects' `CloseoutView`),
 * each a part of the catalog with its props, checked behind the api, a prop its field fills bound to the closeout's `output`, so the
 * board reads the value there and never to decide how a node looks.
 */
import type { ViewElement, ViewSource } from 'objects';
import type { Frozen } from './frozen';
import type { StepView } from './runView';

/** A step's gate as the api serves it. */
type Gate = NonNullable<StepView['gate']>;

/** The changes a gate lists as it judged them, each definition with its diff. */
export type ViewChanges = Frozen<NonNullable<Gate['changes']>>;

/** The budgets a gate holds. */
export type ViewBudgets = Frozen<NonNullable<Gate['budgets']>>;

/** What a step asks of the person around its gate, each ask with its state. */
export type ViewAsks = Frozen<NonNullable<StepView['stepAsks']>>;

/** The name of a part of the catalog. */
export type ViewPart = ViewElement['type'];

/** A view: its nodes by key, under a root. */
export type View = { root: string; elements: Readonly<Record<string, Frozen<ViewElement>>> };

/** A view as it is served, with who wrote it. */
export type ServedView = View & { source: ViewSource };
