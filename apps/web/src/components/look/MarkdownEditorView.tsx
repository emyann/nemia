import { useEffect, useRef, useState, type ReactNode } from 'react';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { yamlFrontmatter } from '@codemirror/lang-yaml';
import { HighlightStyle, Language, LanguageSupport, defineLanguageFacet, syntaxHighlighting } from '@codemirror/language';
import { type Diagnostic, lintGutter, setDiagnostics } from '@codemirror/lint';
import { Compartment, EditorState, type Extension, RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
  MatchDecorator,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { parser } from '@lezer/markdown';
import { Body, Segment, SegmentedButton } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';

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

/**
 * Markdown as Lezer reads it, with no language of its own inside a fence: `@codemirror/lang-markdown` would bring the HTML, CSS and
 * JavaScript grammars along, which a step's file does not need.
 */
const markdown = new LanguageSupport(
  new Language(defineLanguageFacet({ commentTokens: { block: { open: '<!--', close: '-->' } } }), parser, [], 'markdown'),
);

/** A segment's words on one line, with no check mark before them. */
const SEGMENT = { icon: 'hidden', label: 'flex items-center gap-2 whitespace-nowrap' } as const;

/** The editor's line height and the lines it shows before it scrolls inside itself. */
const LINE = 21;
const LINES_SHOWN = 34;

/** The board's colours, by the kit's CSS roles: the editor adds no hue of its own. */
const theme = EditorView.theme({
  '&': {
    color: 'var(--md-sys-color-on-surface)',
    backgroundColor: 'transparent',
    fontFamily: "'JetBrains Mono', ui-monospace, monospace",
    fontSize: 'inherit',
    maxHeight: `${LINE * LINES_SHOWN}px`,
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { overflow: 'auto', lineHeight: `${LINE}px`, fontFamily: 'inherit' },
  '.cm-content': { caretColor: 'var(--md-sys-color-on-surface)', padding: '0' },
  '.cm-line': { padding: '0 12px 0 8px' },
  '.cm-cursor': { borderLeftColor: 'var(--md-sys-color-on-surface)' },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    color: 'var(--md-sys-color-on-surface-variant)',
    border: 'none',
  },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 8px 0 4px', minWidth: '2.5em' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--md-sys-color-on-surface)' },
  '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
    backgroundColor: 'color-mix(in srgb, var(--md-sys-color-on-surface) 20%, transparent)',
  },
  '.cm-frontmatter': { backgroundColor: 'var(--md-sys-color-surface-container)' },
  '.cm-changed': { boxShadow: 'inset 2px 0 0 var(--md-sys-color-on-surface)' },
  '.cm-boxed': { outline: '1px solid var(--md-sys-color-outline-variant)' },
  '.cm-lintRange-error': {
    backgroundImage: 'none',
    textDecoration: 'underline wavy var(--meaning-failure)',
    textUnderlineOffset: '3px',
  },
  '.cm-gutter-lint': { width: '1em' },
  '.cm-lint-marker': { backgroundImage: 'none', content: '""', width: '6px', height: '6px', marginTop: '7px' },
  '.cm-lint-marker-error': { backgroundColor: 'var(--meaning-failure)' },
  '.cm-tooltip': {
    backgroundColor: 'var(--md-sys-color-surface-container-high)',
    border: '1px solid var(--md-sys-color-outline-variant)',
    color: 'var(--md-sys-color-on-surface)',
  },
});

/** What each part of the text is drawn in: weight and the kit's roles, so the file reads as source. */
const highlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '700' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: [tags.monospace, tags.processingInstruction], backgroundColor: 'var(--md-sys-color-surface-container-highest)' },
  { tag: [tags.propertyName, tags.definition(tags.propertyName)], fontWeight: '600' },
  { tag: [tags.meta, tags.comment, tags.contentSeparator], color: 'var(--md-sys-color-on-surface-variant)' },
  { tag: tags.link, textDecoration: 'underline' },
]);

/** The lines of the frontmatter, between the first `---` and the next, as line decorations. */
function frontmatterLines(view: EditorView) {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc;
  if (doc.lines > 0 && doc.line(1).text.trim() === '---') {
    for (let n = 1; n <= doc.lines; n++) {
      builder.add(doc.line(n).from, doc.line(n).from, Decoration.line({ class: 'cm-frontmatter' }));
      if (n > 1 && doc.line(n).text.trim() === '---') break;
    }
  }
  return builder.finish();
}

