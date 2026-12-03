import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Title } from '@/components/ui/ds';
import { levelQuery, putLevel } from '../../lib/api/nemia.ts';
import { storeQuery } from '../../lib/api/store';

/**
 * Nemia off, the store's own agent: a button that sets her level to Semi-auto, one approval, beside the line that does the same from the
 * command line, as the api answers it. A refusal is shown in the api's words.
 */
export function NemiaTurnOn() {
  const queryClient = useQueryClient();
  const { data: store } = useQuery(storeQuery);
  const turnOn = useMutation({
    mutationFn: () => putLevel({ level: 'semi-auto' }),
    onSuccess: (now) => {
      queryClient.setQueryData(levelQuery.queryKey, now);
      void queryClient.invalidateQueries({ queryKey: levelQuery.queryKey, exact: true });
    },
  });
  return (
    <div data-nemia-off className="flex flex-col gap-2 rounded-lg border px-3 py-3">
      <Title size="small" component="h2">
        Nemia is off
      </Title>
      <Body size="medium">Let her keep a session of her own that asks you what waits on you.</Body>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outlined" size="xsmall" data-nemia-turn-on isDisabled={turnOn.isPending} onPress={() => turnOn.mutate()}>
          Turn Nemia on
        </Button>
        {store?.turnOnNemia != null && (
          <Body size="small" component="span" colorRole="on-surface-variant">
            or <code className="font-mono">{store.turnOnNemia}</code>
          </Body>
        )}
      </div>
      {turnOn.error && (
        <Body size="small" data-nemia-refused className="font-mono break-words whitespace-pre-wrap text-failure">
          {turnOn.error.message}
        </Body>
      )}
    </div>
  );
}
