import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UngrantedRow } from 'objects';
import { Body, Cell, Column, Label, Row, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CutFrame, FRAMED_ROW, FRAMED_TABLE, PendingButton, TableAtCut, TextLink } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { ACCESS_KEY, addRuleTo, createGrant } from '@/lib/api/roles';
import {
  grantOfferFor,
  grantsOf,
  placesOf,
  roleKey,
  ungrantedCallOf,
  type HeldGrant,
  type GrantOffer,
  type HeldBinding,
  type HeldRole,
  type Place,
  type RoleAt,
  type UngrantedCall,
} from '@/lib/roles';
import { subjectWords } from './RoleBindings';

/** A column's heading, in the look's small caps. */
const HEAD = 'uppercase';

/** One row of the calls no role granted. */
type CallRow = UngrantedRow;

/** The offer of a new role and its binding. */
type Create = Extract<GrantOffer, { kind: 'create' }>;

/**
 * What a press writes, for the call it grants: the rule added to the role `to`, or a new role and its binding. `button` names the button
 * pressed, since a call and an offer are made anew at each drawing.
 */
type Press = { button: string } & ({ call: UngrantedCall; to: RoleAt } | { call: UngrantedCall; create: Create });

/** Who made a call, in words: `agent critic`, `step build.review` where it was made in a run's step. */
const whoOf = (row: CallRow) => `${row.subject.kind.toLowerCase()} ${row.subject.name}`;

/** Where a call ran, in words: its factory, then its workflow and step, a dash where it ran in none. */
const whereOf = (row: CallRow) => {
  const run = row.workflow === null ? null : `${row.workflow}${row.step === null ? '' : `.${row.step}`}`;
  const parts = [row.factory, run].filter((part) => part !== null);
  return parts.length === 0 ? '—' : parts.join(' · ');
};

/** The call in words, `list runs`, with the sub-resource it reached. */
const callWords = (row: CallRow) =>
  `${row.request.verb} ${row.request.resource}${row.request.subresource === null ? '' : `/${row.request.subresource}`}`;

/** What a new role and binding are written as, and where they reach, said before the press. */
const createWords = (offer: Create) =>
  offer.role.namespace === null
    ? `Writes ${offer.role.name} for ${subjectWords(offer.subject)}, in every factory.`
    : `Writes ${offer.role.name} for ${subjectWords(offer.subject)}, in ${offer.role.namespace}.`;

/** A row's own key: its call, who made it and where. */
const rowIdOf = (row: CallRow) =>
  `${whoOf(row)}/${whereOf(row)}/${callWords(row)}/${row.request.factory ?? ''}/${row.request.command ?? ''}`;

/**
 * What a row offers, said and pressed: the role that grants it, the roles to add it to, the new role, or the name in the way. While a
 * press is out its button (`pressed`) waits, and the others are off.
 */
function Offer({
  offer,
  row,
  pressed,
  onPress,
}: {
  offer: GrantOffer;
  row: CallRow;
  pressed: string | null;
  onPress: (press: Press) => void;
}) {
  const call = ungrantedCallOf(row);
  const buttonOf = (does: string) => `${rowIdOf(row)}/${does}`;
  if (offer.kind === 'granted')
    return (
      <span data-offer-granted>
        Granted by <span className="font-mono">{offer.role.name}</span>
      </span>
    );
  if (offer.kind === 'taken')
    return (
      <span data-offer-taken>
        <span className="font-mono">{offer.name}</span> exists. Add the rule to it, or rename it.
      </span>
    );
  if (offer.kind === 'add')
    return (
      <div className="flex flex-wrap gap-2">
        {[...new Map(offer.roles.map((to) => [roleKey(to), to])).values()].map((to) => (
          <PendingButton
            key={roleKey(to)}
            variant="outlined"
            size="xsmall"
            data-offer-add={to.name}
            pending={pressed === buttonOf(roleKey(to))}
            isDisabled={pressed !== null}
            onPress={() => onPress({ button: buttonOf(roleKey(to)), call, to })}
          >
            Add to {to.name}
          </PendingButton>
        ))}
      </div>
    );
  return (
    <div className="flex flex-col items-start gap-1">
      <PendingButton
        variant="outlined"
        size="xsmall"
        data-offer-create
        pending={pressed === buttonOf('create')}
        isDisabled={pressed !== null}
        onPress={() => onPress({ button: buttonOf('create'), call, create: offer })}
      >
        New role
      </PendingButton>
      <span data-offer-words className="text-on-surface-variant">
        {createWords(offer)}
      </span>
    </div>
  );
}

