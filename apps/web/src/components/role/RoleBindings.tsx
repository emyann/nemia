import type { RoleSubject } from 'objects';
import { Body, Cell, Column, Label, Row, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CutFrame, FRAMED_ROW, FRAMED_TABLE, TableAtCut } from '@/components/look';
import type { HeldBinding } from '@/lib/roles';

/** A column's heading, in the look's small caps. */
const HEAD = 'uppercase';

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
              <Label size="small" component="span">
                Name
              </Label>
            </Column>
            <Column id="where" className={cn(HEAD, 'w-32')}>
              <Label size="small" component="span">
                Where
              </Label>
            </Column>
            <Column id="role" className={cn(HEAD, 'w-56')}>
              <Label size="small" component="span">
                Grants
              </Label>
            </Column>
            <Column id="subjects" className={HEAD}>
              <Label size="small" component="span">
                To
              </Label>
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
                  <Body size="small" component="span" className="font-mono">
                    {binding.subjects.length === 0 ? '—' : binding.subjects.map((subject) => subjectWords(subject)).join(', ')}
                  </Body>
                </Cell>
              </Row>
            ))}
          </TableBody>
        </Table>
      </TableAtCut>
    </CutFrame>
  );
}
