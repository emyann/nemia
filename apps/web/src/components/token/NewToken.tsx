import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getLocalTimeZone, today, type CalendarDate } from '@internationalized/date';
import { expiresAtOf, type TokenMinted } from 'objects';
import { Body, Button, DatePicker, Label, Title } from '@/components/ui/ds';
import { CheckTile, CheckTileGroup, CopyId, CutPress, CutSelect, CutTextField, RadioTile, RadioTileGroup } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { factoryPlacesQuery } from '@/lib/api/factories';
import { mintToken, tokensQuery } from '@/lib/api/tokens';

/** The built-in roles a token made here may hold, each with the line that says what it lets the token do. */
const ROLES = [
  { name: 'view', line: 'read everything in the factory' },
  { name: 'edit', line: 'start, retry and label runs; file and change cards' },
  { name: 'admin', line: 'everything an agent can be given in the factory' },
] as const;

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

/** Where the token reaches: one factory, chosen from `names`, or every factory. */
function WhereField(props: {
  where: 'one' | 'every';
  onWhere: (where: 'one' | 'every') => void;
  names: readonly string[];
  factory: string;
  onFactory: (factory: string) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <Legend>Where</Legend>
      <RadioTileGroup aria-label="Where" value={props.where} onChange={(value) => props.onWhere(value === 'every' ? 'every' : 'one')}>
        <RadioTile value="one" title="One factory" />
        <RadioTile value="every" title="Every factory" />
      </RadioTileGroup>
      <CutSelect
        label="Factory"
        choices={props.names.map((each) => ({ id: each, label: each }))}
        value={props.factory}
        onChange={props.onFactory}
        isDisabled={props.where === 'every'}
        className="max-w-sm"
      />
    </fieldset>
  );
}

/** The roles the token holds, ticked from the built-in three. */
function RolesField({ roles, onRoles }: { roles: string[]; onRoles: (roles: string[]) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <Legend>Roles: tick what this token may do</Legend>
      <CheckTileGroup aria-label="Roles" value={roles} onChange={onRoles} layout="column">
        {ROLES.map((role) => (
          <CheckTile key={role.name} value={role.name} title={role.name} description={role.line} />
        ))}
      </CheckTileGroup>
    </fieldset>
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
 * (`POST /api/tokens`): a name, one factory or every factory, the built-in roles it holds (at least one) and when it expires (30 days
 * unless said). Once made, the token is shown once with a Copy and a Done, held in this component's state alone: never in a query, in
 * storage or in the address, and gone when it is dismissed or the page is left. A refusal is said in the api's words. The list is read
 * again once a token is made. `about` is the line beside the heading.
 * @param props.about The line said beside the form's heading.
 */
export function NewToken({ about = "for a caller outside Nemia's runs" }: { about?: string }) {
  const queryClient = useQueryClient();
  const places = useQuery(factoryPlacesQuery);
  const names = (places.data ?? []).map((place) => place.name);
  const [name, setName] = useState('');
  const [where, setWhere] = useState<'one' | 'every'>('one');
  const [picked, setPicked] = useState<string>();
  const [roles, setRoles] = useState<string[]>([]);
  const [expiry, setExpiry] = useState<Expiry>('30d');
  const [date, setDate] = useState<CalendarDate | null>(null);
  const [made, setMade] = useState<TokenMinted>();
  const factory = picked ?? names.at(0) ?? '';
  const create = useMutation({
    mutationFn: mintToken,
    gcTime: 0,
    onSuccess: (minted) => {
      setMade(minted);
      setName('');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: tokensQuery.queryKey, exact: true }),
  });
  const ready = name.trim() !== '' && roles.length > 0 && (expiry !== 'date' || date !== null) && (where === 'every' || factory !== '');
  const press = () => {
    const expiresAt = expiresAtOf(expiry === 'date' ? (date?.toString() ?? '') : expiry, new Date());
    if (expiresAt === undefined) return;
    create.mutate({
      name: name.trim(),
      ...(where === 'one' ? { factory } : {}),
      roles: roles.map((each) => ({ kind: 'ClusterRole', name: each })),
      ...(expiresAt === null ? {} : { expiresAt }),
    });
  };
  return (
    <section data-new-token aria-labelledby="new-token-head" className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline gap-x-3">
        <Title size="medium" component="h2" id="new-token-head">
          New token
        </Title>
        <Body size="small" component="p" className="text-on-surface-variant">
          {about}
        </Body>
      </header>
      <CutTextField label="Name" value={name} onChange={setName} placeholder="ops-laptop" className="max-w-sm" />
      <WhereField where={where} onWhere={setWhere} names={names} factory={factory} onFactory={setPicked} />
      <RolesField roles={roles} onRoles={setRoles} />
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
