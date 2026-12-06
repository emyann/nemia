import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Select, SelectItem, Tag, Title } from '@/components/ui/ds';
import { Reading, ReadingLines, TextLink } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import type { TurnOnRole } from '../../../contracts/nemia-turn-on.contract.ts';
import { bindNemia, nemiaQuery, unbindNemia } from '../../lib/api/nemia.ts';
import { isTurnOnRole, roleLine, roleWord, TURN_ON_ROLES } from '../../lib/nemia';

/** What a refused write says, in the api's words, under the section. */
function Refusal({ error }: { error: Error | null }) {
  return error ? (
    <Body size="small" data-nemia-refused className="font-mono break-words whitespace-pre-wrap text-failure">
      {error.message}
    </Body>
  ) : null;
}

/** The factory has no binding naming her: the role to give her, and the press that writes it. */
function TurnOn({
  pending,
  role,
  onRole,
  onPress,
}: {
  pending: boolean;
  role: TurnOnRole;
  onRole: (role: TurnOnRole) => void;
  onPress: () => void;
}) {
  return (
    <div data-nemia-unbound className="flex flex-col gap-2">
      <Body size="small" colorRole="on-surface-variant">
        No binding names her here, so she leaves this factory alone.
      </Body>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Her role here"
          value={role}
          onChange={(key) => {
            const picked = String(key);
            if (isTurnOnRole(picked)) onRole(picked);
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
      <div>
        <Button variant="outlined" size="xsmall" data-nemia-turn-on isDisabled={pending} onPress={onPress}>
          Turn her on here
        </Button>
      </div>
    </div>
  );
}

/**
 * Nemia in one factory, a section of that factory's settings: the bindings that name her there, a RoleBinding of the factory or a
 * ClusterRoleBinding of every factory, and the person's two controls. With none she is left alone, and the section turns her on with
 * the role chosen (a RoleBinding `nemia`); a binding of this factory can be taken back, which turns her off. A refusal is shown in
 * the api's words.
 */
export function NemiaFactoryBinding({ name }: { name: string }) {
  const queryClient = useQueryClient();
  const { data, error } = useQuery(nemiaQuery);
  const [role, setRole] = useState<TurnOnRole>('edit');
  const changed = { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['nemia'] }) };
  const turnOn = useMutation({ mutationFn: () => bindNemia([{ factory: name, role }]), ...changed });
  const turnOff = useMutation({ mutationFn: (binding: string) => unbindNemia(name, binding), ...changed });
  const here = data?.bindings.filter((b) => b.factory === null || b.factory === name) ?? [];
  return (
    <section aria-label="Nemia in this factory" data-nemia-factory-binding className="flex flex-col gap-2">
      <Title size="medium" component="h2">
        Nemia in this factory
      </Title>
      <Body size="small" colorRole="on-surface-variant">
        She works where a binding names her. Her rules are on <TextLink to="/nemia">her page</TextLink>.
      </Body>
      {data ? (
        here.length ? (
          here.map((b) => (
            <div
              key={`${b.factory ?? 'every'}/${b.binding}`}
              data-nemia-binding={b.binding}
              data-role={b.role}
              className="flex flex-col gap-1 border px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Body size="medium" component="span" className="font-mono">
                  {b.binding}
                </Body>
                <Tag color="neutral">{isTurnOnRole(b.role) ? roleWord(b.role) : b.role}</Tag>
                {b.factory === null && <Tag variant="outlined">Every factory</Tag>}
                {b.factory !== null && (
                  <Button
                    variant="outlined"
                    size="xsmall"
                    data-nemia-turn-off
                    isDisabled={turnOff.isPending}
                    onPress={() => turnOff.mutate(b.binding)}
                  >
                    Turn her off
                  </Button>
                )}
              </div>
              {isTurnOnRole(b.role) && (
                <Body size="small" colorRole="on-surface-variant">
                  {roleLine(b.role)}
                </Body>
              )}
            </div>
          ))
        ) : (
          <TurnOn pending={turnOn.isPending} role={role} onRole={setRole} onPress={() => turnOn.mutate()} />
        )
      ) : error instanceof Error ? (
        <ReadTrouble what="her bindings" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading her bindings…">
          <ReadingLines widths={['w-full', 'w-2/3']} />
        </Reading>
      )}
      <Refusal error={turnOn.error ?? turnOff.error} />
    </section>
  );
}
