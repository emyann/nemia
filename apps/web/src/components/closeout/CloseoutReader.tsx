/**
 * A step's closeout read whole, over the page in the kit's modal side sheet: an outline of the closeout's own fields that hold something
 * (`outlineOf`), each with its count, then its replies and its values, and one part drawn at a time. The outline is a column of the kit's
 * tabs beside the part where the reader has room, and the kit's select above it where it has not (the reader's own container, since a
 * portaled sheet matches no page variant). A field left empty is not drawn and a note names it; so is a field the closeout did not give.
 */
import { useState } from 'react';
import { digestFieldOf, outlineOf, partTitle, type ReaderOutline, type ReaderPart } from '@/lib/closeoutDigest';
import { reasonWords } from '@/lib/waitLine';
import { whenWords } from '@/lib/runWords';
import type { StepView } from '@/lib/runView';
import type { StepPartModel } from '@/lib/stepPart';
import { Body, Label, Select, SelectItem, SideSheet, Tab, TabList, TabPanel, Tabs } from '@/components/ui/ds';
import { CutTag } from '@/components/look';
import { FieldWidgetView } from '../field/widgets/FieldWidgetView';
import { Replies } from '../step/Outcome';
import { Values } from '../run/Artifacts';

/** What the step gave, as its part's model has it. */
export type Gave = Exclude<StepPartModel['gave'], 'none'>;

/** A part's key in the outline: a field's name under `field:`, or `replies` or `values`. */
const keyOf = (part: ReaderPart) => (part.kind === 'field' ? `field:${part.field}` : part.kind);

/** The outline's parts in the order the reader draws them: its fields, then its replies, then its values. */
const partsOf = (outline: ReaderOutline) =>
  [
    ...outline.fields.map((f) => ({ kind: 'field' as const, field: f.field, count: f.count })),
    ...(outline.replies === null ? [] : [{ kind: 'replies' as const, count: outline.replies }]),
    ...(outline.values === null ? [] : [{ kind: 'values' as const, count: outline.values }]),
  ] satisfies ReaderPart[];

/** A part's title: a field's name in sentence case, `Replies` or `Values`. */
const titleOf = (part: ReaderPart) => (part.kind === 'field' ? partTitle(part.field) : part.kind === 'replies' ? 'Replies' : 'Values');

/** A part's label in the outline: its title, then its count where it has one. */
const labelOf = (part: ReaderPart) => (part.count === null ? titleOf(part) : `${titleOf(part)} ${part.count}`);

/** Names as a sentence's list, the first in sentence case: `Risks, worked out`. */
const namesOf = (names: readonly string[]) => names.map((name, i) => (i === 0 ? partTitle(name) : reasonWords(name))).join(', ');

/** The sheet's title: the thing's tag, where the step makes one, then which step and try it is of, and when its gate approved it. */
function ReaderTitle({ step, gave }: { step: StepView; gave: Gave }) {
  const [now] = useState(() => new Date());
  const approval = step.gate?.approval;
  return (
    <Body size="large" component="h2" className="flex min-w-0 flex-wrap items-center gap-2">
      {gave.thing !== null && (
        <CutTag edge>
          <Body size="small" component="span" className="px-2 font-mono">
            {gave.thing}
          </Body>
        </CutTag>
      )}
      <span className="min-w-0 break-words">
        from {step.name}
        {step.shown !== null && `, try ${step.shown}`}
        {approval && `. Approved at ${whenWords(new Date(approval.at), now)}`}
      </span>
    </Body>
  );
}

/** The reader of the step `step`'s closeout, `gave` being what its part's model says it gave; open while `isOpen`, closed by `onClose`. */
export function CloseoutReader({ step, gave, isOpen, onClose }: { step: StepView; gave: Gave; isOpen: boolean; onClose: () => void }) {
  return (
    <SideSheet
      variant="modal"
      isOpen={isOpen}
      onClose={onClose}
      title={<ReaderTitle step={step} gave={gave} />}
      className="sm:w-[min(48rem,calc(100vw-56px))]"
    >
      <ReaderBody step={step} gave={gave} />
    </SideSheet>
  );
}

