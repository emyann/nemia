import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getLocalTimeZone, today, type CalendarDate } from '@internationalized/date';
import { expiresAtOf, OWNER_USER, type TokenMinted } from 'objects';
import { Body, Button, DatePicker, Label } from '@/components/ui/ds';
import { CopyId, CutPress, CutTextField, RadioTile, RadioTileGroup } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { BarPanel } from '../frame/BarPanel';
import { mintToken, tokensQuery, whoamiQuery } from '@/lib/api/tokens';

/** The expiry choices the form offers, as its tiles' values. */
const EXPIRIES = ['30d', '90d', 'date', 'never'] as const;

/** One of `EXPIRIES`. */
type Expiry = (typeof EXPIRIES)[number];

/** A fieldset's legend, in the form's small caps. */
function Legend({ children }: { children: string }) {
  return (
    <legend>
      <Label size="small" component="span" className="uppercase text-on-surface-variant">
        {children}
      </Label>
    </legend>
  );
}

/** The token just made, shown once with its Copy, and the Done that clears it. */
function Made({ made, onDone }: { made: TokenMinted; onDone: () => void }) {
  return (
    <div
      data-new-token-created={made.name}
      role="group"
      aria-label="Your token"
      className="flex flex-col gap-2 border-l-2 border-yours pl-3"
    >
      <Body size="medium" component="p" className="text-on-surface">
        Your token, shown once:
      </Body>
      <CopyId id={made.token} of="token" wrap />
      <div>
        <Button variant="outlined" size="xsmall" onPress={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}

/** When the token expires: in 30 or 90 days, on a date from tomorrow, or never. */
function ExpiresField(props: {
  expiry: Expiry;
  onExpiry: (expiry: Expiry) => void;
  date: CalendarDate | null;
  onDate: (date: CalendarDate | null) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <Legend>Expires</Legend>
      <RadioTileGroup
        aria-label="Expires"
        value={props.expiry}
        onChange={(value) => props.onExpiry(EXPIRIES.find((each) => each === value) ?? '30d')}
      >
        <RadioTile value="30d" title="In 30 days" />
        <RadioTile value="90d" title="In 90 days" />
        <RadioTile value="date" title="On a date" />
        <RadioTile value="never" title="Never" />
      </RadioTileGroup>
      {props.expiry === 'date' && (
        <DatePicker
          label="Date"
          value={props.date}
          onChange={props.onDate}
          minValue={today(getLocalTimeZone()).add({ days: 1 })}
          className="max-w-sm"
        />
      )}
    </fieldset>
  );
}

/**
 * The form that creates a token for a caller outside Nemia's runs, an operator's session or a program that uses the api
 * (`POST /api/tokens`): a name, the user it signs in (you, to start with: another user holds only the roles bound to it, and a
 * token of `owner` is minted by `owner` alone) and when
 * it expires (30 days unless said). Once made, the token is shown once with a Copy and a Done, held in this component's state alone:
 * never in a query, in storage or in the address, and gone when it is dismissed or the page is left. A refusal is said in the api's
 * words. The list is read again once a token is made. It has no heading: the bar that holds it (`NewTokenBar`) names it.
 */
function NewToken() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const me = useQuery(whoamiQuery).data?.status.userInfo.username;
  const [typed, setTyped] = useState<string>();
  const user = typed ?? me ?? OWNER_USER;
  const setUser = setTyped;
  const [expiry, setExpiry] = useState<Expiry>('30d');
  const [date, setDate] = useState<CalendarDate | null>(null);
  const [made, setMade] = useState<TokenMinted>();
  const create = useMutation({
    mutationFn: mintToken,
    gcTime: 0,
    onSuccess: (minted) => {
      setMade(minted);
      setName('');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: tokensQuery.queryKey, exact: true }),
  });
  const ready = name.trim() !== '' && user.trim() !== '' && (expiry !== 'date' || date !== null);
  const press = () => {
    const expiresAt = expiresAtOf(expiry === 'date' ? (date?.toString() ?? '') : expiry, new Date());
    if (expiresAt === undefined) return;
    create.mutate({ name: name.trim(), user: user.trim(), ...(expiresAt === null ? {} : { expiresAt }) });
  };
  return (
    <section data-new-token aria-label="New token" className="flex flex-col gap-4">
      <CutTextField label="Name" value={name} onChange={setName} placeholder="ops-laptop" />
      <CutTextField label="User" value={user} onChange={setUser} placeholder={OWNER_USER} />
      <ExpiresField expiry={expiry} onExpiry={setExpiry} date={date} onDate={setDate} />
      <div>
        <CutPress data-new-token-create pending={create.isPending} isDisabled={!ready || create.isPending} onPress={press}>
          {create.isPending ? 'Creating…' : 'Create token'}
        </CutPress>
      </div>
      {create.isError && <Refusal error={create.error} not="Not created" />}
      {made && (
        <Made
          made={made}
          onDone={() => {
            setMade(undefined);
            create.reset();
          }}
        />
      )}
    </section>
  );
}

/** The side sheet that holds the new-token form, opened by the head's Create token (`?bar=token-new`). */
export function NewTokenBar() {
  return (
    <BarPanel title="New token" description="A token for a program or an operator's session, outside Nemia's runs.">
      <NewToken />
    </BarPanel>
  );
}