/** The numbers of the lines of `text` that no line of `base` is: a line a person wrote or changed. */
function changedLines(text: string, base: string) {
  const known = new Map<string, number>();
  for (const line of base.split('\n')) known.set(line, (known.get(line) ?? 0) + 1);
  const changed = new Set<number>();
  text.split('\n').forEach((line, at) => {
    const left = known.get(line) ?? 0;
    if (left > 0) known.set(line, left - 1);
    else changed.add(at + 1);
  });
  return changed;
}

/** A compartment each, so the props reconfigure them without making the view again. */
const editable = new Compartment();
const boxing = new Compartment();
const barring = new Compartment();

/** The plugin that draws the frontmatter's ground; it reads the document again on each change. */
const frontmatterGround = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = frontmatterLines(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged) this.decorations = frontmatterLines(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

/** The plugin that boxes each match of `pattern`. */
const boxes = (pattern: string | undefined) => {
  if (!pattern) return [] satisfies Extension;
  const decorator = new MatchDecorator({ regexp: new RegExp(pattern, 'g'), decoration: Decoration.mark({ class: 'cm-boxed' }) });
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = decorator.createDeco(view);
      }
      update(update: ViewUpdate) {
        this.decorations = decorator.updateDeco(update, this.decorations);
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
};

/** The bar on the lines of the text that differ from `base`. */
const bars = (base: string | undefined) =>
  base === undefined
    ? ([] satisfies Extension)
    : EditorView.decorations.compute(['doc'], (state) => {
        const changed = changedLines(state.doc.toString(), base);
        const builder = new RangeSetBuilder<Decoration>();
        for (const n of [...changed].sort((a, b) => a - b)) {
          if (n <= state.doc.lines) builder.add(state.doc.line(n).from, state.doc.line(n).from, Decoration.line({ class: 'cm-changed' }));
        }
        return builder.finish();
      });

/** The diagnostics of the problems: each on its line, from its column over the word there, or the line's start to its end. */
const diagnosticsOf = (state: EditorState, problems: NonNullable<MarkdownEditorProps['problems']>) =>
  problems
    .filter((problem) => problem.line >= 1 && problem.line <= state.doc.lines)
    .map((problem) => {
      const line = state.doc.line(problem.line);
      const from = Math.min(line.to, line.from + Math.max(0, (problem.column ?? 1) - 1));
      const word = /^[^\s:,[\]{}]+/.exec(line.text.slice(from - line.from))?.[0].length ?? 0;
      return { from, to: word > 0 ? from + word : line.to, severity: 'error', message: problem.message } satisfies Diagnostic;
    });

/** The extensions a view starts with: its editing, language, look and the listener that tells the caller and the foot of a change. */
const startOf = (changed: (next: string) => void, seen: (line: number, lines: number) => void) => [
  lineNumbers(),
  highlightActiveLine(),
  history(),
  keymap.of([...defaultKeymap, ...historyKeymap]),
  yamlFrontmatter({ content: markdown }),
  syntaxHighlighting(highlight),
  lintGutter(),
  theme,
  frontmatterGround,
  editable.of([]),
  boxing.of([]),
  barring.of([]),
  EditorView.updateListener.of((update) => {
    if (update.docChanged) changed(update.state.doc.toString());
    if (update.selectionSet || update.docChanged)
      seen(update.state.doc.lineAt(update.state.selection.main.head).number, update.state.doc.lines);
  }),
];

/**
 * The CodeMirror view in `host`, made once with `text`: `onText` hears each change that is not the text the caller gave.
 * @param text The text, whole.
 * @param onText Called with the whole text after a change a person makes.
 */
function useView(text: string, onText: (text: string) => void) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const changed = useRef(onText);
  const shown = useRef(text);
  const [place, setPlace] = useState({ line: 1, lines: text.split('\n').length });
  useEffect(() => {
    changed.current = onText;
    shown.current = text;
  });
  useEffect(() => {
    if (!host.current) return;
    const made = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: text,
        extensions: startOf(
          (next) => next !== shown.current && changed.current(next),
          (line, lines) => setPlace({ line, lines }),
        ),
      }),
    });
    view.current = made;
    return () => {
      made.destroy();
      view.current = null;
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the view is made once; `text` and the rest reach it in `useViewProps`
  }, []);
  return { host, view, ...place };
}

/**
 * What a view takes of its props after it is made: the text a caller gave in place of the one typed, its editing, its pattern and bar,
 * its problems, and the line it is sent to.
 */
