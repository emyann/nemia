/**
 * The body of the viewer's sheet: the files of its step, those of its gate, or the pictures of a branch, in a tree (`FileTree`,
 * `runFileRows`) and beside it the file the address names, a picture or a pair in the look's frame with the other pictures under it, any
 * other file in the board's one reader (`FileView`), as `runFileOpens` says. Another file chosen, in the tree, by the strip or by an arrow,
 * takes the address's place, so Back still closes the sheet. Loaded when a file is opened, so no page's first load holds it; the sheet
 * around it is `ViewerSheet`.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { StepArtifact } from 'ui/facts/closeoutParts';
import { extensionOf, languageOf, treeWordOf } from 'ui/facts/fileForms';
import { type FileFacts, fileNamed, filesShown } from 'ui/facts/filesShown';
import { runChangedQuery } from '@/lib/api/run';
import { stepFileAtQuery } from '@/lib/api/steps';
import { branchPictures } from '@/lib/branchPictures';
import { decisionStamp } from '@/lib/decide';
import { filesStamp } from '@/lib/lifecyclePath';
import { useStepFiles } from '@/lib/useStepFiles';
import { gateFilesOf } from '@/lib/gateAnswered';
import { bytesWords } from 'objects';
import { factsOfFile, runFileOpens, runFileRows } from '@/lib/runFiles';
import { type StepView, useRunRead, useStepsRead } from '@/lib/runView';
import { fileKey } from 'ui/facts/fileKey';
import { isGone } from 'ui/facts/goneWord';
import { namedFilesOf, notNamed } from '@/lib/stepPart';
import { useFileRead } from '@/lib/useFileRead';
import { type RunFileAt, viewOpened, viewValue } from '@/lib/viewAddress';
import { Body } from 'ui/ds';
import { FilesFrame, Glyph } from 'ui/parts';
import { FileTree, FileView, type FileContent, PendingButton, ReadTrouble } from '@/components/look';
import { Markdown } from 'ui/parts';
import { FileReading } from './FileReading';

/** Whose the files of a sheet are, but a branch's: a step's own, or its gate's. */
type OfStep = Exclude<RunFileAt, { of: 'changed' }>;

/** The files said of the step without a read of its files folder, then those of the pages of it that are `read`. */
const listedOf = (step: StepView, read: readonly StepArtifact[]) => [...namedFilesOf(step), ...notNamed(step, read)];

/**
 * The files of the step `step` as far as they are read: those its closeout named, then its files folder's, by the
 * pages read, and the one at `path` where no page read holds it. Undefined until the file at `path` is found or known to be none.
 */
function useFilesOfStep(run: string, step: StepView | undefined, path: string) {
  const of = [run, step?.name ?? '', step ? filesStamp(step) : ''] as const;
  const holds = step?.products !== undefined && (step.products.count > 0 || step.products.deeper);
  const pages = useStepFiles(run, step, holds);
  const listed = step ? listedOf(step, pages.data?.pages.flatMap((page) => page.items) ?? []) : [];
  const found = listed.some((file) => fileKey(file) === path);
  const at = useQuery({ ...stepFileAtQuery(...of, path), enabled: holds && !found && (pages.isSuccess || pages.isError) });
  const known = found || !holds || at.isSuccess;
  return {
    files: known ? [...listed, ...(!found && at.data ? [at.data] : [])] : undefined,
    error: at.error,
    more: pages.hasNextPage ? { read: () => void pages.fetchNextPage(), pending: pages.isFetchingNextPage } : null,
  };
}

/** Why there is no file at the address, and what to do: the gate's own words where it has not read its files. */
const missing = ({ of, path }: OfStep, step: StepView | undefined) =>
  of === 'step'
    ? `No file ${path}. Reopen it from the step.`
    : (step?.gate?.files?.message ?? `The gate no longer lists ${path}. Open the run.`);

/**
 * The file `at` names in the run `run`, beside the files it stands among: those of a step, or the pictures of a branch.
 */
export function ViewedFile({ run, at }: { run: string; at: RunFileAt }) {
  return at.of === 'changed' ? <OfBranch run={run} at={at} /> : <OfStep run={run} at={at} />;
}