/**
 * What the sheet holds: the outline of the closeout's parts and the one part picked, then the note of what is left undrawn.
 * @param props.step The step whose closeout is read.
 * @param props.gave What the step gave, as its part's model has it.
 */
export function ReaderBody({ step, gave }: { step: StepView; gave: Gave }) {
  const closeout = step.closeout;
  const replies = closeout?.replies ?? [];
  const outline = outlineOf(gave.fields.map(digestFieldOf), replies.length, gave.values.length);
  const parts = partsOf(outline);
  const [picked, pick] = useState<string | null>(null);
  const shown = parts.find((p) => keyOf(p) === picked) ?? parts[0];
  const key = shown ? keyOf(shown) : null;
  const choose = (next: unknown) => pick(String(next));
  return (
    <div data-closeout-reader={step.name} className="@container/reader flex min-w-0 flex-col gap-4">
      {shown === undefined || key === null ? (
        <Body size="medium" colorRole="on-surface-variant">
          Nothing was given.
        </Body>
      ) : (
        <Tabs
          orientation="vertical"
          selectedKey={key}
          onSelectionChange={choose}
          className="flex flex-col gap-4 @xl/reader:flex-row @xl/reader:items-start"
        >
          <TabList aria-label="Parts" className="hidden w-52 shrink-0 flex-col @xl/reader:flex after:hidden">
            {parts.map((part) => (
              <Tab key={keyOf(part)} id={keyOf(part)}>
                {labelOf(part)}
              </Tab>
            ))}
          </TabList>
          <Select aria-label="Part" value={key} onChange={choose} className="@xl/reader:hidden" data-reader-select>
            {parts.map((part) => (
              <SelectItem key={keyOf(part)} id={keyOf(part)} label={labelOf(part)} />
            ))}
          </Select>
          <TabPanel key={key} id={key} className="min-w-0 flex-1 py-0" data-reader-part={shown.kind === 'field' ? shown.field : shown.kind}>
            <Part part={shown} step={step} gave={gave} replies={replies} />
          </TabPanel>
        </Tabs>
      )}
      <Notes empty={outline.empty} missing={outline.missing} />
    </div>
  );
}

/** The one part drawn: a field by its widget, the replies, or the values. */
function Part({
  part,
  step,
  gave,
  replies,
}: {
  part: ReaderPart;
  step: StepView;
  gave: Gave;
  replies: ReadonlyArray<Record<string, unknown>>;
}) {
  const closeout = step.closeout;
  if (part.kind === 'replies')
    return (
      <div className="space-y-2">
        <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
          Replies
        </Label>
        <Replies replies={replies} />
      </div>
    );
  if (part.kind === 'values')
    return (
      <div className="space-y-2">
        <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
          Values
        </Label>
        <Values values={gave.values} />
      </div>
    );
  const field = gave.fields.find((f) => f.name === part.field);
  if (field === undefined) return null;
  return (
    <div className="space-y-3">
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        {partTitle(field.name)}
      </Label>
      <FieldWidgetView
        named={false}
        name={field.name}
        widget={field.widget}
        value={field.value}
        given={field.given}
        schema={closeout?.schema[field.name] ?? null}
        questions={closeout?.questions.find((q) => q.field === field.name)?.questions ?? null}
        budgets={step.gate?.budgets ?? null}
      />
    </div>
  );
}

/** What the reader leaves undrawn: the fields given empty, and those not given, named. */
function Notes({ empty, missing }: { empty: readonly string[]; missing: readonly string[] }) {
  if (empty.length === 0 && missing.length === 0) return null;
  return (
    <div className="space-y-1">
      {empty.length > 0 && (
        <Body size="small" colorRole="on-surface-variant" data-reader-note>
          {namesOf(empty)} {empty.length === 1 ? 'is' : 'are'} empty.
        </Body>
      )}
      {missing.length > 0 && (
        <Body size="small" data-missing className="text-yours">
          Not given: {namesOf(missing)}.
        </Body>
      )}
    </div>
  );
}
