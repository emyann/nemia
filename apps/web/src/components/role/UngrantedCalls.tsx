import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Stats } from 'objects';
import { Button, Cell, Column, Row, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CutFrame, FRAMED_ROW, FRAMED_TABLE, TableAtCut, TextLink } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { ACCESS_KEY, addRuleTo, createGrant } from '@/lib/api/roles';
import {
  grantOfferOf,
  grantsOf,
  placesOf,
  roleKey,
  ungrantedCallOf,
  type GrantOffer,
  type HeldBinding,
  type HeldRole,
  type RoleAt,
  type UngrantedCall,
} from '@/lib/roles';
import { subjectWords } from './RoleBindings';

/** A column's heading, in the look's small caps. */
const HEAD = 'text-label-small uppercase';

/** One row of the calls no role granted. */
type CallRow = Stats['ungranted'][number];

/** The offer of a new role and its binding. */
type Create = Extract<GrantOffer, { kind: 'create' }>;

/** What a press writes, for the call it grants: the rule added to the role `to`, or a new role and its binding. */
type Press = { call: UngrantedCall; to: RoleAt } | { call: UngrantedCall; create: Create };

/** Who made a call, in words: `agent critic`, or `step build.review` where it was made in a run's step. */
const whoOf = (row: CallRow) => `${row.subject.kind.toLowerCase()} ${row.subject.name}`;

/** Where a call ran, in words: its factory, workflow and step, a dash where it ran in none. */
const whereOf = (row: CallRow) => {
  const parts = [row.factory, row.workflow === null ? null : `${row.workflow}${row.step === null ? '' : `.${row.step}`}`].filter((p) => p !== null);
  return parts.length === 0 ? '—' : parts.join(' · ');
};

/** The call in words, `list runs`, with the sub-resource it reached. */
const callWords = (row: CallRow) =>
  `${row.request.verb} ${row.request.resource}${row.request.subresource === null ? '' : `/${row.request.subresource}`}`;

/** What a new role and binding are written as, and where they reach, said before the press. */
const createWords = (offer: Create) =>
  offer.role.namespace === null
    ? `Writes the ClusterRole and ClusterRoleBinding ${offer.role.name}, store-wide: it grants the call in every factory, to ${subjectWords(offer.subject)}.`
    : `Writes the Role and RoleBinding ${offer.role.name} in ${offer.role.namespace}, to ${subjectWords(offer.subject)}.`;

/**
 * The calls no role granted in a table framed by the look's cut, one row each: who made the call, where it ran, the call, its command word,
 * how many times it was recorded, and what it offers (`grantOfferOf`): that a role already grants it; the roles the person wrote that it may
 * be added to; a new role and binding; or that the name is taken. A press is a write of the person's own, the rule added to a role or a role
 * and a binding written; once answered, the roles and bindings are read again. A write the api refuses is said in its words. At the store's
 * level a call that reached a factory leads to that factory's page, which reads that factory's roles, and offers nothing.
 * @param rows The stats' rows of the calls no role granted.
 * @param roles Every role read: the factory's own and the ClusterRoles.
 * @param bindings Every binding read.
 * @param atStore Whether the page is the store's, where a call that reached a factory is offered on that factory's page.
 */
