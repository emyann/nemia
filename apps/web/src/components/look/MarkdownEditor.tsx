import { lazy, Suspense } from 'react';
import { Reading } from './Reading';
import { Skeleton } from '@/components/ui/ds';

import type { MarkdownEditorProps } from './MarkdownEditorView';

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
