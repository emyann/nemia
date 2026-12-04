import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bot, UserRound } from 'lucide-react';
import { Button, Cell, Column, Row, Skeleton, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CutFrame, CutPress, FRAMED_ROW, FRAMED_TABLE, MeaningTag, Reading, TableAtCut } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { Instant } from '@/components/time/Instant';
import { retireToken, tokensQuery, type Token } from '@/lib/api/tokens';
import { holderWord, reachWord, rolesWord } from '@/lib/tokens';

/** A column's heading, in the look's small caps. */
const HEAD = 'text-label-small uppercase';

/** One token's row: its name, who holds it, where it reaches, its roles, when it was minted and when it expires, and its Retire. */
function TokenRow({ token, onRetire, busy }: { token: Token; onRetire: (name: string) => void; busy: boolean }) {
  const Glyph = token.holder === 'agent' ? Bot : UserRound;
  return (
    <Row id={token.name} data-token={token.name} data-holder={token.holder} className={FRAMED_ROW}>
      <Cell className="font-mono text-body-medium break-all">{token.name}</Cell>
      <Cell data-token-holder className="text-body-medium">
        <span className="inline-flex items-center gap-1">
          <Glyph aria-hidden className="size-3.5 shrink-0 text-on-surface-variant" />
          {holderWord(token)}
        </span>
      </Cell>
      <Cell data-token-factory className="text-body-medium">
        {reachWord(token)}
      </Cell>
      <Cell data-token-roles className="text-body-medium break-words">
        {rolesWord(token)}
      </Cell>
      <Cell data-token-minted className="text-body-small">
        <Instant at={token.createdAt} about="Minted" />
      </Cell>
      <Cell data-token-expires className="text-body-small">
        {token.expiresAt === undefined ? (
          'never'
        ) : (
          <span className="inline-flex flex-wrap items-center gap-1">
            <Instant at={token.expiresAt} about="Expires" />
            {token.expired && (
              <MeaningTag hue="failure" data-token-expired>
                expired
              </MeaningTag>
            )}
          </span>
        )}
      </Cell>
      <Cell>
        <Button variant="outlined" size="xsmall" data-token-retire={token.name} isDisabled={busy} onPress={() => onRetire(token.name)}>
          Retire
        </Button>
      </Cell>
    </Row>
  );
}

/** The ask before a token is retired: what retiring it does, the press that does it, and Cancel. */
function ConfirmRetire({
  name,
  pending,
  onConfirm,
  onCancel,
}: {
  name: string;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div data-token-confirm={name} role="group" aria-label="Confirm" className="flex flex-col gap-2 border-l-2 border-yours pl-3">
      <p className="text-body-medium break-words text-on-surface">
        Retire {name}? Every browser, agent or program that presents it is refused from then on, this browser too where it is the one it
        keeps. It cannot be taken back: create another above.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <CutPress pending={pending} data-token-confirm-press isDisabled={pending} onPress={onConfirm}>
          {pending ? 'Retiring…' : `Retire ${name}`}
        </CutPress>
        <Button variant="outlined" size="xsmall" isDisabled={pending} onPress={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/**
 * The store's standing tokens in a table framed by the look's cut, one row each (`TokenRow`), and a Retire on each, which asks once
 * (`ConfirmRetire`) before it sends `DELETE /api/tokens/{name}`; once answered the list is read again. A retire the api refuses is said
 * in its words (`Refusal`), the list kept. Each row says the roles the token holds and when it expires, or that it has; a token is created
 * by `NewToken`, above the table.
 */
export function TokenTable({ tokens }: { tokens: readonly Token[] }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState<string>();
  const retire = useMutation({
    mutationFn: retireToken,
    onSuccess: () => setConfirming(undefined),
    onSettled: () => queryClient.invalidateQueries({ queryKey: tokensQuery.queryKey, exact: true }),
  });
  return (
    <div className="flex flex-col gap-4">
      <CutFrame size={24}>
        <TableAtCut data-table-box>
          <Table aria-label="Tokens" density="dense" className={cn('min-w-[900px] table-fixed', FRAMED_TABLE)}>
            <TableHeader>
              <Column id="name" isRowHeader className={HEAD}>
                Name
              </Column>
              <Column id="holder" className={cn(HEAD, 'w-36')}>
                Holder
              </Column>
              <Column id="factory" className={cn(HEAD, 'w-32')}>
                Factory
              </Column>
              <Column id="roles" className={cn(HEAD, 'w-32')}>
                Roles
              </Column>
              <Column id="minted" className={cn(HEAD, 'w-28')}>
                Minted
              </Column>
              <Column id="expires" className={cn(HEAD, 'w-36')}>
                Expires
              </Column>
              <Column id="retire" className={cn(HEAD, 'w-28')}>
                <span className="sr-only">Retire</span>
              </Column>
            </TableHeader>
            <TableBody>
              {tokens.map((token) => (
                <TokenRow
                  key={token.name}
                  token={token}
                  busy={confirming !== undefined || retire.isPending}
                  onRetire={(name) => {
                    retire.reset();
                    setConfirming(name);
                  }}
                />
              ))}
            </TableBody>
          </Table>
        </TableAtCut>
      </CutFrame>
      {confirming !== undefined && (
        <ConfirmRetire
          name={confirming}
          pending={retire.isPending}
          onConfirm={() => retire.mutate(confirming)}
          onCancel={() => {
            retire.reset();
            setConfirming(undefined);
          }}
        />
      )}
      {retire.isError && <Refusal error={retire.error} not="Not retired" />}
    </div>
  );
}

/** The tokens while they are read: the table's frame, its head's place and three rows. */
export function TokensReading() {
  return (
    <Reading label="Reading the tokens…">
      <CutFrame size={24}>
        <div className="flex flex-col gap-px p-2">
          <Skeleton shape="rectangle" className="h-8 rounded-none" />
          {[0, 1, 2].map((at) => (
            <Skeleton key={at} shape="rectangle" className="h-10 rounded-none" />
          ))}
        </div>
      </CutFrame>
    </Reading>
  );
}