export function UngrantedCalls({
  rows,
  roles,
  bindings,
  atStore,
}: {
  rows: readonly CallRow[];
  roles: readonly HeldRole[];
  bindings: readonly HeldBinding[];
  atStore: boolean;
}) {
  const queryClient = useQueryClient();
  const grants = grantsOf(roles, bindings);
  const places = placesOf(roles, bindings);
  const press = useMutation({
    mutationFn: (next: Press) => ('to' in next ? addRuleTo(roles, next.to, next.call) : createGrant(next.create, next.call)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ACCESS_KEY }),
  });
  if (rows.length === 0)
    return (
      <p data-ungranted-none className="text-body-medium text-on-surface-variant">
        No call has been refused for want of a role.
      </p>
    );
  return (
    <div className="flex flex-col gap-4">
      <CutFrame size={24}>
        <TableAtCut data-table-box>
          <Table aria-label="Calls no role granted" density="dense" className={cn('min-w-[880px] table-fixed', FRAMED_TABLE)}>
            <TableHeader>
              <Column id="who" isRowHeader className={cn(HEAD, 'w-40')}>
                Who
              </Column>
              <Column id="where" className={cn(HEAD, 'w-44')}>
                Where
              </Column>
              <Column id="call" className={cn(HEAD, 'w-48')}>
                Call
              </Column>
              <Column id="count" className={cn(HEAD, 'w-20')}>
                Times
              </Column>
              <Column id="offer" className={HEAD}>
                Rule to add
              </Column>
            </TableHeader>
            <TableBody>
              {rows.map((row, at) => {
                const call = ungrantedCallOf(row);
                const reachedFactory = atStore && row.request.factory !== null;
                const offer = reachedFactory ? undefined : grantOfferOf(call, grants, places);
                return (
                  <Row key={at} id={String(at)} data-ungranted={callWords(row)} data-offer={offer?.kind ?? 'elsewhere'} className={FRAMED_ROW}>
                    <Cell data-ungranted-who className="font-mono text-body-small break-all">
                      {whoOf(row)}
                    </Cell>
                    <Cell data-ungranted-where className="text-body-small break-all">
                      {whereOf(row)}
                    </Cell>
                    <Cell className="text-body-medium">
                      <span data-ungranted-call className="font-mono">
                        {callWords(row)}
                      </span>
                      {row.request.command === null ? null : (
                        <span data-ungranted-command className="font-mono text-on-surface-variant">
                          {' '}
                          · {row.request.command}
                        </span>
                      )}
                    </Cell>
                    <Cell data-ungranted-count className="font-mono text-body-medium">
                      {row.count}
                    </Cell>
                    <Cell className="text-body-small">
                      {offer === undefined ? (
                        <TextLink to="/factories/$factory/roles" params={{ factory: row.request.factory ?? '' }}>
                          Offered on {row.request.factory}'s roles
                        </TextLink>
                      ) : (
                        <Offer
                          offer={offer}
                          call={call}
                          busy={press.isPending}
                          onPress={(next) => {
                            press.reset();
                            press.mutate(next);
                          }}
                        />
                      )}
                    </Cell>
                  </Row>
                );
              })}
            </TableBody>
          </Table>
        </TableAtCut>
      </CutFrame>
      {press.isError && <Refusal error={press.error} not="Not granted" />}
    </div>
  );
}

/** What a row offers, said and pressed: the role that grants it, the roles to add it to, the new role, or the name in the way. */
function Offer({ offer, call, busy, onPress }: { offer: GrantOffer; call: UngrantedCall; busy: boolean; onPress: (press: Press) => void }) {
  if (offer.kind === 'granted')
    return (
      <span data-offer-granted>
        Granted by <span className="font-mono">{offer.role.name}</span>
      </span>
    );
  if (offer.kind === 'taken')
    return (
      <span data-offer-taken>
        A role or binding named <span className="font-mono">{offer.name}</span> is already written: add the rule to it, or rename it.
      </span>
    );
  if (offer.kind === 'add')
    return (
      <div className="flex flex-wrap gap-2">
        {offer.roles.map((to) => (
          <Button
            key={roleKey(to)}
            variant="outlined"
            size="xsmall"
            data-offer-add={to.name}
            isDisabled={busy}
            onPress={() => onPress({ call, to })}
          >
            Add to {to.name}
          </Button>
        ))}
      </div>
    );
  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="outlined" size="xsmall" data-offer-create isDisabled={busy} onPress={() => onPress({ call, create: offer })}>
        Grant in a new role
      </Button>
      <span data-offer-words className="text-on-surface-variant">
        {createWords(offer)}
      </span>
    </div>
  );
}
