/** The board's one tick of a thing to do a step asks around its gate, at the gate and on the step's page after its approval. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { tickAsk } from './api/asks.ts';
import { useRunNamespace } from './runNamespace';
import { runsMoved } from './runWrites';

/** The thing to do a tick is of: its run, its step, the try the step is on, and its name among the step's asks. */
export type Ticked = { run: string; step: string; try: number; ask: string };

/**
 * A thing to do said done, or open again, through the api (`tickAsk`), apart from the approval. It is on its way until the run is read
 * again (`runsMoved`), so what was pressed shows until the api's own word does; a press made meanwhile is sent after it (`scope`).
 * @param ticked The thing to do.
 */
export function useTick(ticked: Ticked) {
  const queryClient = useQueryClient();
  const namespaceNow = useRunNamespace(ticked.run);
  return useMutation({
    scope: { id: `tick/${ticked.run}/${ticked.step}/${ticked.ask}` },
    mutationFn: (done: boolean) => namespaceNow().then((ns) => tickAsk(ns, ticked.run, ticked.step, ticked.ask, { try: ticked.try, done })),
    onSuccess: () => runsMoved(queryClient, ticked.run),
  });
}
