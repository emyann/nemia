/**
 * The role a gate names, on a line: its name, who holds it now, and, for a viewer who holds it, Hand on, which grows where it stands into
 * the form that hands the role to a user or takes it back. Underneath is the RoleBinding named as the role is (`bindRole`), so the
 * factory's Roles page lists what is done here; who may is the api's to judge, and its refusal is said in the form.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useRef, useState } from 'react';
import { type BindWay, type RoleSubject } from 'objects';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutComboBox, CutPress, Glyph, Moving, MovingGroup, PendingButton, TextLink } from '@/components/look';
import { subjectWords } from '@/components/role/RoleBindings';
import { Body, Button, GrowSurface, GrowTrigger } from '@/components/ui/ds';
import { ReadRefusal, WriteRefusal } from '@/lib/api/read';
import { ACCESS_KEY, bindRole, roleBindingQuery, usersQuery } from '@/lib/api/roles';
import { whoamiQuery } from '@/lib/api/tokens';
import { namespaceOf } from '@/lib/factories';
import type { Frozen } from '@/lib/frozen';
import { mayAnswer } from '@/lib/gateOwed';
import { runsMoved } from '@/lib/runWrites';
import type { RunDetail, StepView } from '@/lib/runView';
import { cn } from '@/lib/utils';
import { Refusal } from './Ask';

/** The role a gate names, with its holders where the read carries them. */
type NamedRole = NonNullable<NonNullable<StepView['gate']>['role']>;

/** Who a holder is: a user by name, any other in the Roles page's words. */
const holderWords = (subject: RoleSubject) => (subject.kind === 'User' ? subject.name : subjectWords(subject));

/** The users `subjects` name. */
const usersOf = (subjects: Frozen<readonly RoleSubject[]>) => subjects.flatMap((one) => (one.kind === 'User' ? [one.name] : []));

/** What a press asks: the role handed to `user` (`on`), or taken back from them (`off`). */
type Asked = { user: string; way: BindWay };

/** Why nothing was written: the api's refusal, or the board's own words where it asked the api nothing. */
function NotDone({ error, way }: { error: Error; way: BindWay }) {
  if (error instanceof WriteRefusal || error instanceof ReadRefusal)
    return <Refusal error={error} not={way === 'on' ? 'Not handed on' : 'Not taken back'} />;
  return (
    <Body size="small" component="p" role="alert" className="break-words text-failure">
      {error.message}
    </Body>
  );
}

/** A user the role's own binding names, with Take back. */
function HolderRow({ name, asked, onAsk }: { name: string; asked: Asked | null; onAsk: (asked: Asked) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <Body size="medium" component="span" className="min-w-0 font-mono break-all">
        {name}
      </Body>
      <PendingButton
        variant="outlined"
        size="xsmall"
        aria-label={`Take back from ${name}`}
        className="shrink-0"
        pending={asked?.way === 'off' && asked.user === name}
        isDisabled={asked !== null}
        onPress={() => onAsk({ user: name, way: 'off' })}
      >
        Take back
      </PendingButton>
    </div>
  );
}

/** The form in the grown plate: a row for each user the role's own binding names, with Take back; then the user to hand it to. */
function HandOnForm({
  factory,
  role,
  holders,
  asked,
  error,
  form,
  onAsk,
}: {
  factory: string;
  role: string;
  holders: readonly string[];
  /** The press still out, null where none is. */
  asked: Asked | null;
  error: { of: Error; way: BindWay } | null;
  /** The form, which takes the focus of a row about to go. */
  form: RefObject<HTMLFormElement | null>;
  onAsk: (asked: Asked) => void;
}) {
  const [user, setUser] = useState('');
  const binding = useQuery(roleBindingQuery(factory, role));
  const known = useQuery(usersQuery);
  const bound = binding.data?.spec.roleRef.name === role ? usersOf(binding.data.spec.subjects) : [];
  const typed = user.trim();
  const suggestions = (known.data ?? [])
    .filter((name) => !holders.includes(name) && !bound.includes(name) && name.includes(typed))
    .map((name) => ({ id: name, label: name }));
  const handOn = () => {
    if (typed !== '' && asked === null) onAsk({ user: typed, way: 'on' });
  };
  return (
    <form
      ref={form}
      tabIndex={-1}
      aria-label={`Hand on ${role}`}
      data-hand-on
      className="flex flex-col gap-4 outline-none"
      onSubmit={(event) => {
        event.preventDefault();
        handOn();
      }}
    >
      {binding.error && <ReadTrouble what="who holds it" error={binding.error} />}
      <ul className="flex flex-col empty:hidden">
        <MovingGroup view={binding.data === undefined ? 'reading' : 'read'}>
          {bound.map((name) => (
            <Moving key={name} as="li" moved="row" data-hand-on-holder={name}>
              <HolderRow name={name} asked={asked} onAsk={onAsk} />
            </Moving>
          ))}
        </MovingGroup>
      </ul>
      <CutComboBox
        label="User"
        text={user}
        onText={setUser}
        suggestions={suggestions}
        reading={known.isPending}
        onPick={setUser}
        onSubmit={handOn}
      />
      {error && <NotDone error={error.of} way={error.way} />}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Body size="medium" component="span" className="mr-auto">
          <TextLink to="/factories/$factory/roles" params={{ factory }}>
            Roles
          </TextLink>
        </Body>
        <Button variant="outlined" slot="close" isDisabled={asked !== null}>
          Cancel
        </Button>
        <CutPress type="submit" pending={asked?.way === 'on'} isDisabled={typed === '' || asked !== null}>
          Hand on
        </CutPress>
      </div>
    </form>
  );
}

