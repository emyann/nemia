/**
 * Nemia in one factory, a card of its settings: whether she works here (On or Off), a link to her page, and the interim Turn on and Turn
 * off, which keep the role choice (Edit or Admin; a RoleBinding `nemia`). Beneath, what she reads here (NEMIA.md): its first heading, how
 * many items it holds, and a link to read it in place of the cards. A refusal is shown in the api's words.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Reading, ReadingLines, TextLink, PendingButton } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Body, Card, CardContent, Label, Select, SelectItem, Tag, Title } from '@/components/ui/ds';
import type { TurnOnRole } from '../../../contracts/nemia-turn-on.contract.ts';
import { factoryInstructionQuery } from '@/lib/api/factories';
import { bindNemia, nemiaQuery, unbindNemia, type NemiaBinding } from '@/lib/api/nemia';
import { isTurnOnRole, roleLine, roleWord, TURN_ON_ROLES } from '@/lib/nemia';
import { itemsOf, outlineOf } from '@/lib/outline';
import { ink } from '@/lib/meaning';

/** What she reads here: the instruction's first heading, its item count, and where to read it. */
function Reads({ name }: { name: string }) {
  const { data } = useQuery(factoryInstructionQuery(name));
  const words = data?.words ?? null;
  const outline = words === null ? null : outlineOf(words);
  const title = outline?.groups.find((g) => g.title !== null)?.title ?? null;
  const items = outline === null ? 0 : itemsOf(outline).length;
  return (
    <div data-nemia-reads className="flex flex-col gap-1 border-t border-outline-variant pt-3">
      <Label component="span" size="medium" className="text-on-surface-variant">
        Instruction
      </Label>
      <Body component="span" size="medium">
        {words === null ? 'Nothing yet' : (title ?? 'NEMIA.md')}
      </Body>
      {words !== null && (
        <Body component="span" size="small" className="text-on-surface-variant">
          {items} {items === 1 ? 'item' : 'items'}
        </Body>
      )}
      <TextLink to="/factories/$factory/settings" params={{ factory: name }} search={{ open: 'instruction' }} data-nemia-reads-link>
        {words === null ? 'Write it' : 'Read it'}
      </TextLink>
    </div>
  );
}

/**
 * One binding that makes Nemia work here, with Turn off where it is this factory's own, waiting while it is the
 * one `asked` and off while another is.
 */
function BoundRow({ binding: b, asked, onOff }: { binding: NemiaBinding; asked: string | null; onOff: () => void }) {
  return (
    <div data-nemia-binding={b.binding} data-role={b.role} className="flex flex-col gap-1">
      <Body component="span" size="medium" className="flex flex-wrap items-center gap-2">
        {isTurnOnRole(b.role) ? roleLine(b.role) : b.role}
        {b.factory === null && <Tag variant="outlined">Every factory</Tag>}
      </Body>
      {b.factory !== null && (
        <div>
          <PendingButton
            variant="outlined"
            size="xsmall"
            data-nemia-turn-off
            pending={asked === b.binding}
            isDisabled={asked !== null}
            onPress={onOff}
          >
            Turn off
          </PendingButton>
        </div>
      )}
    </div>
  );
}

/** What a factory without Nemia offers: the role to give her, and Turn on. */
function Unbound({
  role,
  onRole,
  pending,
  onOn,
}: {
  role: TurnOnRole;
  onRole: (role: TurnOnRole) => void;
  pending: boolean;
  onOn: () => void;
}) {
  return (
    <div data-nemia-unbound className="flex flex-col gap-2">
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
        <PendingButton variant="outlined" size="xsmall" data-nemia-turn-on pending={pending} onPress={onOn}>
          Turn on
        </PendingButton>
      </div>
      <Body component="span" size="small" className="text-on-surface-variant">
        {roleLine(role)}
      </Body>
    </div>
  );
}

/**
 * The card for the factory `name`, marked `data-nemia-factory-binding`; `reads` is false for the default factory, which keeps no
 * instruction.
 */
export function NemiaCard({ name, reads = true }: { name: string; reads?: boolean }) {
  const queryClient = useQueryClient();
  const { data, error } = useQuery(nemiaQuery);
  const [role, setRole] = useState<TurnOnRole>('edit');
  const changed = { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['nemia'] }) };
  const turnOn = useMutation({ mutationFn: () => bindNemia([{ factory: name, role }]), ...changed });
  const turnOff = useMutation({ mutationFn: (binding: string) => unbindNemia(name, binding), ...changed });
  const here = data?.bindings.filter((b) => b.factory === null || b.factory === name) ?? [];
  const refused = turnOn.error ?? turnOff.error;
  return (
    <Card variant="outlined" data-nemia-factory-binding classNames={{ content: 'gap-3' }}>
      <CardContent
        headline={
          <Title size="medium" component="h2">
            Nemia{' '}
            {data !== undefined && (
              <Tag variant={here.length > 0 ? 'tonal' : 'outlined'} data-nemia-state={here.length > 0 ? 'on' : 'off'}>
                {here.length > 0 ? 'On' : 'Off'}
              </Tag>
            )}
          </Title>
        }
        classNames={{ header: 'mb-0' }}
      />
      {data ? (
        here.length > 0 ? (
          here.map((b) => (
            <BoundRow
              key={`${b.factory ?? 'every'}/${b.binding}`}
              binding={b}
              asked={turnOff.isPending ? turnOff.variables : null}
              onOff={() => turnOff.mutate(b.binding)}
            />
          ))
        ) : (
          <Unbound role={role} onRole={setRole} pending={turnOn.isPending} onOn={() => turnOn.mutate()} />
        )
      ) : error instanceof Error ? (
        <ReadTrouble what="her bindings" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading bindings…">
          <ReadingLines widths={['w-full', 'w-2/3']} />
        </Reading>
      )}
      <Body component="p" size="medium">
        <TextLink to="/nemia">Her page</TextLink>
      </Body>
      {refused && (
        <Body
          component="p"
          size="small"
          role="alert"
          data-nemia-refused
          className={`font-mono break-words whitespace-pre-wrap ${ink.failure}`}
        >
          {refused.message}
        </Body>
      )}
      {reads && <Reads name={name} />}
    </Card>
  );
}
