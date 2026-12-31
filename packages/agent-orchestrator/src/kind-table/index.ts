/** The face of `kind-table/`: the Table of each kind a page of which the api serves, and the columns a client prints, by name. */
export {
  AGENT_COLUMNS,
  FACTORY_COLUMNS,
  MCP_SERVER_COLUMNS,
  SKILL_COLUMNS,
  agentTable,
  factoryTable,
  mcpServerTable,
  proposalTable,
  skillTable,
} from './kind-table.ts';
export {
  eventTable,
  hireTable,
  libraryAddTable,
  scheduleTable,
  secretTable,
  skillUseTable,
  subscriptionTable,
  triggerTable,
  volumeTable,
} from './wiring-table.ts';
export { partialOf } from './table-of.ts';
export { roleBindingTable, roleTable, ungrantedCallTable } from './role-table.ts';
export { userTable } from './user-table.ts';
export { productTable } from './product-table.ts';
export { catalogTable } from './catalog-table.ts';
export { addOnTable, placeTable, programTable, templateTable, workflowTable } from './definition-table.ts';
