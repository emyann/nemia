import { useRef } from 'react';
import { UserRound } from 'lucide-react';
import { Body, Cell, Column, Label, Row, Skeleton, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CutFrame, FRAMED_ROW, FRAMED_TABLE, MeaningTag, Reading, TableAtCut } from '@/components/look';
import { Instant } from '@/components/time/Instant';
import type { Token } from '@/lib/api/tokens';
import { rolesWord, tokenColumnsOf } from '@/lib/tokens';
import { useBar } from '@/lib/useBar';
import { useFrameSize } from '@/lib/useFrameSize';

/** A column's heading, in the look's small caps. */
function Head({ children }: { children: string }) {
  return (
    <Label size="small" component="span" className="uppercase">
      {children}
    </Label>
  );
}

/** One token's row: the columns the frame holds, a press opening its sheet. */
function TokenRow({
  token,
  columns,
  isOpen,
  onOpen,
}: {
  token: Token;
  columns: ReturnType<typeof tokenColumnsOf>;
  isOpen: boolean;
  onOpen: () => void;
}) {
  return (
    <Row
      id={token.name}
      data-token={token.name}
      data-user={token.user}
      data-token-open={isOpen ? '' : undefined}
      className={FRAMED_ROW}
      onAction={onOpen}
    >
      <Cell className="break-all">
        <Body size="medium" component="span" className="font-mono">
          {token.name}
        </Body>
      </Cell>
      {columns.user && (
        <Cell data-token-user>
          <Body size="medium" component="span" className="inline-flex items-center gap-1">
            <UserRound aria-hidden className="size-3.5 shrink-0 text-on-surface-variant" />
            {token.user}
          </Body>
        </Cell>
      )}
      {columns.roles && (
        <Cell data-token-roles>
          <Body size="medium" component="span" className="break-words">
            {rolesWord(token)}
          </Body>
        </Cell>
      )}
      {columns.minted && (
        <Cell data-token-minted>
          <Body size="small" component="span" className="whitespace-nowrap">
            <Instant at={token.createdAt} about="Minted" />
          </Body>
        </Cell>
      )}
      <Cell data-token-expires>
        <Body size="small" component="span">
          {token.expiresAt === undefined ? (
            'never'
          ) : (
            <span className="inline-flex flex-wrap items-center gap-1">
              <Instant at={token.expiresAt} about="Expires" className="whitespace-nowrap" />
              {token.expired && (
                <MeaningTag hue="failure" data-token-expired>
                  expired
                </MeaningTag>
              )}
            </span>
          )}
        </Body>
      </Cell>
    </Row>
  );
}

/**
 * The standing tokens in a table framed by the look's cut, one row each: its name, and, where the frame has the room (`tokenColumnsOf`),
 * the user it signs in, the roles bound to that user and when it was minted, then when it expires, or that it never does. Pressing a row
 * (pointer, Enter or Space; the kit's row acts on Enter alone, so the table's own key handler takes Space) opens the token in the
 * frame's side sheet (`TokenBar`), where the rest of it is read and where it is retired;
 * the row of the token the sheet shows is marked. A token is created from the page's head (`TokensCreate`).
 * @param props.tokens The tokens to list.
 */
export function TokenTable({ tokens }: { tokens: readonly Token[] }) {
  const { open, show } = useBar();
  const room = useRef<HTMLDivElement>(null);
  const { width } = useFrameSize(room, true);
  const columns = tokenColumnsOf(width);
  return (
    <div
      ref={room}
      className="flex flex-col gap-4"
      onKeyUpCapture={(event) => {
        const row = event.target instanceof HTMLElement && event.target.matches('tr[data-token]') ? event.target : null;
        if (event.key === ' ' && row?.dataset.token !== undefined) show({ kind: 'token', name: row.dataset.token });
      }}
    >
      <CutFrame size={24}>
        <TableAtCut data-table-box>
          <Table aria-label="Tokens" density="dense" className={cn('min-w-[21rem] table-fixed', FRAMED_TABLE)}>
            <TableHeader>
              <Column id="name" isRowHeader>
                <Head>Name</Head>
              </Column>
              {columns.user && (
                <Column id="user" className="w-28">
                  <Head>User</Head>
                </Column>
              )}
              {columns.roles && (
                <Column id="roles" className="w-36">
                  <Head>Roles</Head>
                </Column>
              )}
              {columns.minted && (
                <Column id="minted" className="w-38">
                  <Head>Minted</Head>
                </Column>
              )}
              <Column id="expires" className="w-44">
                <Head>Expires</Head>
              </Column>
            </TableHeader>
            <TableBody>
              {tokens.map((token) => (
                <TokenRow
                  key={token.name}
                  token={token}
                  columns={columns}
                  isOpen={open?.kind === 'token' && open.name === token.name}
                  onOpen={() => show({ kind: 'token', name: token.name })}
                />
              ))}
            </TableBody>
          </Table>
        </TableAtCut>
      </CutFrame>
    </div>
  );
}

/** The tokens while they are read: the table's frame, its head's place and three rows. */
export function TokensReading() {
  return (
    <Reading label="Reading the tokens…">
      <CutFrame size={24}>
        <div className="flex flex-col gap-px p-2">
          <Skeleton shape="rectangle" className="h-8" />
          {[0, 1, 2].map((at) => (
            <Skeleton key={at} shape="rectangle" className="h-10" />
          ))}
        </div>
      </CutFrame>
    </Reading>
  );
}
