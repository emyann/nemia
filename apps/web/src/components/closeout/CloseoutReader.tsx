/**
 * A step's closeout read whole, over the page in the kit's modal side sheet: an outline of the closeout's own fields that hold something
 * (`outlineOf`), each with its count, then its replies and its values, and one part drawn at a time. The outline is a column of the kit's
 * tabs beside the part from the `sm` breakpoint, where the sheet is at least 48rem wide, and the kit's select above it below that. The
 * sheet takes the width of the part it shows: each part has a most of its own on Tailwind's scale (`WIDE`). A field left empty is not
 * drawn and a note names it; so is a field the closeout did not give.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { digestFieldOf, outlineOf, partTitle, type ReaderOutline, type ReaderPart } from '@/lib/closeoutDigest';
import { laidOutIn } from '@/lib/laidOut';
import { reasonWords } from '@/lib/waitLine';
import { whenWords } from '@/lib/runWords';
import type { StepView } from '@/lib/runView';
import type { StepPartModel } from '@/lib/stepPart';
import { Body, Label, Select, SelectItem, SideSheet, Tab, TabList, TabPanel, Tabs } from '@/components/ui/ds';
import { focusRing } from '@/components/ui/ds/utils';
import { cn } from '@/lib/utils';
import { CutTag } from '@/components/look';
import type { View } from '@/lib/viewParts';
import { HeadingUnder } from '@/lib/headingUnder';
import { useViewContext } from '@/lib/useViewContext';
import type { ViewContext, ViewRun } from '@/lib/viewContext';
import { FieldWidgetView } from '../field/widgets/FieldWidgetView';
import { ViewNode } from './ViewNode';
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

/**
 * The reader of a step's closeout.
 * @param props.run The run's facts: its id, whether it was called off, and which steps wait on a person.
 * @param props.step The step whose closeout is read.
 * @param props.gave What the step gave, as its part's model has it.
 * @param props.at The field it opens at; none, and it opens at its start.
 * @param props.isOpen Whether it is open.
 * @param props.onClose Closes it.
 */
export function CloseoutReader({
  run,
  step,
  gave,
  at = null,
  isOpen,
  onClose,
}: {
  run: ViewRun;
  step: StepView;
  gave: Gave;
  at?: string | null;
  isOpen: boolean;
  onClose: () => void;
}) {
  return (
    <SideSheet
      variant="modal"
      isOpen={isOpen}
      onClose={onClose}
      title={<ReaderTitle step={step} gave={gave} />}
      className="sm:w-fit sm:max-w-[calc(100vw-56px)] sm:min-w-[min(48rem,calc(100vw-56px))]"
    >
      <ReaderBody key={at} run={run} step={step} gave={gave} at={at} />
    </SideSheet>
  );
}

/**
 * What the sheet holds: the outline of the closeout's parts and the one part picked, then the note of what is left undrawn.
 * @param props.run The run's facts: its id, whether it was called off, and which steps wait on a person.
 * @param props.step The step whose closeout is read.
 * @param props.gave What the step gave, as its part's model has it.
 * @param props.at The field it opens at; none, and it opens at its start.
 */
export function ReaderBody({ run, step, gave, at = null }: { run: ViewRun; step: StepView; gave: Gave; at?: string | null }) {
  const context = useViewContext(run, step, null);
  const closeout = step.closeout;
  return (
    <HeadingUnder value="h3">
      {closeout?.view?.source === 'authored' ? (
        <AuthoredBody step={step} gave={gave} at={at} replies={closeout.replies ?? []} context={context} />
      ) : (
        <TabbedBody step={step} gave={gave} at={at} context={context} />
      )}
    </HeadingUnder>
  );
}

/** A closeout drawn as its outline of parts and the one part picked, first the field `at`'s, as the default view has it. */
function TabbedBody({ step, gave, at, context }: { step: StepView; gave: Gave; at: string | null; context: ViewContext }) {
  const closeout = step.closeout;
  const replies = closeout?.replies ?? [];
  const outline = outlineOf(gave.fields.map(digestFieldOf), replies.length, gave.values.length);
  const parts = partsOf(outline);
  const [picked, pick] = useState(at === null ? null : `field:${at}`);
  const shown = parts.find((p) => keyOf(p) === picked) ?? parts[0];
  const key = shown ? keyOf(shown) : null;
  const choose = (next: unknown) => pick(String(next));
  return (
    <div data-closeout-reader={step.name} className="flex min-w-0 flex-col gap-4">
      {shown === undefined || key === null ? (
        <Body size="medium" colorRole="on-surface-variant">
          Nothing was given.
        </Body>
      ) : (
        <Tabs
          orientation="vertical"
          selectedKey={key}
          onSelectionChange={choose}
          className="flex flex-col gap-4 sm:flex-row sm:items-start"
        >
          <TabList aria-label="Parts" className="hidden w-52 shrink-0 flex-col after:hidden sm:flex">
            {parts.map((part) => (
              <Tab key={keyOf(part)} id={keyOf(part)}>
                {labelOf(part)}
              </Tab>
            ))}
          </TabList>
          <Select aria-label="Part" value={key} onChange={choose} className="sm:hidden" data-reader-select>
            {parts.map((part) => (
              <SelectItem key={keyOf(part)} id={keyOf(part)} label={labelOf(part)} />
            ))}
          </Select>
          <TabPanel key={key} id={key} className="min-w-0 flex-1 py-0" data-reader-part={shown.kind === 'field' ? shown.field : shown.kind}>
            <Part part={shown} step={step} gave={gave} replies={replies} context={context} />
          </TabPanel>
        </Tabs>
      )}
      <Notes empty={outline.empty} missing={outline.missing} />
    </div>
  );
}

