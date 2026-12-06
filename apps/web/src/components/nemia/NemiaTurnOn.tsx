import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Checkbox, Select, SelectItem, Title } from '@/components/ui/ds';
import type { TurnOnBinding, TurnOnRole } from '../../../contracts/nemia-turn-on.contract.ts';
import { bindNemia } from '../../lib/api/nemia.ts';
import { factoryNamesQuery } from '../../lib/api/factories';
import { storeQuery } from '../../lib/api/store';
import { isTurnOnRole, nemiaTurnOn, roleLine, roleWord, TURN_ON_ROLES } from '../../lib/nemia';

/** The checkboxes of the factories she may be turned on in, a note while the store has none. */
function FactoryChoices({ chosen, onChange }: { chosen: string[]; onChange: (chosen: string[]) => void }) {
  const { data: factories } = useQuery(factoryNamesQuery);
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1" role="group" aria-label="Factories to turn her on in">
      {factories?.length ? (
        factories.map((name) => (
          <Checkbox
            key={name}
            value={name}
            data-nemia-factory-choice={name}
            isSelected={chosen.includes(name)}
            onChange={(checked) => onChange(checked ? [...chosen, name] : chosen.filter((each) => each !== name))}
          >
            {name}
          </Checkbox>
        ))
      ) : (
        <Body size="small" colorRole="on-surface-variant">
          No factory yet: make one first.
        </Body>
      )}
    </div>
  );
}

/**
 * Nemia off, the store's own agent: no binding names her. Choose the factories she works in and the role she holds there, and Turn Nemia on
 * writes a RoleBinding `nemia` in each (`nemiaTurnOn`); with none chosen the button is off and says to choose one. Beside it, the line that
 * does the same from the command line, as the api answers it. A refusal is shown in the api's words.
 */
export function NemiaTurnOn() {
  const queryClient = useQueryClient();
  const { data: store } = useQuery(storeQuery);
  const [chosen, setChosen] = useState<string[]>([]);
  const [role, setRole] = useState<TurnOnRole>('edit');
  const plan = nemiaTurnOn(chosen, role);
  const turnOn = useMutation({
    mutationFn: (bindings: readonly TurnOnBinding[]) => bindNemia(bindings),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['nemia'] }),
  });
  return (
    <div data-nemia-off className="flex flex-col gap-2 border px-3 py-3">
      <Title size="small" component="h2">
        Nemia is off
      </Title>
      <Body size="medium">
        Bind her in the factories she should work in: she keeps a session of her own that asks you what waits on you.
      </Body>
      <FactoryChoices chosen={chosen} onChange={setChosen} />
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Her role"
          value={role}
          onChange={(key) => {
            const picked = String(key);
            if (isTurnOnRole(picked)) setRole(picked);
          }}
          data-nemia-role
          className="w-40"
        >
          {TURN_ON_ROLES.map((each) => (
            <SelectItem key={each} id={each} label={roleWord(each)} />
          ))}
        </Select>
        <Body size="small" colorRole="on-surface-variant">
          {roleLine(role)}
        </Body>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outlined"
          size="xsmall"
          data-nemia-turn-on
          isDisabled={turnOn.isPending || plan.kind === 'none-chosen'}
          onPress={() => plan.kind === 'write' && turnOn.mutate(plan.bindings)}
        >
          Turn Nemia on
        </Button>
        {plan.kind === 'none-chosen' && (
          <Body size="small" component="span" colorRole="on-surface-variant" data-nemia-choose>
            Choose a factory first.
          </Body>
        )}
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
