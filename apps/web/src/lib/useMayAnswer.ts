/** Whether who looks at the board may answer a step's gate: `mayAnswer`'s word, over the role the gate names and who the api names. */
import { useQuery } from '@tanstack/react-query';
import { standingSubjects } from 'objects';
import { useNow } from 'ui/parts';
import { whoamiQuery } from './api/tokens';
import { mayAnswer } from 'ui/facts/gateOwed';
import type { StepView } from './runView';

/**
 * Whether the viewer may answer the gate of `step`. A viewer the api did not name may, and the api judges it. A
 * holder whose hold has ended by the board's clock may not, though the last read names them.
 * @param step The gated step.
 */
export function useMayAnswer(step: StepView) {
  const now = useNow(30_000);
  const named = step.gate?.role?.holders;
  const holders = named === undefined ? null : standingSubjects(named, now);
  const who = useQuery({ ...whoamiQuery, enabled: holders !== null });
  const me = who.data?.status.userInfo.username ?? null;
  return mayAnswer(me === null && who.isError ? null : holders, me);
}
