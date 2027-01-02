import type { ReactNode } from 'react';
import type { DiffRow } from '../../contracts/diff-rows.contract.ts';
import { Body } from '../ds/index.ts';
import { squaresOf } from '../facts/diffSquares.ts';
import { cn } from '../ds/utils.ts';
import { HiddenText } from './HiddenText.tsx';

/** The mark of a row in its own column, none for a kept row, a header or a run left out. */
const MARK: Record<DiffRow['kind'], string> = { added: '+', removed: '−', context: '', hunk: '', meta: '' };

/** What a row says to a person who cannot see its band: the words for its mark. */
const SAID: Partial<Record<DiffRow['kind'], string>> = { added: 'added: ', removed: 'removed: ' };

/** How each kind of row is drawn: a band of a diff's tint for a line that was added or removed, the quiet rungs for the rest. */
const ROW: Record<DiffRow['kind'], string> = {
  added: 'bg-diff-added',
  removed: 'bg-diff-removed',
  context: '',
  hunk: 'bg-surface-container text-on-surface-variant',
  meta: 'font-semibold text-on-surface-variant',
};

/** The colour of a row's mark, and of the band under the words that changed inside it. */
const TINT: Partial<Record<DiffRow['kind'], { mark: string; word: string }>> = {
  added: { mark: 'text-diff-added-mark', word: 'bg-diff-added-word' },
  removed: { mark: 'text-diff-removed-mark', word: 'bg-diff-removed-word line-through decoration-diff-removed-mark' },
};

/**
 * One item of a list drawn beside the list it replaces, or is replaced by: struck on the rose band where it goes, underlined on the green
 * one where it comes, as `del` and `ins`, so neither rests on its colour.
 * @param props.change Whether the item comes or goes.
 * @param props.children The item's text.
 */
export function DiffItem({ change, children }: { change: 'added' | 'removed'; children: ReactNode }) {
  if (change === 'removed') return <del className={TINT.removed?.word}>{children}</del>;
  return <ins className={cn(TINT.added?.word, 'underline decoration-diff-added-mark underline-offset-2')}>{children}</ins>;
}

/** A line number, in its own column, which a selection of the text leaves out. */
function LineNumber({ of }: { of: number | null }) {
  return <span className="text-right tabular-nums text-on-surface-variant select-none">{of}</span>;
}

/** One row of a diff: its numbers, its mark and its text, its changed words on a stronger band and each hidden character as its code. */
function Row({ row, numbered }: { row: DiffRow; numbered: boolean }) {
  const tint = TINT[row.kind];
  return (
    <div
      data-line={row.kind}
      data-was={row.was ?? undefined}
      data-now={row.now ?? undefined}
      className={cn('col-span-full grid grid-cols-subgrid items-baseline px-2', ROW[row.kind])}
    >
      {numbered && <LineNumber of={row.was} />}
      {numbered && <LineNumber of={row.now} />}
      <span className={cn('select-none text-center', tint?.mark)}>
        <span aria-hidden>{MARK[row.kind]}</span>
        {SAID[row.kind] && <span className="sr-only">{SAID[row.kind]}</span>}
      </span>
      <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
        {row.words.length === 0 && ' '}
        {row.words.map((word, at) =>
          word.changed && tint ? (
            <span key={at} data-word-lit className={tint.word}>
              <HiddenText text={word.text} />
            </span>
          ) : (
            <HiddenText key={at} text={word.text} />
          ),
        )}
      </span>
    </div>
  );
}

/**
 * A diff's rows on a well: green bands for what was added, rose for what was removed, the words that changed inside a line on a stronger
 * band, and the mark in a column of its own, never in the text. With `numbered`, each row says where it was and where it is now. Long
 * lines wrap inside the column, and a row keeps its own indentation.
 */
export function DiffLines({ rows, numbered = true }: { rows: readonly DiffRow[]; numbered?: boolean }) {
  return (
    <Body size="small" component="div" className="contents">
      <div
        data-diff-lines
        className={cn(
          'grid gap-x-2 border-t border-outline-variant bg-surface-container-lowest py-1 font-mono leading-snug',
          numbered ? 'grid-cols-[auto_auto_1.25ch_minmax(0,1fr)]' : 'grid-cols-[1.25ch_minmax(0,1fr)]',
        )}
      >
        {rows.map((row, at) => (
          <Row key={at} row={row} numbered={numbered} />
        ))}
      </div>
    </Body>
  );
}

/** A diff's counts: the lines added in the added tint's mark, the lines removed in the removed tint's, and a zero in grey. */
export function DiffCount({ added, removed }: { added: number; removed: number }) {
  return (
    <span data-diff-count className="shrink-0 font-mono tabular-nums">
      <span className={added > 0 ? 'text-diff-added-mark' : 'text-on-surface-variant'}>+{added}</span>{' '}
      <span className={removed > 0 ? 'text-diff-removed-mark' : 'text-on-surface-variant'}>−{removed}</span>
    </span>
  );
}

/**
 * A diff's lines as five squares, each count's share of them in its tint's mark and the rest in the quiet rung (`squaresOf`): the bar of
 * an object chip. It says nothing aloud: `DiffCount` beside it says the numbers.
 * @param props.added The lines added.
 * @param props.removed The lines removed.
 */
export function DiffSquares({ added, removed }: { added: number; removed: number }) {
  const shared = squaresOf(added, removed);
  const squares = [0, 1, 2, 3, 4].map((at) => (at < shared.added ? 'added' : at < shared.added + shared.removed ? 'removed' : 'rest'));
  return (
    <span aria-hidden="true" data-diff-squares className="inline-flex gap-px">
      {squares.map((square, at) => (
        <span
          key={at}
          data-square={square}
          className={cn(
            'size-1.5',
            square === 'added' ? 'bg-diff-added-mark' : square === 'removed' ? 'bg-diff-removed-mark' : 'bg-outline-variant',
          )}
        />
      ))}
    </span>
  );
}

/**
 * A diff's lines as a bar, the added part in the added mark and the removed part in the removed mark, each a percentage of the track.
 * `label` is what a person who cannot see it is told.
 */
export function DiffBar({ added, removed, label }: { added: number; removed: number; label: string }) {
  return (
    <span data-bar role="img" aria-label={label} className="flex h-2 w-full overflow-hidden bg-surface-container-highest">
      <span data-added className="h-full bg-diff-added-mark" style={{ width: `${added}%` }} />
      <span data-removed className="h-full bg-diff-removed-mark" style={{ width: `${removed}%` }} />
    </span>
  );
}
