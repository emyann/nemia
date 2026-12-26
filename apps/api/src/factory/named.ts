/**
 * The factory a start or a filing names, where the store has none of that name: its refusal answered with its ways out, which a read of
 * the same factory has none of, since it is no call to make again.
 */
import { filedNames, noFactoryFixes, NotFound, type RefusedCall } from 'agent-orchestrator';
import type { Served } from '../layer.ts';

/**
 * What `read` answers; where it finds no factory of the name given, its refusal with the factories there are to name in `call` made again.
 * @param s The request's services, through which the factories filed are read.
 * @param call The start or the filing refused.
 * @param notDone What the caller did not do, said last.
 * @param read Reads the factory named.
 */
export async function namedFor<A>(s: Pick<Served, 'inRequest'>, call: RefusedCall, notDone: string, read: () => Promise<A>) {
  try {
    return await read();
  } catch (err) {
    if (!(err instanceof NotFound) || err.details?.kind !== 'Factory') throw err;
    throw new NotFound({
      message: err.message.replace(/Nothing was read\.$/, notDone),
      details: { ...err.details, remedies: noFactoryFixes(call, await s.inRequest(filedNames())) },
    });
  }
}