/**
 * Hand on, for `me`, who holds the role: it grows into the form and stays while a write is out. Handing on folds it once the gate names
 * the new holder; taking back leaves it open, the focus on the form as the row goes, but where the viewer took the role from themselves,
 * and Hand on goes with it.
 */
function HandOn({
  run,
  factory,
  role,
  holders,
  me,
}: {
  run: string;
  factory: string;
  role: string;
  holders: readonly string[];
  me: string;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const ask = useMutation({
    mutationFn: ({ user, way }: Asked) => bindRole(factory, role, user, way),
    onSuccess: async (_done, { user, way }) => {
      if (way === 'off' && user === me) setOpen(false);
      else if (way === 'off') form.current?.focus({ preventScroll: true });
      await Promise.all([queryClient.invalidateQueries({ queryKey: ACCESS_KEY }), runsMoved(queryClient, run)]);
      if (way === 'on') setOpen(false);
    },
  });
  return (
    <GrowTrigger
      isOpen={open}
      onOpenChange={(next) => {
        if (ask.isPending) return;
        if (next) ask.reset();
        setOpen(next);
      }}
    >
      <Button variant="outlined" size="xsmall" data-gate-hand-on>
        Hand on
      </Button>
      <GrowSurface head="title" title={`Hand on ${role}`} className="w-96" classNames={{ title: 'break-words' }}>
        <HandOnForm
          factory={factory}
          role={role}
          holders={holders}
          asked={ask.isPending ? ask.variables : null}
          error={ask.error ? { of: ask.error, way: ask.variables.way } : null}
          form={form}
          onAsk={(asked) => ask.mutate(asked)}
        />
      </GrowSurface>
    </GrowTrigger>
  );
}

/**
 * The role the gate names and who holds it now, a name coming or going where it stands; the role alone where the read carries no holders,
 * as an item of a list does. Hand on is drawn for a viewer among them.
 * @param props.run The run the gate is in, whose factory the role is of.
 * @param props.role The role, as the step's gate serves it.
 * @param props.className Classes for the line's own place.
 */
export function GateRole({
  run,
  role,
  className,
}: {
  run: Pick<RunDetail, 'id' | 'factory'>;
  role: Frozen<NamedRole>;
  className?: string;
}) {
  const me = useQuery(whoamiQuery).data?.status.userInfo.username;
  const line = useRef<HTMLDivElement>(null);
  const { name, holders } = role;
  const keepFocus = () => {
    if (document.activeElement === document.body) line.current?.focus({ preventScroll: true });
  };
  const holds = me !== undefined && holders !== undefined && mayAnswer(holders, me) === 'yes';
  return (
    <div
      ref={line}
      tabIndex={-1}
      data-gate-role={name}
      className={cn('flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 outline-none', className)}
    >
      <Body size="small" component="div" colorRole="on-surface-variant" className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <Glyph name="roles" size={16} />
        <span className="min-w-0 font-mono break-all text-on-surface">{name}</span>
        {holders && (
          <>
            <span>held by</span>
            <MovingGroup>
              {holders.map((one, at) => (
                <Moving key={subjectWords(one)} as="span" moved="card" data-gate-holder className="min-w-0 break-all text-on-surface">
                  {holderWords(one)}
                  {at < holders.length - 1 && ','}
                </Moving>
              ))}
            </MovingGroup>
          </>
        )}
      </Body>
      <MovingGroup view={me ?? ''} onExited={keepFocus}>
        {holds && (
          <Moving key="hand-on" as="span" moved="card" className="inline-flex">
            <HandOn run={run.id} factory={namespaceOf(run.factory)} role={name} holders={usersOf(holders ?? [])} me={me} />
          </Moving>
        )}
      </MovingGroup>
    </div>
  );
}
