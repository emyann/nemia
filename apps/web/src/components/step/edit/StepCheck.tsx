import { DiffLines, Moving, MovingGroup, useEmptied } from 'ui/parts';
import { Body, Button, Title } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import type { DiffRow } from 'ui/facts/diffRows';
import type { Placed, Problem } from '@/lib/stepEdit';

/** A problem's words, its backticked parts drawn as code. */
function Said({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/).map((part, at) =>
        part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
          <code key={at} className="bg-surface-container-highest px-1 font-mono">
            {part.slice(1, -1)}
          </code>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** What a press on a problem's fix does; null while no fix can be written: a check is out, or the text was typed since. */
type OnFix = ((problem: Problem) => void) | null;

/**
 * One problem: where it is (a press to go to its line, or its step), its key, the api's words, and what the api suggests: its fix as a
 * press that writes it, on a problem of this file's line alone, or its hint in words.
 */
function One({ problem, step, onGoTo, onFix }: { problem: Problem; step: string; onGoTo: (line: number) => void; onFix: OnFix }) {
  const line = problem.step === step ? problem.line : null;
  return (
    <div className="@container space-y-1 border-l-2 border-failure bg-surface-container px-3 py-2">
      <Body size="small" component="div" className="flex flex-wrap items-baseline gap-x-2">
        {line !== null ? (
          <Button variant="outlined" size="xsmall" onPress={() => onGoTo(line)}>
            Line {line}
          </Button>
        ) : (
          <span className="font-medium">{problem.step ?? 'Whole workflow'}</span>
        )}
        {problem.key !== null && <span className="font-mono text-on-surface-variant">{problem.key}</span>}
      </Body>
      <Body size="small" component="p" className="wrap-anywhere">
        <Said text={problem.message} />
      </Body>
      {line !== null && problem.fix !== null && (
        <Button variant="outlined" size="xsmall" isDisabled={onFix === null} onPress={() => onFix?.(problem)}>
          <span className="block max-w-[calc(100cqi-1.625rem)] truncate">Write {problem.fix}</span>
        </Button>
      )}
      {problem.hint !== null && (
        <Body size="small" component="p" colorRole="on-surface-variant" className="wrap-anywhere" data-hint>
          <Said text={problem.hint} />
        </Body>
      )}
    </div>
  );
}

/** Each problem with a key of its own: its step, its key and its words, and which of those alike it is, so one that stays keeps its row. */
const keyed = (problems: readonly Problem[]) =>
  problems.map((problem, at) => {
    const own = JSON.stringify([problem.step, problem.key, problem.message]);
    const alike = problems.slice(0, at).filter((p) => JSON.stringify([p.step, p.key, p.message]) === own).length;
    return { problem, id: `${own}${alike}` };
  });

/**
 * Nemia's check beside the editor: its word, the problems that belong to no line of this file first, then each problem on a line, from
 * the first down, with a press to go to it and the api's fix as a press that writes it, then the changes since the file was read, and a
 * line saying the check is the same everywhere. It draws what the api answered and works out no suggestion. A problem that goes folds, and
 * those under it close the gap.
 * @param props.word The check's status word.
 * @param props.failing Whether the word is a failure.
 * @param props.placed The problems, on a line of this file or above it.
 * @param props.step The step whose file is edited.
 * @param props.changes The lines added and removed since the file was read.
 * @param props.onGoTo Puts the editor's cursor on a line.
 * @param props.onFix Writes a problem's fix in the text; null while none can be written, which turns the presses off.
 */
export function StepCheck({
  word,
  failing,
  placed,
  step,
  changes,
  onGoTo,
  onFix,
}: {
  word: string;
  failing: boolean;
  placed: Placed;
  step: string;
  changes: readonly DiffRow[];
  onGoTo: (line: number) => void;
  onFix: OnFix;
}) {
  const all = [...placed.above, ...placed.placed];
  const { drawn: emptied, onExited } = useEmptied(all.length);
  return (
    <aside aria-label="Nemia's check" data-step-check className="min-w-0 space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <Title size="small" component="h2">
          Nemia&apos;s check
        </Title>
        <Body size="small" component="span" role="status" data-check-word className={cn(failing && 'text-failure')}>
          {word}
        </Body>
      </div>
      <ul hidden={emptied}>
        <MovingGroup onExited={onExited}>
          {keyed(all).map(({ problem, id }) => (
            <Moving key={id} as="li" moved="row" data-problem className="not-last:pb-2">
              <One problem={problem} step={step} onGoTo={onGoTo} onFix={onFix} />
            </Moving>
          ))}
        </MovingGroup>
      </ul>
      <section aria-label="Changes" data-changes className="space-y-2">
        <Title size="small" component="h3">
          Changes
        </Title>
        {changes.length === 0 ? (
          <Body size="small" component="p" colorRole="on-surface-variant">
            Nothing changed yet.
          </Body>
        ) : (
          <div className="max-h-80 overflow-auto border border-outline-variant">
            <DiffLines rows={changes} />
          </div>
        )}
      </section>
      <Body size="small" component="p" colorRole="on-surface-variant">
        Same check on every write: board, CLI, MCP, api.
      </Body>
    </aside>
  );
}
