/**
 * The door of the parts a view's node may be drawn by (objects' `ViewPartProps`): each of the board's components that draws plain
 * data and asks the api and the router nothing, under the one name its part has, and the one that does, `Files`, which reads the text it
 * shows and opens the viewer by the address. The registry takes its components here, never from a part's own file, so what the catalog
 * offers is read in one place.
 */
export { CopyId } from 'ui/parts';
export { GateBudgetRows as Budgets } from '../gate/GateBudgets';
export { GateChangeRows as Changes } from '../gate/GateChanges';
export { Artifacts as Files } from '../run/Artifacts';
export { Asks } from './Asks';
