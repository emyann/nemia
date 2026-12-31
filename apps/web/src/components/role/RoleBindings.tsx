import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { RoleSubject } from 'objects';
import { Body, Cell, Table, TableBody, TableHeader } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { CutFrame, FRAMED_TABLE, PendingButton, TableAtCut } from '@/components/look';
import { Moving, MovingGroup, Refusal } from 'ui/parts';
import { ReadRefusal, WriteRefusal } from '@/lib/api/read';
import { ACCESS_KEY, takeBack } from '@/lib/api/roles';
import { takeBackOffered, type HeldBinding } from '@/lib/roles';
import { HeadColumn, MovingRow } from './AccessTable';
import { HoldEnd } from './HoldEnd';

/**
 * Who a subject is, in words: `agent critic`, `step build.design`, `program land`, and `in <factory>` where it names one.
 * @param subject The binding's subject.
 */
export const subjectWords = (subject: RoleSubject) =>
  subject.kind === 'Group'
    ? 'every caller'
    : `${subject.kind === 'Step' ? `step ${subject.workflow}.${subject.name}` : `${subject.kind.toLowerCase()} ${subject.name}`}${subject.kind === 'User' || subject.namespace === undefined ? '' : ` in ${subject.namespace}`}`;

/** Where a binding reaches: its factory, or every one. */
const whereOf = (binding: HeldBinding) => binding.namespace ?? 'store-wide';

/** A binding's key among every one drawn. */
const keyOf = (binding: HeldBinding) => `${binding.kind}/${binding.namespace ?? ''}/${binding.name}`;

/**
 * Why nothing was written: the api's refusal, or the board's own words where it asked the api nothing. `not` says what did not happen.
 */
export function NotWritten({ error, not }: { error: Error; not: string }) {
  if (error instanceof WriteRefusal || error instanceof ReadRefusal) return <Refusal error={error} not={not} />;
  return (
    <Body size="small" component="p" role="alert" className="m-0 break-words text-failure">
      {error.message}
    </Body>
  );
}

/** What a press of Take back asks: the user taken off the binding, and the cell that keeps the focus as they go. */
type Asked = { binding: HeldBinding; user: string; cell: HTMLElement | null };

/** Whom a binding grants its role to, one a line, each with when it ends or ended, with Take back beside each `offered` one. */
function Subjects({
  binding,
  asked,
  offered,
  onTakeBack,
}: {
  binding: HeldBinding;
  asked: Asked | null;
  offered: boolean;
  onTakeBack: (asked: Asked) => void;
}) {
  if (binding.subjects.length === 0)
    return (
      <Body size="small" component="span" className="font-mono">
        —
      </Body>
    );
  return (
    <ul className="flex flex-col gap-0.5 has-[button]:py-1.5 has-[li+li]:py-1.5">
      <MovingGroup>
        {binding.subjects.map((subject) => (
          <Moving key={subjectWords(subject)} as="li" moved="row">
            <div className="has-[button]:flex has-[button]:flex-wrap has-[button]:items-center has-[button]:justify-between has-[button]:gap-x-3">
              <Body size="small" component="span" data-binding-subject className="min-w-0 font-mono break-words">
                {subjectWords(subject)}
                {subject.kind === 'User' && subject.expiresAt !== undefined && (
                  <>
                    {' '}
                    <HoldEnd at={subject.expiresAt} />
                  </>
                )}
              </Body>
              {takeBackOffered(subject, binding.origin, offered) && (
                <PendingButton
                  variant="outlined"
                  size="xsmall"
                  aria-label={`Take back ${binding.roleRef.name} from ${subject.name}`}
                  className="shrink-0"
                  pending={asked !== null && keyOf(asked.binding) === keyOf(binding) && asked.user === subject.name}
                  isDisabled={asked !== null}
                  onPress={({ target }) => onTakeBack({ binding, user: subject.name, cell: target.closest<HTMLElement>('td') })}
                >
                  Take back
                </PendingButton>
              )}
            </div>
          </Moving>
        ))}
      </MovingGroup>
    </ul>
  );
}

/** One binding's row. */
function BindingRow({ binding, ...subjects }: Parameters<typeof Subjects>[0]) {
  return (
    <MovingRow id={keyOf(binding)} textValue={binding.name} data-binding={binding.name}>
      <Cell>
        <Body size="medium" component="span" className="font-mono break-all">
          {binding.name}
        </Body>
      </Cell>
      <Cell data-binding-where>
        <Body size="medium" component="span">
          {whereOf(binding)}
        </Body>
      </Cell>
      <Cell data-binding-role>
        <Body size="medium" component="span" className="break-all">
          {binding.roleRef.kind} <span className="font-mono">{binding.roleRef.name}</span>
        </Body>
      </Cell>
      <Cell data-binding-subjects>
        <Subjects binding={binding} {...subjects} />
      </Cell>
    </MovingRow>
  );
}

/** Where no binding may be changed: the store's page. */
const never = () => false;

/**
 * The bindings in a table framed by the look's cut, one row each: its name, where it reaches, the role it grants (its kind and name) and
 * its subjects in words, one a line. A user `takeBackOffered` names has Take back, which takes them off that binding and reads the
 * bindings again; a refusal is said under the table.
 */
export function RoleBindings({
  bindings,
  mayHandOn = never,
}: {
  bindings: readonly HeldBinding[];
  /** Whether the viewer may hand on the role a binding grants, by that binding. */
  mayHandOn?: (binding: HeldBinding) => boolean;
}) {
  const queryClient = useQueryClient();
  const take = useMutation({
    mutationFn: ({ binding, user }: Asked) => takeBack(binding.namespace ?? '', binding.name, user),
    onSuccess: async (_done, { cell }) => {
      cell?.focus({ preventScroll: true });
      await queryClient.invalidateQueries({ queryKey: ACCESS_KEY });
    },
  });
  return (
    <div className="flex flex-col gap-4">
      <CutFrame size={24}>
        <TableAtCut data-table-box>
          <Table aria-label="Bindings" density="dense" className={cn('min-w-[720px] table-fixed', FRAMED_TABLE)}>
            <TableHeader>
              <HeadColumn id="name" isRowHeader>
                Name
              </HeadColumn>
              <HeadColumn id="where" className="w-32">
                Where
              </HeadColumn>
              <HeadColumn id="role" className="w-56">
                Grants
              </HeadColumn>
              <HeadColumn id="subjects">To</HeadColumn>
            </TableHeader>
            <TableBody>
              <MovingGroup>
                {bindings.map((binding) => (
                  <BindingRow
                    key={keyOf(binding)}
                    binding={binding}
                    asked={take.isPending ? take.variables : null}
                    offered={mayHandOn(binding)}
                    onTakeBack={(asked) => take.mutate(asked)}
                  />
                ))}
              </MovingGroup>
            </TableBody>
          </Table>
        </TableAtCut>
      </CutFrame>
      {take.error && <NotWritten error={take.error} not="Not taken back" />}
    </div>
  );
}
