/** The face of `keyspace/`: what a watch from a revision is told of the store's head, and which rows of a table a write moves. */
export { tableKeyOf, tableRowOf } from './keyspace.ts';
export { rowsMoved, type KeptRow } from './rows-moved.ts';
export type { AccessTable, DocTable, TableName } from './keyspace.ts';