/** A file of a step, or of its gate, that step alone read. */
function OfStep({ run, at }: { run: string; at: OfStep }) {
  const { view: plain, error: runError } = useRunRead(run);
  const { view, error: stepError } = useStepsRead(run, plain, [at.step]);
  const step = view?.steps.find((s) => s.name === at.step);
  const own = useFilesOfStep(run, at.of === 'step' ? step : undefined, at.path);
  const files = at.of === 'gate' ? (step ? gateFilesOf(step) : []) : own.files;
  return <Found at={at} files={view && files} error={runError ?? stepError ?? own.error} missing={missing(at, step)} more={own.more} />;
}

/**
 * A picture a branch of the run changed, read as the run's page reads what it changed, but whatever the run's state: an address is opened
 * while the run works too, when the page draws no Changed.
 */
function OfBranch({ run, at }: { run: string; at: Exclude<RunFileAt, OfStep> }) {
  const { view, error: runError } = useRunRead(run);
  const { data, error } = useQuery({ ...runChangedQuery(run, view ? decisionStamp(view) : ''), enabled: view !== undefined });
  const change = data?.branches.find(({ branch }) => branch === at.branch);
  return (
    <Found
      at={at}
      files={data && (change ? branchPictures(change) : [])}
      error={runError ?? error}
      missing={change && 'error' in change ? change.error : `The branch no longer lists ${at.path}. Open the run.`}
    />
  );
}

/** What reads the next page of the files, and whether it is being read. */
type More = { read: () => void; pending: boolean };

/**
 * What the sheet found: the files the address stands among, undefined while they are read, why there is none at it, and what reads more.
 */
type Found = { at: RunFileAt; files: readonly FileFacts[] | undefined; error: unknown; missing: string; more?: More | null };

/** The file `at` names among `files`, once they are read: until then its shape, and then the file, `missing` where none of them is it. */
function Found({ at, files, error, missing: gone, more = null }: Found) {
  const { path } = at;
  const file = files && fileNamed(files, path);
  return (
    <div data-viewer-sheet={viewValue(at)} className="@container/viewer">
      {!files && error ? (
        <ReadTrouble what={path} error={error} />
      ) : !files ? (
        <FileReading name={path} />
      ) : !file ? (
        <Body size="medium" data-viewer="missing" className="text-failure">
          {gone}
        </Body>
      ) : (
        <Opened at={at} files={files} file={file} more={more} />
      )}
    </div>
  );
}

/**
 * The tree of the files and the file that is open, side by side, the tree in a box of its own that scrolls; one over the other
 * where the sheet is narrow, and one file alone with no tree. A picture chosen in the tree gives its frame the focus, so the frame's keys
 * work at once: as it is drawn, and again as the press ends, since a row is chosen as it is pressed and takes the focus after that.
 */
function Opened({ at, files, file, more }: { at: RunFileAt; files: readonly FileFacts[]; file: FileFacts; more: More | null }) {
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
  if (files.length < 2 && more === null) return opened;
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
          label={at.of === 'step' ? `Files of ${at.step}` : 'Changed files'}
          rows={runFileRows(files, more === null)}
          selected={path}
          onOpen={(to) => {
            setChosen(to);
            show(to);
          }}
        />
        {more && (
          <PendingButton variant="outlined" size="xsmall" data-files-more pending={more.pending} onPress={more.read} className="mt-3">
            {more.pending ? 'Reading…' : 'Show more'}
          </PendingButton>
        )}
      </div>
      <div ref={place} className="min-w-0">
        {opened}
      </div>
    </div>
  );
}

/**
 * The pictures and pairs in the frame at the sheet's width, the one of the id `shown` in it, which the address follows.
 * @param props.files The files, those that are no picture left out.
 * @param props.shown The key of the picture in the frame.
 * @param props.onShow Told the key of another picture chosen.
 */
export function Framed({ files, shown, onShow }: { files: readonly FileFacts[]; shown: string; onShow: (path: string) => void }) {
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

/**
 * A file that is no picture in the reader: its text once it is read, a download, or why there is nothing to show, in words.
 * @param props.file The file.
 */
export function InReader({ file }: { file: FileFacts }) {
  const key = fileKey(file);
  const name = key.slice(key.lastIndexOf('/') + 1);
  const served = 'url' in file ? file : null;
  const bytes = served ? served.size : isGone(file) ? file.size : null;
  const size = bytes === undefined || bytes === null ? null : bytesWords(bytes);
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
  return <FileView {...header} content={unread(UNREAD[isGone(file) ? file.state : 'unserved'])} />;
}

/** Why a file has nothing to show. */
const UNREAD = {
  removed: 'This file was removed.',
  lost: 'This file is lost: its bytes are no longer in the store.',
  unserved: 'The api does not serve this file.',
} as const;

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
