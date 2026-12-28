/**
 * The body of the viewer's sheet: the files of its step, or those its gate asks a yes for, in a tree (`FileTree`, `runFileRows`) and
 * beside it the file the address names, a picture or a pair in the look's frame with the other pictures under it, any other file in the
 * board's one reader (`FileView`), as `runFileOpens` says. Another file chosen, in the tree, by the strip or by an arrow, takes the
 * address's place, so Back still closes the sheet. Loaded when a file is opened, so no page's first load holds it; the sheet around it is
 * `ViewerSheet`.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { extensionOf, languageOf, treeWordOf } from '@/lib/fileForms';
import { type FileFacts, fileNamed, filesShown } from '@/lib/filesShown';
import { owedFiles } from '@/lib/gateOwed';
import { bytesWord, factsOfFile, runFileOpens, runFileRows } from '@/lib/runFiles';
import { type StepView, useRunRead, useStepsRead } from '@/lib/runView';
import { fileKey, stepFilesOf } from '@/lib/stepPart';
import { useFileRead } from '@/lib/useFileRead';
import { type ViewedAt, viewOpened, viewValue } from '@/lib/viewAddress';
import { Body } from '@/components/ui/ds';
import { FilesFrame, FileTree, FileView, Glyph, type FileContent } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Markdown } from '../markdown/Markdown';
import { FileReading } from './FileReading';

/** The files the sheet lists: the step's own, or those its gate asks a yes for; none for a step the run has not. */
const filesOf = (step: StepView | undefined, of: ViewedAt['of']) => {
  if (!step) return [];
  if (of === 'gate') return owedFiles(step.gate?.files?.items ?? []);
  const { named, unnamed } = stepFilesOf(step);
  return [...named, ...unnamed];
};

/** Why there is no file at the address, and what to do: the gate's own words where it has not read its files. */
const missing = ({ of, path }: ViewedAt, step: StepView | undefined) =>
  of === 'step'
    ? `No file ${path}. Reopen it from the step.`
    : (step?.gate?.files?.message ?? `The gate no longer lists ${path}. Open the run to see what it asks.`);

/**
 * The file `at` names in the run `run`, beside the files it stands among: that step alone read for a step's, and the run alone for a
 * gate's, which it lists itself.
 */
export function ViewedFile({ run, at }: { run: string; at: ViewedAt }) {
  const { path } = at;
  const { view: plain, error: runError } = useRunRead(run);
  const { view, error: stepError } = useStepsRead(run, plain, at.of === 'step' ? [at.step] : []);
  const error = runError ?? stepError;
  const step = view?.steps.find((s) => s.name === at.step);
  const files: readonly FileFacts[] = filesOf(step, at.of);
  const file = fileNamed(files, path);
  return (
    <div data-viewer-sheet={viewValue(at)} className="@container/viewer">
      {!view && error ? (
        <ReadTrouble what={path} error={error} />
      ) : !view ? (
        <FileReading name={path} />
      ) : !file ? (
        <Body size="medium" data-viewer="missing" className="text-failure">
          {missing(at, step)}
        </Body>
      ) : (
        <Opened at={at} files={files} file={file} />
      )}
    </div>
  );
}

/**
 * The tree of the files and the file that is open, side by side, the tree in a box of its own that scrolls; one over the other
 * where the sheet is narrow, and one file alone with no tree. A picture chosen in the tree gives its frame the focus, so the frame's keys
 * work at once: as it is drawn, and again as the press ends, since a row is chosen as it is pressed and takes the focus after that.
 */
function Opened({ at, files, file }: { at: ViewedAt; files: readonly FileFacts[]; file: FileFacts }) {
  const { path } = at;
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<string | null>(null);
  const place = useRef<HTMLDivElement>(null);
  const hear = () => place.current?.querySelector<HTMLElement>('[data-hears-keys]')?.focus({ preventScroll: true });
  useEffect(() => {
    if (chosen === path) hear();
  }, [chosen, path]);
  const show = (to: string) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => viewOpened(prev, { ...at, path: to }),
      replace: true,
      resetScroll: false,
    });
  const opened =
    runFileOpens(factsOfFile(file)) === 'frame' ? (
      <Framed files={files} shown={fileKey(file)} onShow={show} />
    ) : (
      <InReader key={fileKey(file)} file={file} />
    );
  if (files.length < 2) return opened;
  return (
    <div className="grid gap-6 @3xl/viewer:grid-cols-[20rem_minmax(0,1fr)] @5xl/viewer:grid-cols-[22rem_minmax(0,1fr)]">
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- a row's press end */}
      <div
        data-viewer-files
        onClickCapture={(event) => {
          if (event.target instanceof Element && event.target.closest('[data-file-row]')?.getAttribute('data-file-row') === path) hear();
        }}
        className="min-w-0 @3xl/viewer:sticky @3xl/viewer:top-0 @3xl/viewer:max-h-[calc(100dvh-7rem)] @3xl/viewer:self-start @3xl/viewer:overflow-y-auto"
      >
        <FileTree
          label={at.of === 'gate' ? 'Changed files' : `Files of ${at.step}`}
          rows={runFileRows(files)}
          selected={path}
          onOpen={(to) => {
            setChosen(to);
            show(to);
          }}
        />
      </div>
      <div ref={place} className="min-w-0">
        {opened}
      </div>
    </div>
  );
}

