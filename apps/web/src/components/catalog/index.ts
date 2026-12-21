/**
 * The door of the parts a view may name (`lib/closeoutView.ts`, `VIEW_PARTS`): each of the board's components that draws plain data
 * and asks the api and the router nothing, under the one name its concept has. A view's registry takes its components here, never
 * from a part's own file, so what a catalog may offer is read in one place.
 */
export { StatTile as Stat, CutFrame as Frame, CopyId, DiffCount, SplitBar, CompareBars, CutTag, ObjectChip } from '@/components/look';
export { ConversationBand as Notice } from '../conversation/ConversationBand';
export { ChangeList, Figure, Parts, YesNo } from '../field/widgets/FieldWidgetView';
export { GateBudgetRows as Budgets } from '../gate/GateBudgets';
export { GateChangeRows as Changes } from '../gate/GateChanges';
export { QuestionsRead as Questions } from '../gate/QuestionsRead';
export { Json } from '../step/Outcome';
export { Markdown as Prose } from '../markdown/Markdown';
export { Dash, List, Rows, Table } from './Table';
