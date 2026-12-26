/**
 * What a step gave, of the try its part shows: at M and L the digest of its closeout (`CloseoutDigest`, which opens the reader of every
 * field, reply and value), then the files it named in the look's frame, and one fold counting the files it left
 * unnamed, each a chip that opens the viewer's sheet. On the graph's node, the first of them on one line.
 */
import type { StepView } from '@/lib/runView';
import type { ViewRun } from '@/lib/viewContext';
import { fileKey, stepFilesOf, type PartSize, type StepPartModel } from '@/lib/stepPart';
import { Artifacts, FileChips } from '../../run/Artifacts';
import { CloseoutDigest } from '../../closeout/CloseoutDigest';
import { Fold } from './Fold';
import { Body, Label } from '@/components/ui/ds';

/** What the step gave, as its part's model has it. */
type Gave = Exclude<StepPartModel['gave'], 'none'>;

/** A value on one line: a string as it is, anything else as its JSON. */
const lineOf = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/** The first of what the step gave, on one line: its first field given, else its first file, else its first value. */
function First({ gave }: { gave: Gave }) {
  const field = gave.fields.find((f) => f.given);
  const file = gave.files[0];
  const value = gave.values[0];
  const said = field
    ? `${field.name}: ${lineOf(field.value)}`
    : file
      ? fileKey(file)
      : value
        ? `${value.name}: ${value.value}`
        : gave.fields[0]
          ? `${gave.fields[0].name}: —`
          : null;
  if (said === null) return null;
  return (
    <Body size="small" colorRole="on-surface-variant" data-part-gave="S" title={said} className="truncate font-mono">
      {said}
    </Body>
  );
}

/**
 * What the step `step` gave of its shown try (`gave`), at `size`: at M and L the digest of its closeout, then its files.
 * @param props.run The run's facts, as the reader takes them.
 * @param props.step The step.
 * @param props.gave What it gave, as its part's model has it.
 * @param props.size The size it is drawn at.
 * @param props.title The heading, Gave by default.
 */
export function PartGave({
  run,
  step,
  gave,
  size,
  title = 'Gave',
}: {
  run: ViewRun;
  step: StepView;
  gave: Gave;
  size: PartSize;
  title?: string;
}) {
  if (size === 'S') return <First gave={gave} />;
  const unnamed = stepFilesOf(step).unnamed;
  return (
    <Body size="medium" component="div" className="contents">
      <section data-part-gave={size} aria-label="What it gave" className="min-w-0 space-y-3">
        <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
          {title}
        </Label>
        <CloseoutDigest run={run} step={step} gave={gave} />
        {gave.files.length > 0 && <Artifacts artifacts={gave.files} run={run.id} step={step.name} />}
        {gave.unnamed > 0 && (
          <Fold name="unnamed" title={`${gave.unnamed} ${gave.unnamed === 1 ? 'file' : 'files'} it did not name`}>
            <FileChips files={unnamed} run={run.id} step={step.name} />
          </Fold>
        )}
      </section>
    </Body>
  );
}