/** The pictures and pairs in the frame at the sheet's width, the one of the id `shown` in it, which the address follows. */
function Framed({ files, shown, onShow }: { files: readonly FileFacts[]; shown: string; onShow: (path: string) => void }) {
  const pictures = filesShown(files, 'viewer').framed.filter((one) => one.kind !== 'text');
  return (
    <FilesFrame
      files={pictures}
      shown={shown}
      onShow={onShow}
      read={null}
      markdown={(source) => <Markdown>{source}</Markdown>}
      others={[]}
      head={<Hints several={pictures.length > 1} pair={pictures.find((one) => one.id === shown)?.kind === 'pair'} />}
      takesFocus
    />
  );
}

/** A file that is no picture in the reader: its text once it is read, a download, or why there is nothing to show, in words. */
function InReader({ file }: { file: FileFacts }) {
  const key = fileKey(file);
  const name = key.slice(key.lastIndexOf('/') + 1);
  const served = 'url' in file ? file : null;
  const size = served?.size === undefined ? null : bytesWord(served.size);
  const header = {
    glyph: <Glyph name={treeWordOf(name, null).glyph} size={16} />,
    name,
    kind: 'file',
    about: [...(key === name ? [] : [key]), ...(size === null ? [] : [size])],
    note: file.says ?? undefined,
  };
  const opens = runFileOpens(factsOfFile(file));
  if (served && (opens === 'markdown' || opens === 'source')) return <Text file={served} markdown={opens === 'markdown'} header={header} />;
  if (served) return <FileView {...header} content={{ form: 'other', href: served.url, size, mediaType: null }} />;
  return (
    <FileView
      {...header}
      content={unread(opens === 'pruned' ? 'This file was removed by a prune.' : 'The api does not serve this file.')}
    />
  );
}

/** What the reader draws of a file with nothing to show: why. */
const unread = (why: string, failed = false) =>
  ({
    form: 'unread',
    trouble: (
      <Body size="medium" className={failed ? 'wrap-anywhere text-failure' : 'text-on-surface-variant'}>
        {why}
      </Body>
    ),
  }) satisfies FileContent;

/** What the reader's header says of a file. */
type Header = Omit<Parameters<typeof FileView>[0], 'content'>;

/** A text in the reader, once it is read: markdown at a reading width, or its source, highlighted by its extension. */
function Text({ file, markdown, header }: { file: Extract<FileFacts, { url: string }>; markdown: boolean; header: Header }) {
  const read = useFileRead({ kind: 'text', id: fileKey(file), name: header.name, says: null, src: file.url });
  if (read === null || read.state === 'out') return <FileReading name={header.name} />;
  if (read.state === 'failed') return <FileView {...header} content={unread(read.trouble, true)} />;
  const { source } = read;
  const content: FileContent = markdown
    ? {
        form: 'markdown',
        source,
        keys: [],
        read: (
          <div className="max-w-(--frame-measure)">
            <Markdown>{source}</Markdown>
          </div>
        ),
      }
    : { form: 'source', source, language: languageOf(extensionOf(header.name)) };
  return <FileView {...header} content={content} />;
}

/** A key as it is written on its cap. */
function Key({ children }: { children: ReactNode }) {
  return (
    <Body size="small" component="span" className="border border-outline-variant px-1.5 py-0.5 font-mono text-on-surface">
      {children}
    </Body>
  );
}

/**
 * What the keys do, where there is room to say it and while the frame has the focus, so hears them: the arrows with `several` files, B on
 * a `pair`, and Escape.
 */
function Hints({ several, pair }: { several: boolean; pair: boolean }) {
  return (
    <Body
      size="medium"
      component="div"
      colorRole="on-surface-variant"
      data-key-hints
      className="invisible hidden items-center gap-4 group-focus-within/keys:visible @xl/files:flex"
    >
      {several && (
        <span className="flex items-center gap-1.5">
          <Key>←</Key>
          <Key>→</Key>
          change
        </span>
      )}
      {pair && (
        <span className="flex items-center gap-1.5">
          <Key>B</Key>
          blink
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <Key>Esc</Key>
        close
      </span>
    </Body>
  );
}