/** One row of a call: who, where, the call and its command word, how many times, and its offer, or the factory's page that offers it. */
function CallLine({
  row,
  offer,
  pressed,
  onPress,
}: {
  row: CallRow;
  offer: GrantOffer | undefined;
  pressed: string | null;
  onPress: (press: Press) => void;
}) {
  return (
    <Row id={rowIdOf(row)} data-ungranted={callWords(row)} data-offer={offer?.kind ?? 'elsewhere'} className={FRAMED_ROW}>
      <Cell data-ungranted-who>
        <Body size="small" component="span" className="font-mono break-all">
          {whoOf(row)}
        </Body>
      </Cell>
      <Cell data-ungranted-where>
        <Body size="small" component="span" className="break-all">
          {whereOf(row)}
        </Body>
      </Cell>
      <Cell>
        <Body size="medium" component="span">
          <span data-ungranted-call className="font-mono">
            {callWords(row)}
          </span>
          {row.request.command === null ? null : (
            <span data-ungranted-command className="font-mono text-on-surface-variant">
              {' '}
              · {row.request.command}
            </span>
          )}
        </Body>
      </Cell>
      <Cell data-ungranted-count>
        <Body size="medium" component="span" className="font-mono">
          {row.count}
        </Body>
      </Cell>
      <Cell>
        <Body size="small" component="div">
          {offer === undefined ? (
            <TextLink to="/factories/$factory/roles" params={{ factory: row.request.factory ?? '' }}>
              {row.request.factory}'s roles
            </TextLink>
          ) : (
            <Offer offer={offer} row={row} pressed={pressed} onPress={onPress} />
          )}
        </Body>
      </Cell>
    </Row>
  );
}

/** The table's head. */
function CallsHead() {
  return (
    <TableHeader>
      <Column id="who" isRowHeader className={cn(HEAD, 'w-40')}>
        <Label size="small" component="span">
          Who
        </Label>
      </Column>
      <Column id="where" className={cn(HEAD, 'w-44')}>
        <Label size="small" component="span">
          Where
        </Label>
      </Column>
      <Column id="call" className={cn(HEAD, 'w-48')}>
        <Label size="small" component="span">
          Call
        </Label>
      </Column>
      <Column id="count" className={cn(HEAD, 'w-20')}>
        <Label size="small" component="span">
          Times
        </Label>
      </Column>
      <Column id="offer" className={HEAD}>
        <Label size="small" component="span">
          Grant
        </Label>
      </Column>
    </TableHeader>
  );
}

/**
 * What a row offers, judged against the roles and bindings read: none where, at the store's level, the call reached a factory, whose page
 * reads that factory's roles and offers it.
 * @param row The row of the call.
 * @param atStore Whether the page is the store's.
 * @param grants Each binding with the role it names.
 * @param places Every role and binding read.
 */
const offerOf = (row: CallRow, atStore: boolean, grants: readonly HeldGrant[], places: readonly Place[]) =>
  atStore && row.request.factory !== null ? undefined : grantOfferFor(ungrantedCallOf(row), grants, places);

/**
 * The calls no role granted in a table framed by the look's cut, one row each: who made the call, where it ran, the call, its command
 * word, how many times it was recorded, and what it offers (`grantOfferFor`): that a role already grants it; the roles the person wrote
 * that it may be added to; a new role and binding; or that the name is taken. A press is a write of the person's own, the rule added to a
 * role or a role and a binding written; once answered, the roles and bindings are read again. A write the api refuses is said in its
 * words. At the store's level a call that reached a factory leads to that factory's page, which reads that factory's roles, and offers
 * nothing.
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
      <Body size="medium" data-ungranted-none colorRole="on-surface-variant">
        No noted calls
      </Body>
    );
  return (
    <div className="flex flex-col gap-4">
      <CutFrame size={24}>
        <TableAtCut data-table-box>
          <Table aria-label="Calls no role granted" density="dense" className={cn('min-w-[880px] table-fixed', FRAMED_TABLE)}>
            <CallsHead />
            <TableBody>
              {rows.map((row, at) => (
                <CallLine
                  key={at}
                  row={row}
                  offer={offerOf(row, atStore, grants, places)}
                  pressed={press.isPending ? press.variables.button : null}
                  onPress={(next) => {
                    press.reset();
                    press.mutate(next);
                  }}
                />
              ))}
            </TableBody>
          </Table>
        </TableAtCut>
      </CutFrame>
      {press.isError && <Refusal error={press.error} not="Not granted" />}
    </div>
  );
}
