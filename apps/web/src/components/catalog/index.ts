/**
 * The door of the parts a view's node may be drawn by (objects' `ViewPartProps`): each of the board's components that draws plain
 * data and asks the api and the router nothing, under the one name its part has, and the one that does, `Files`, which reads the text it
 * shows and opens the viewer by the address; and the two a node with no closeout is drawn by, its route and its conditions, which no view
 * names. The registry takes its components here, never from a part's own file, so what the catalog
 * offers is read in one place.
 */
export { CopyId } from '@/components/look';
export { GateBudgetRows as Budgets } from '../gate/GateBudgets';
export { GateChangeRows as Changes } from '../gate/GateChanges';
export { Markdown as Prose } from '../markdown/Markdown';
export { Artifacts as Files } from '../run/Artifacts';
export { Json } from '../step/Outcome';
export { Asks } from './Asks';
export { Conditions } from './Conditions';
export { Count, First } from './Counted';
export { Cut, CUT_AT } from './Cut';
export { Items } from './Items';
export { Questions } from './Questions';
export { RouteTaken } from './RouteTaken';
export { ChangeList, Dash, Figure, Link, List, Parts, Rows, Table, YesNo } from './Values';
