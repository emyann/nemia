/**
 * The fields of a step's closeout by who asked for them: those its agent asked for, then those the step did, each group under its declarer
 * and its schema file, and each field with what it holds on one line. The name of a field that holds something leads to the chip that
 * draws it whole.
 */
import { digestFieldOf, type OutputDeclarer } from 'objects';
import { ToChip, type ChipWay } from '@/components/look';
import { Body, Label } from 'ui/ds';
import { placeOfAddress } from '@/lib/factories';
import { fieldGroupsOf } from '@/lib/fieldGroups';
import type { RunDetail } from '@/lib/runView';
import type { OutChip } from '@/lib/stepChips';
import type { StepPartModel } from '@/lib/stepPart';
import { declaredIn, FileLink } from '../SignsOffWith';
import { toViewLine } from './ViewLine';

/** A field of the closeout, as the step's part reads it. */
type Field = Exclude<StepPartModel['gave'], 'none'>['fields'][number];

/** What a field holds, on one line: how many a list has, a text as it is, any other value as JSON; whether there is none of it. */
const heldBy = (field: Field | undefined) => {
  if (field === undefined || !field.given) return { said: 'Not given', none: true };
  const { empty, count, text } = digestFieldOf(field);
  if (empty) return { said: 'Empty', none: true };
  return { said: text ?? (count === null ? JSON.stringify(field.value) : String(count)), none: false };
};

/** Who asked for a group's fields, and the schema file it asked by, linked where the board has a page of the run's workflow. */
function AskedBy({ by, page }: { by: OutputDeclarer; page: RunDetail['workflowPage'] }) {
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1 pb-2">
      <Label size="large" component="h3" colorRole="on-surface-variant" className="uppercase">
        Asked by
      </Label>
      <Body size="small" component="span" colorRole="on-surface-variant">
        {by.by}
      </Body>
      <Body size="medium" component="span" className="min-w-0 font-mono wrap-anywhere">
        {by.name}
      </Body>
      <Body size="medium" component="span" data-asked-file={by.file} className="min-w-0 font-mono wrap-anywhere">
        {page === null ? (
          by.file
        ) : (
          <FileLink folder={{ from: page.from, workflow: page.workflow, place: placeOfAddress(page) }} {...declaredIn(by)}>
            {by.file}
          </FileLink>
        )}
      </Body>
    </div>
  );
}

/**
 * The groups. They are their own container: from `@md/fields` a field's name and what it holds stand side by side, below that one over
 * the other.
 * @param props.page Where the board pages the run's workflow, null where it does not.
 * @param props.owners Who declares each field, as the closeout serves it.
 * @param props.gave What the step gave, whose fields these are.
 * @param props.outs The chips of what the step hands out, each with the fields it draws.
 * @param props.way The way to the step's views.
 */
export function WholeFields({
  page,
  owners,
  gave,
  outs,
  way,
}: {
  page: RunDetail['workflowPage'];
  owners: Readonly<Record<string, OutputDeclarer>>;
  gave: StepPartModel['gave'];
  outs: readonly OutChip[];
  way: ChipWay;
}) {
  const fields = gave === 'none' ? [] : gave.fields;
  return (
    <div className="@container/fields flex min-w-0 flex-col gap-8">
      {fieldGroupsOf(owners).map((group) => (
        <section key={group.by.by} aria-label={`Asked by ${group.by.by} ${group.by.name}`} data-asked-by={group.by.by} className="min-w-0">
          <AskedBy by={group.by} page={page} />
          <dl className="m-0 min-w-0">
            {group.fields.map((name) => {
              const { said, none } = heldBy(fields.find((field) => field.name === name));
              const chip = none ? undefined : outs.find((out) => out.holds.includes(name));
              return (
                <div
                  key={name}
                  data-asked-field={name}
                  className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-1 border-t border-outline-variant py-2 @md/fields:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] @md/fields:items-baseline"
                >
                  <Body size="medium" component="dt" className="min-w-0 font-mono wrap-anywhere">
                    {chip === undefined ? (
                      name
                    ) : (
                      <ToChip way={way} chip={chip.key} onFollow={toViewLine} className="underline">
                        {name}
                      </ToChip>
                    )}
                  </Body>
                  <Body
                    size="medium"
                    component="dd"
                    colorRole={none ? 'on-surface-variant' : 'on-surface'}
                    className="m-0 min-w-0 truncate"
                  >
                    {said}
                  </Body>
                </div>
              );
            })}
          </dl>
        </section>
      ))}
    </div>
  );
}
