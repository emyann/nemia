/**
 * How the client asks a list for its table (`objects`' `Table`, Kubernetes' server-side printing, fc2e): the `Accept` that asks it
 * (`AS_TABLE`) and the table read back (`tableOf`). The client keeps no printer
 * of a list of its own: the lines are `objects`' `tableLines`, which the api's MCP port prints with too. Pure.
 */
import { METADATA_ACCEPT, TABLE_ACCEPT, type Table } from 'objects';
import { Refused } from '../refused.ts';

/**
 * A list asked for its `Table`, of the read `verb` names: the table, or a refusal where the api answered the list's objects instead, an
 * api older than this client.
 * @param verb The verb the person typed, named in the refusal.
 * @param listed What the api answered the list: its `Table`, or its objects.
 */
export function tableOf<L extends object>(verb: string, listed: L | Table) {
  if ('columnDefinitions' in listed) return listed satisfies Table;
  throw new Refused(
    `the daemon answered nemia ${verb} a list where this nemia asked for its table: it is older than this nemia. Restart it, \`nemia service restart\`, then type \`nemia ${verb}\` again`,
  );
}

/** The `Accept` that asks a list for its `Table`. */
export const AS_TABLE = { accept: TABLE_ACCEPT };

/** The `Accept` that asks one object for its metadata alone, the full object accepted where the endpoint or the api serves no other. */
export const AS_METADATA = { accept: `${METADATA_ACCEPT}, application/json;q=0.9` };
