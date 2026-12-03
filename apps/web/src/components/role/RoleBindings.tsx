import type { RoleSubject } from 'objects';
import { Cell, Column, Row, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CutFrame, FRAMED_ROW, FRAMED_TABLE, TableAtCut } from '@/components/look';
import type { HeldBinding } from '@/lib/roles';

/** A column's heading, in the look's small caps. */
const HEAD = 'text-label-small uppercase';

/**
 * Who a subject is, in words: `agent critic`, `step build.design`, `program land`, and `in <factory>` where it names one.
 * @param subject The binding's subject.
 */
export const subjectWords = (subject: RoleSubject) =>
  `${subject.kind === 'Step' ? `step ${subject.workflow}.${subject.name}` : `${subject.kind.toLowerCase()} ${subject.name}`}${subject.namespace === undefined ? '' : ` in ${subject.namespace}`}`;

/** Where a binding reaches: its factory, or every one. */
const whereOf = (binding: HeldBinding) => binding.namespace ?? 'store-wide';

/**
 * The bindings in a table framed by the look's cut, one row each: its name, where it reaches, the role it grants (its kind and name) and
 * its subjects in words. Bindings are written by the person alone, so a row has no action.
 */
export function RoleBindings({ bindings }: { bindings: readonly HeldBinding[] }) {
  return (
    <CutFrame size={24}>
      <TableAtCut data-table-box>
        <Table aria-label="Bindings" density="dense" className={cn('min-w-[720px] table-fixed', FRAMED_TABLE)}>
          <TableHeader>
            <Column id="name" isRowHeader className={HEAD}>
              Name
            </Column>
            <Column id="where" className={cn(HEAD, 'w-32')}>
              Where
            </Column>
            <Column id="role" className={cn(HEAD, 'w-56')}>
              Grants
            </Column>
            <Column id="subjects" className={HEAD}>
              To
            </Column>
          </TableHeader>
          <TableBody>
            {bindings.map((binding) => (
              <Row
                key={`${binding.kind}/${binding.namespace ?? ''}/${binding.name}`}
                id={`${binding.kind}/${binding.namespace ?? ''}/${binding.name}`}
                data-binding={binding.name}
                className={FRAMED_ROW}
              >
                <Cell className="font-mono text-body-medium break-all">{binding.name}</Cell>
                <Cell data-binding-where className="text-body-medium">
                  {whereOf(binding)}
                </Cell>
                <Cell data-binding-role className="text-body-medium break-all">
                  {binding.roleRef.kind} <span className="font-mono">{binding.roleRef.name}</span>
                </Cell>
                <Cell data-binding-subjects className="font-mono text-body-small">
                  {binding.subjects.length === 0 ? '—' : binding.subjects.map((subject) => subjectWords(subject)).join(', ')}
                </Cell>
              </Row>
            ))}
          </TableBody>
        </Table>
      </TableAtCut>
    </CutFrame>
  );
}
