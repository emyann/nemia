import { DiffLines } from '@/components/look';
import { Body, Button, Title } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import type { DiffRow } from '../../../../contracts/diff-rows.contract.ts';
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

/** One problem: where it is (a press to go to its line, or its step), its key, and the api's words. */
function One({ problem, step, onGoTo }: { problem: Problem; step: string; onGoTo: (line: number) => void }) {
  const line = problem.line;
  return (
    <li data-problem className="space-y-1 border-l-2 border-failure bg-surface-container px-3 py-2">
      <Body size="small" component="div" className="flex flex-wrap items-baseline gap-x-2">
        {line !== null && problem.step === step ? (
          <Button variant="text" size="xsmall" className="-ml-3" onPress={() => onGoTo(line)}>
            Line {line}
          </Button>
        ) : (
          <span className="font-medium">{problem.step ?? 'Whole workflow'}</span>
        )}
        <span className="font-mono text-on-surface-variant">{problem.reason}</span>
      </Body>
      <Body size="small" component="p" className="wrap-anywhere">
        <Said text={problem.message} />
      </Body>
    </li>
  );
}

/**
 * Nemia's check beside the editor: its word, the problems that belong to no line of this file first, then each problem on a line, from
 * the first down, with a press to go to it, then the changes since the file was read, and a line saying the check is the same everywhere.
 * It draws what the api answered and works out no suggestion.
 * @param props.word The check's status word.
 * @param props.failing Whether the word is a failure.
 * @param props.placed The problems, on a line of this file or above it.
 * @param props.step The step whose file is edited.
 * @param props.changes The lines added and removed since the file was read.
 * @param props.onGoTo Puts the editor's cursor on a line.
 */
export function StepCheck({
  word,
  failing,
  placed,
  step,
  changes,
  onGoTo,
}: {
  word: string;
  failing: boolean;
  placed: Placed;
  step: string;
  changes: readonly DiffRow[];
  onGoTo: (line: number) => void;
}) {
  const all = [...placed.above, ...placed.placed];
  return (
    <aside aria-label="Nemia's check" data-step-check className="min-w-0 space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <Title size="small" component="h2" className="uppercase tracking-wide">
          Nemia&apos;s check
        </Title>
        <Body size="small" component="span" role="status" data-check-word className={cn(failing && 'text-failure')}>
          {word}
        </Body>
      </div>
      {all.length > 0 && (
        <ul className="space-y-2">
          {all.map((problem, at) => (
            <One key={at} problem={problem} step={step} onGoTo={onGoTo} />
          ))}
        </ul>
      )}
      <section aria-label="Changes" data-changes className="space-y-2">
        <Title size="small" component="h3" className="uppercase tracking-wide">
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
