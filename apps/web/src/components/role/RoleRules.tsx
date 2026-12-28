import type { JSX } from 'react';
import { Body, Cell, Column, Label, Row, Table, TableBody, TableHeader, Tag } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CutFrame, FRAMED_ROW, FRAMED_TABLE, Moving, MovingGroup, TableAtCut, Fold } from '@/components/look';
import { roleKey, ruleCommandsOf, type HeldRole } from '@/lib/roles';

/** A column's heading, in the look's small caps. */
const HEAD = 'uppercase';

/** One rule of a role, as the role holds it. */
type Rule = HeldRole['rules'][number];

/**
 * A rule in words, a line for each resource it names: its verbs and the resource, then the command words that serve it after a `·`
 * (`create runs/retry · retry`), and where it reaches only some names or only the caller's own run, which it says.
 */
function RuleLines({ rule }: { rule: Rule }) {
  return (
    <li data-rule className="flex flex-col gap-0.5">
      {rule.resources.map((resource) => {
        const words = [...new Set(rule.verbs.flatMap((verb) => ruleCommandsOf(resource, verb)))];
        return (
          <Body key={resource} size="small" component="span" data-rule-resource={resource}>
            <span className="font-mono">
              {rule.verbs.join(', ')} {resource}
            </span>
            {words.length === 0 ? null : (
              <span data-rule-commands className="font-mono text-on-surface-variant">
                {' '}
                · {words.join(', ')}
              </span>
            )}
          </Body>
        );
      })}
      <Label size="small" component="span" colorRole="on-surface-variant">
        {rule.resourceNames.length === 0 ? 'any name' : `named ${rule.resourceNames.join(', ')}`}
        {rule.ownRun === true ? ', own run only' : ''}
      </Label>
    </li>
  );
}

/**
 * The roles in a table framed by the look's cut, one row each: its name, where it is (its factory, or store-wide) and, folded, its rules
 * (`RuleLines`), drawn only while the fold is open. A role that comes with Nemia says `built-in`: it is read-only. A row is
 * a plain `tr` (`render`), since a new one rises in and the kit's moves its rows itself.
 */
export function RoleRules({ roles }: { roles: readonly HeldRole[] }) {
  return (
    <CutFrame size={24}>
      <TableAtCut data-table-box>
        <Table aria-label="Roles" density="dense" className={cn('min-w-[720px] table-fixed', FRAMED_TABLE)}>
          <TableHeader>
            <Column id="name" isRowHeader className={cn(HEAD, 'w-56')}>
              <Label size="small" component="span">
                Name
              </Label>
            </Column>
            <Column id="where" className={cn(HEAD, 'w-32')}>
              <Label size="small" component="span">
                Where
              </Label>
            </Column>
            <Column id="rules" className={HEAD}>
              <Label size="small" component="span">
                Rules
              </Label>
            </Column>
          </TableHeader>
          <TableBody>
            <MovingGroup>
              {roles.map((role) => (
                <Moving
                  key={roleKey(role)}
                  as={Row}
                  render={(row) => <tr {...(row as JSX.IntrinsicElements['tr'])} />}
                  moved="row"
                  folds={false}
                  id={roleKey(role)}
                  textValue={role.name}
                  data-role={role.name}
                  className={FRAMED_ROW}
                >
                  <Cell>
                    <Body size="medium" component="span" className="font-mono break-all">
                      {role.name}{' '}
                      {role.builtin && (
                        <Tag variant="outlined" color="neutral" data-role-builtin>
                          built-in
                        </Tag>
                      )}
                    </Body>
                  </Cell>
                  <Cell data-role-where>
                    <Body size="medium" component="span">
                      {role.namespace ?? 'store-wide'}
                    </Body>
                  </Cell>
                  <Cell>
                    <Fold name={`role-${role.name}`} title={`${role.rules.length} ${role.rules.length === 1 ? 'rule' : 'rules'}`}>
                      <ul className="flex flex-col gap-2">
                        {role.rules.map((rule, at) => (
                          <RuleLines key={at} rule={rule} />
                        ))}
                      </ul>
                    </Fold>
                  </Cell>
                </Moving>
              ))}
            </MovingGroup>
          </TableBody>
        </Table>
      </TableAtCut>
    </CutFrame>
  );
}
