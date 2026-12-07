/**
 * The side sheet of one standing token (`?bar=token:<name>`), opened by pressing its row in the Tokens table: who holds it, the roles bound
 * to that user, who minted it, when it was minted and when it expires, and its Retire, which asks once before it sends
 * `DELETE /api/tokens/{name}`. Once retired the sheet closes and the list is read again; a retire the api refuses is said in the sheet in
 * its words, the ask kept.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Label } from '@/components/ui/ds';
import { CutPress, MeaningTag, Reading, ReadingLines } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { Instant } from '@/components/time/Instant';
import { retireToken, tokensQuery, type Token } from '@/lib/api/tokens';
import { rolesWord } from '@/lib/tokens';
import { useBar } from '@/lib/useBar';
import { BarPanel } from '../frame/BarPanel';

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
      <Body size="medium" component="p" className="break-words text-on-surface">
        Retire {name}? Every browser, agent or program that presents it is refused from then on, this browser too where it is the one it
        keeps. It cannot be taken back: create another with Create token.
      </Body>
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

/** One line of the token's details: a small-caps term over its value. */
function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt>
        <Label size="small" component="span" className="uppercase text-on-surface-variant">
          {term}
        </Label>
      </dt>
      <dd>
        <Body size="medium" component="span" className="break-words">
          {children}
        </Body>
      </dd>
    </div>
  );
}

/** The token's details and its Retire. */
function Shown({ token }: { token: Token }) {
  const queryClient = useQueryClient();
  const { close } = useBar();
  const [asking, setAsking] = useState(false);
  const retire = useMutation({
    mutationFn: retireToken,
    onSuccess: () => {
      close();
      return queryClient.invalidateQueries({ queryKey: tokensQuery.queryKey, exact: true });
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <dl data-token-sheet={token.name} className="flex flex-col gap-3">
        <Detail term="User">{token.user}</Detail>
        <Detail term="Roles">{rolesWord(token)}</Detail>
        <Detail term="Minted by">{token.mintedBy}</Detail>
        <Detail term="Minted">
          <Instant at={token.createdAt} about="Minted" />
        </Detail>
        <Detail term="Expires">
          {token.expiresAt === undefined ? (
            'never'
          ) : (
            <span className="inline-flex flex-wrap items-center gap-2">
              <Instant at={token.expiresAt} about="Expires" />
              {token.expired && (
                <MeaningTag hue="failure" data-token-expired>
                  expired
                </MeaningTag>
              )}
            </span>
          )}
        </Detail>
      </dl>
      <div className="flex flex-col gap-3">
        {!asking && (
          <div>
            <Button
              variant="outlined"
              size="xsmall"
              data-token-retire={token.name}
              onPress={() => {
                retire.reset();
                setAsking(true);
              }}
            >
              Retire
            </Button>
          </div>
        )}
        {asking && (
          <ConfirmRetire
            name={token.name}
            pending={retire.isPending}
            onConfirm={() => retire.mutate(token.name)}
            onCancel={() => {
              retire.reset();
              setAsking(false);
            }}
          />
        )}
        {retire.isError && <Refusal error={retire.error} not="Not retired" />}
      </div>
    </div>
  );
}

/**
 * The sheet of the token `name`, read from the list the page loads: while it is read, a refusal of the list, or that no token has that
 * name (retired elsewhere, or an address typed by hand).
 * @param props.name The token's name.
 */
export function TokenBar({ name }: { name: string }) {
  const read = useQuery(tokensQuery);
  const token = read.data?.tokens.find((each) => each.name === name);
  return (
    <BarPanel title={name} description={token ? `Signs in ${token.user}` : undefined}>
      {read.isError ? (
        <Refusal error={read.error} not="Not listed" />
      ) : !read.data ? (
        <Reading label="Reading the token…">
          <ReadingLines widths={['w-40', 'w-48', 'w-36']} className="gap-1.5 text-body-medium" />
        </Reading>
      ) : token ? (
        <Shown token={token} />
      ) : (
        <Body size="medium" component="p" data-token-gone className="text-on-surface-variant">
          No token named {name} is kept.
        </Body>
      )}
    </BarPanel>
  );
}
