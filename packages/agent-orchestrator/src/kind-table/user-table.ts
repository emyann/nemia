/**
 * A page of users as a table (`userTable`), Kubernetes' server-side printing of a list (objects' `Table`): the columns `nemia get users`
 * prints, a row per user of the page in its order. Pure.
 */
import type { ObjectMeta, Table, TableColumnDefinition, UserStatus } from 'objects';
import { column, tableOf } from './table-of.ts';

/** The columns of a user's row, in the order its cells are. */
const USER_COLUMNS: readonly TableColumnDefinition[] = [
  column('Name', "The user's name.", 0),
  column('Tokens', 'How many standing tokens sign the user in.', 0, 'integer'),
  column('Roles', 'The roles bound to the user, as kind/name, a Role with its factory.', 0),
  column('Token names', 'The names of the standing tokens that sign the user in.', 1),
  column('Created', 'When the first of its tokens was minted.', 0),
];

/**
 * `list` as a table: `USER_COLUMNS`, and a row per user of the page.
 * @param list The page of users, as the list answers it.
 */
export const userTable = <Item extends { readonly metadata: ObjectMeta; readonly status: UserStatus }>(list: {
  readonly metadata: { readonly continue?: string; readonly resourceVersion?: string };
  readonly items: readonly Item[];
}) =>
  tableOf(list, USER_COLUMNS, ({ metadata, status }: Item) => [
    metadata.name,
    status.tokens.length,
    status.roles
      .map((role) => (role.namespace === undefined ? `${role.kind}/${role.name}` : `${role.kind}/${role.namespace}/${role.name}`))
      .join(', '),
    status.tokens.map((token) => token.name).join(', '),
    metadata.creationTimestamp,
  ]) satisfies Table;
