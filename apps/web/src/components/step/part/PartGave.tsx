/**
 * What a step gave, of the try its part shows: in the modal the digest of its closeout (`CloseoutDigest`, whose link leads to the
 * step's page), then the files it named in the look's frame, and one fold counting the files it left
 * unnamed, which are read once it is open (`StepFiles`). On the graph's node, the first of them on one line.
 */
import type { RunDetail, StepView } from '@/lib/runView';
import { fileKey } from 'ui/facts/fileKey';
import { anyUnnamed, unnamedSaid, type PartGave as Gave, type PartSize } from '@/lib/stepPart';
import { StepFiles } from '../../run/StepFiles';
import { useViewContext } from '@/lib/useViewContext';
import type { ViewRun } from '@/lib/viewContext';
import { CloseoutDigest } from '../../closeout/CloseoutDigest';
import { FileName, Files } from 'ui/parts';
import { Fold } from '@/components/look';
import { Body, Label } from 'ui/ds';

/** A value on one line: a string as it is, anything else as its JSON. */
const lineOf = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/** The first of what the step gave, on one line: its first field given, else its first file, else its first value. */
function First({ gave }: { gave: Gave }) {
  const field = gave.fields.find((f) => f.given);
  const file = gave.files[0];
  const value = gave.values[0];
  const said = field ? (
    `${field.name}: ${lineOf(field.value)}`
  ) : file ? (
    <FileName name={fileKey(file)} />
  ) : value ? (
    `${value.name}: ${value.value}`
  ) : gave.fields[0] ? (
    `${gave.fields[0].name}: —`
  ) : null;
  if (said === null) return null;
  return (
    <Body
      size="small"
      colorRole="on-surface-variant"
      data-part-gave="S"
      title={typeof said === 'string' ? said : undefined}
      className="truncate font-mono"
    >
      {said}
    </Body>
  );
}

/**
 * What the step `step` gave of its shown try (`gave`), at `size`: in the modal the digest of its closeout, then its files.
 * @param props.run The run.
 * @param props.step The step.
 * @param props.gave What it gave, as its part's model has it.
 * @param props.size The size it is drawn at.
 */
export function PartGave({
  run,
  step,
  gave,
  size,
}: {
  run: ViewRun & Pick<RunDetail, 'factory'>;
  step: StepView;
  gave: Gave;
  size: PartSize;
}) {
  const context = useViewContext(run, step, null);
  if (size === 'S') return <First gave={gave} />;
  return (
    <Body size="medium" component="div" className="contents">
      <section data-part-gave={size} aria-label="What it gave" className="min-w-0 space-y-3">
        <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
          Gave
        </Label>
        <CloseoutDigest run={run} step={step} gave={gave} />
        {gave.files.length > 0 && <Files context={context} which="handed" />}
        {anyUnnamed(gave.unnamed) && (
          <Fold name="unnamed" title={unnamedSaid(gave.unnamed)}>
            <StepFiles run={run.id} step={step} />
          </Fold>
        )}
      </section>
    </Body>
  );
}