/**
 * Scrolls the box that holds `body` to the field `field` drawn in it, that box alone and at once: `scrollIntoView` would move what is
 * around the sheet too, which is still coming in.
 */
function scrollToField(body: HTMLElement, field: string) {
  const drawn = [...body.querySelectorAll<HTMLElement>('[data-view-field]')].find((node) => node.dataset.viewField === field);
  let box = body.parentElement;
  while (box !== null && getComputedStyle(box).overflowY !== 'auto') box = box.parentElement;
  if (drawn === undefined || box === null) return;
  box.scrollTop += laidOutIn(box, drawn).top - parseFloat(getComputedStyle(box).paddingTop);
}

/**
 * A closeout whose step's author wrote its view, drawn whole: the view's nodes in the author's order, each field headed by its title,
 * then the replies and the values, then the note of what is left undrawn. It is the view's container, at a width of its own since a
 * container lends none to the sheet around it; a wide part scrolls inside its own box, the files take the whole width, and any other part
 * keeps a reading column (`ViewNode`). It takes the
 * focus, so the keyboard scrolls the sheet, which has no tabs here. Opened at a field (`at`), it starts scrolled to that field.
 */
function AuthoredBody({
  step,
  gave,
  at,
  replies,
  context,
}: {
  step: StepView;
  gave: Gave;
  at: string | null;
  replies: ReadonlyArray<Record<string, unknown>>;
  context: ViewContext;
}) {
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (body.current !== null && at !== null) scrollToField(body.current, at);
  }, [at]);
  const closeout = step.closeout;
  const view = closeout?.view as View | undefined;
  const outline = outlineOf(gave.fields.map(digestFieldOf), replies.length, gave.values.length);
  if (view === undefined) return null;
  return (
    <div
      ref={body}
      role="group"
      aria-label="Closeout"
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the sheet that scrolls it is reached by the keyboard
      tabIndex={0}
      data-closeout-reader={step.name}
      data-closeout-view="authored"
      className={cn('@container/view flex w-4xl max-w-full min-w-0 flex-col gap-6', focusRing())}
    >
      <ViewNode view={view} at={view.root} context={context} />
      {replies.length > 0 && (
        <div className="space-y-2">
          <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
            Replies
          </Label>
          <Replies replies={replies} />
        </div>
      )}
      {gave.values.length > 0 && (
        <div className="space-y-2">
          <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
            Values
          </Label>
          <Values values={gave.values} />
        </div>
      )}
      <Notes empty={outline.empty} missing={outline.missing} />
    </div>
  );
}

/**
 * The widgets drawn as wide as what they hold, up to Tailwind's `6xl`: rows, JSON and a change's diff, which a reading column
 * would cut. Any other
 * part keeps a reading column (`lg`), and the sheet takes the width of the part it shows, never past the window.
 */
const WIDE: ReadonlySet<string> = new Set(['record', 'json', 'changes']);

/**
 * The width a field's widget is drawn at. The items lay out by their own container, which has no width of its own to lend a box as wide as
 * what it holds, so they are given one.
 * @param widget The field's widget.
 */
const widthOf = (widget: string) => (widget === 'items' ? 'w-4xl max-w-full' : WIDE.has(widget) ? 'w-max max-w-6xl' : 'max-w-lg');

/** The one part drawn: a field by its widget, the replies, or the values. */
function Part({
  part,
  step,
  gave,
  replies,
  context,
}: {
  part: ReaderPart;
  step: StepView;
  gave: Gave;
  replies: ReadonlyArray<Record<string, unknown>>;
  context: ViewContext;
}) {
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
    <div
      className={`space-y-3 ${widthOf(field.widget)}`}
      data-reader-wide={field.widget === 'items' || WIDE.has(field.widget) ? '' : undefined}
    >
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        {partTitle(field.name)}
      </Label>
      <FieldWidgetView field={field} view={step.closeout?.view as View | undefined} context={context} />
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