function useViewProps(view: React.RefObject<EditorView | null>, props: MarkdownEditorProps, wrote: () => void) {
  const { text, readOnly = false, boxed, base, name, problems = [], goTo } = props;
  useEffect(() => {
    const made = view.current;
    if (made && made.state.doc.toString() !== text) made.dispatch({ changes: { from: 0, to: made.state.doc.length, insert: text } });
  }, [view, text]);
  useEffect(() => {
    view.current?.dispatch({
      effects: [
        editable.reconfigure([
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
          EditorView.contentAttributes.of({ 'aria-label': name, tabindex: '0' }),
        ]),
        boxing.reconfigure(boxes(boxed)),
        barring.reconfigure(bars(base)),
      ],
    });
  }, [view, readOnly, boxed, base, name]);
  useEffect(() => {
    const made = view.current;
    if (made) made.dispatch(setDiagnostics(made.state, diagnosticsOf(made.state, problems)));
  }, [view, problems, text]);
  useEffect(() => {
    const made = view.current;
    if (!made || goTo === undefined || goTo.line < 1 || goTo.line > made.state.doc.lines) return;
    wrote();
    const from = made.state.doc.line(goTo.line).from;
    made.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: 'center' }) });
    made.focus();
  }, [view, goTo, wrote]);
}

/** The editor's head: the file's mark and name with a dot while changed, then Write and Read, or the word Source for a file only read. */
function EditorHead({
  glyph,
  name,
  dirty,
  readOnly,
  reading,
  canRead,
  onMode,
}: {
  glyph: ReactNode;
  name: string;
  dirty: boolean;
  readOnly: boolean;
  reading: boolean;
  canRead: boolean;
  onMode: (mode: 'write' | 'read') => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant px-3 py-2">
      <Body size="small" component="div" className="flex min-w-0 items-center gap-2 font-mono">
        <span aria-hidden className="shrink-0">
          {glyph}
        </span>
        <span className="min-w-0 truncate" data-editor-name>
          {name}
        </span>
        {dirty && <span aria-label="Changed" role="img" className="size-1.5 shrink-0 rounded-full bg-on-surface" data-dirty />}
      </Body>
      {readOnly ? (
        <Body size="small" component="span" className="text-on-surface-variant">
          Source
        </Body>
      ) : (
        <SegmentedButton
          aria-label="View"
          className="w-auto"
          disallowEmptySelection
          selectedKeys={[reading ? 'read' : 'write']}
          onSelectionChange={(keys) => onMode([...keys][0] === 'read' ? 'read' : 'write')}
        >
          <Segment id="write" classNames={SEGMENT} className="flex-none basis-auto">
            Write
          </Segment>
          <Segment id="read" isDisabled={!canRead} classNames={SEGMENT} className="flex-none basis-auto">
            Read
          </Segment>
        </SegmentedButton>
      )}
    </div>
  );
}

/** The editor's foot: the check's word, the line the cursor is on, the language and the line count. */
function EditorFoot({ status, line, lines }: { status: MarkdownEditorProps['status']; line: number; lines: number }) {
  return (
    <Body
      size="small"
      component="div"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-outline-variant px-3 py-1.5 text-on-surface-variant"
    >
      <span className="flex flex-wrap items-center gap-x-4">
        {status && (
          <span data-editor-status className={cn(status.ink === 'failure' && 'text-failure')}>
            {status.word}
          </span>
        )}
        <span data-editor-line>Line {line}</span>
      </span>
      <span className="flex gap-x-4">
        <span>Markdown</span>
        <span data-editor-lines>{lines} lines</span>
      </span>
    </Body>
  );
}

/**
 * The editor's body, on CodeMirror 6: only `MarkdownEditor`'s `import()` reaches this file, so the chunk that holds CodeMirror is read
 * when the editor first draws.
 * @param props The editor's props (`MarkdownEditorProps`).
 */
export function MarkdownEditorView(props: MarkdownEditorProps) {
  const { name, glyph, text, onText, readOnly = false, dirty = false, status, read } = props;
  const { host, view, line, lines } = useView(text, onText);
  const [mode, setMode] = useState<'write' | 'read'>('write');
  const reading = mode === 'read' && read !== undefined;
  useViewProps(view, props, () => setMode('write'));
  return (
    <div data-markdown-editor className="@container/editor min-w-0 border border-outline-variant bg-background">
      <EditorHead
        glyph={glyph}
        name={name}
        dirty={dirty}
        readOnly={readOnly}
        reading={reading}
        canRead={read !== undefined}
        onMode={setMode}
      />
      <Body size="small" component="div" className="contents font-mono">
        <div ref={host} data-editor-text hidden={reading} className="min-w-0 overflow-hidden py-1" />
      </Body>
      {reading && (
        <div data-editor-read className="min-w-0 p-3">
          {read}
        </div>
      )}
      <EditorFoot status={status} line={line} lines={lines} />
    </div>
  );
}
