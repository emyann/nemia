import { lazy, Suspense, type ReactNode } from 'react';
import { Reading } from './Reading';
import { Skeleton } from '@/components/ui/ds';

/** One problem to mark: the line it is on and its place in it, and its words; the editor puts it on that line and keeps it in its list. */
export type EditorProblem = { line: number; column: number | null; message: string };

/** What the editor's foot says of the check: its word, and the ink it is in. */
export type EditorStatus = { word: string; ink: 'rest' | 'failure' };

export type MarkdownEditorProps = {
  /** The file's name, which the header says. */
  name: string;
  /** The mark before the name. */
  glyph: ReactNode;
  /** The text, whole. A text given that differs from the one typed replaces it. */
  text: string;
  /** What the text was before it was typed on: the lines that differ from it are barred. */
  base?: string;
  /** Called with the whole text after each change a person makes. */
  onText: (text: string) => void;
  /** Whether the text is read and not typed on: the header says Source in place of Write and Read. */
  readOnly?: boolean;
  /** The problems of the last check, each put on its line. */
  problems?: readonly EditorProblem[];
  /** A pattern (a regular expression's source) whose matches are drawn boxed. */
  boxed?: string;
  /** A line to put the cursor on and show; a new `at` moves it again to the same line. */
  goTo?: { line: number; at: number };
  /** Whether the text differs from what was read: a dot after the name. */
  dirty?: boolean;
  /** The word of the check and its ink. */
  status?: EditorStatus;
  /** What Read draws in place of the text; with none, Read is off. */
  read?: ReactNode;
};

const View = lazy(() => import('./MarkdownEditorView').then((m) => ({ default: m.MarkdownEditorView })));

/**
 * What the editor draws while its code is read: its frame and its lines, the shape of what comes.
 */
function Waiting() {
  return (
    <Reading label="Reading the editor…" className="border border-outline-variant" at="now">
      <Skeleton className="h-10 w-full" />
      <div className="flex flex-col gap-2 p-3">
        {['w-1/3', 'w-2/3', 'w-1/2', 'w-3/4', 'w-1/4', 'w-1/2'].map((width, at) => (
          <Skeleton key={at} className={`h-4 ${width}`} />
        ))}
      </div>
    </Reading>
  );
}

/**
 * The look's text editor for a markdown file with frontmatter, on CodeMirror 6, themed to the board's colours: line numbers, the
 * frontmatter set apart, the problems of a check marked on their lines, a changed line barred, a pattern boxed. Its code is another
 * chunk, read when the editor first draws (`MarkdownEditorView`, the one file that imports CodeMirror); the check is the caller's.
 * It names no workflow or step.
 * @param props The editor's props (`MarkdownEditorProps`).
 */
export function MarkdownEditor(props: MarkdownEditorProps) {
  return (
    <Suspense fallback={<Waiting />}>
      <View {...props} />
    </Suspense>
  );
}
