import type { Template } from 'objects';
import { Body, Cell, Column, Focusable, Label, Row, Table, TableBody, TableHeader, Tag, Tooltip, TooltipTrigger } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { SideScroll } from 'ui/parts';
import type { Factory } from '@/lib/api/factories';
import { NODE_WORDS } from '@/lib/words';
import { type AppliedWorkflow, hireRows, stepsOf } from './model';
import { ViewHead } from './parts';

/** The head of a column. */
const HEAD = 'bg-surface-container text-on-surface-variant';

/** A node kind as a capitalised word: `Agent` for a step, else what the node does. */
const doesWord = (kind: keyof typeof NODE_WORDS) => (kind === 'step' ? 'Agent' : NODE_WORDS[kind].replace(/^./, (c) => c.toUpperCase()));

/** One step of the table. */
type StepRead = ReturnType<typeof stepsOf>[number];

/** The YOURS tag of a step the factory hires another agent into, with the template's hire in its tooltip. */
function Yours({ hire }: { hire: NonNullable<StepRead['hire']> }) {
  return (
    <TooltipTrigger>
      <Focusable>
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the tag is the tooltip's trigger, so it takes the focus */}
        <span tabIndex={0} data-yours-tag className="inline-flex">
          <Tag variant="outlined" color="neutral">
            YOURS
          </Tag>
        </span>
      </Focusable>
      <Tooltip>{hire.template === null ? 'The template hires no one here.' : `The template hires ${hire.template}.`}</Tooltip>
    </TooltipTrigger>
  );
}

/** A step's row: its name, what it does, who does it and whether it is a gate; marked where it is the node picked. */
function StepRow({ s, marked }: { s: StepRead; marked: boolean }) {
  return (
    <Row id={s.name} data-step={s.name} data-current={marked ? '' : undefined} className={cn(marked && 'bg-secondary-container')}>
      <Cell>
        <Body size="medium" component="span" className="font-mono wrap-anywhere">
          {s.name}
        </Body>
      </Cell>
      <Cell>
        <Body size="medium" component="span">
          {doesWord(s.kind)}
        </Body>
      </Cell>
      <Cell>
        <span className="inline-flex flex-wrap items-center gap-2">
          <Body size="medium" component="span" className="font-mono">
            {s.by ?? '—'}
          </Body>
          {s.hire?.yours === true && <Yours hire={s.hire} />}
        </span>
      </Cell>
      <Cell>
        <Body size="medium" component="span" className={cn(!s.gate && 'text-on-surface-variant')}>
          {s.gate ? 'Gate' : '—'}
        </Body>
      </Cell>
    </Row>
  );
}

/**
 * The inspector's view of a workflow: its steps in order, what each does, who does it (a YOURS tag where the factory hires another agent
 * than the template does, the template's in its tooltip) and its gate. A step picked in the tree marks its row. The table scrolls inside
 * its own box where the room is narrow.
 * @param props.workflow The workflow, as the factory applied it.
 * @param props.template The template, for its hires.
 * @param props.factory The factory, whose hires may differ.
 * @param props.step The step picked, if any.
 */
export function WorkflowView({
  workflow,
  template,
  factory,
  step,
}: {
  workflow: AppliedWorkflow;
  template: Template;
  factory: Factory;
  step: string | null;
}) {
  const steps = stepsOf(workflow, hireRows(template, factory));
  return (
    <div className="flex min-w-0 flex-col gap-4" data-template-view="workflow" data-workflow={workflow.metadata.name}>
      <ViewHead
        factory={factory.name}
        label="Workflow"
        trail={[
          { node: 'template', name: template.metadata.name },
          { node: 'workflows', name: 'Workflows' },
        ]}
        title={workflow.metadata.name}
      >
        {workflow.spec.description ?? undefined}
      </ViewHead>
      <SideScroll label={`Steps of ${workflow.metadata.name}`} className="border border-outline-variant" data-table-box>
        <Table aria-label={`Steps of ${workflow.metadata.name}`} density="dense" className="min-w-[520px]">
          <TableHeader>
            {['Step', 'Does', 'By', 'Gate'].map((c, i) => (
              <Column key={c} id={c} isRowHeader={i === 0} className={HEAD}>
                <Label size="small" component="span">
                  {c}
                </Label>
              </Column>
            ))}
          </TableHeader>
          <TableBody>
            {steps.map((s) => (
              <StepRow key={s.name} s={s} marked={step === s.name} />
            ))}
          </TableBody>
        </Table>
      </SideScroll>
    </div>
  );
}
