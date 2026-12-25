import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Body, Chip, Title } from '@/components/ui/ds';
import { cn, focusRing } from '@/components/ui/ds/utils';
import { fileLines } from '@/lib/fileLines';
import { blinked, fileAfter, linesDrawn, type Compared, type CompareMode, type PictureSize } from '@/lib/filesFrame';
import { markScrolls } from '@/lib/useScrollMark';
import { extensionOf, viewerOf } from '@/lib/viewers';
import { Choice, ChoiceGroup } from './ChoiceGroup';
import { FileStrip, modified, placeOf, stepOf, type FrameFile } from './FileStrip';
import { PairCompare, WholePicture, type PairRead } from './PairCompare';
import { Reading, ReadingLines } from './Reading';
import { TickedFrame } from './TickedFrame';

/** A file the frame cannot show, offered by its link: its name, its size in words and where it opens. */
export type OtherFile = { readonly name: string; readonly size: string; readonly href: string };

/** Where the read of the text shown stands: still out, in with its source, or failed with what went wrong. */
export type FileRead =
  | { readonly state: 'out' }
  | { readonly state: 'in'; readonly source: string }
  | { readonly state: 'failed'; readonly trouble: string };

type FilesFrameProps = {
  /** The files, in the order of the strip. */
  files: readonly FrameFile[];
  /** The id of the file shown; one that is no file's shows the first. */
  shown: string;
  /** Told the id of the file to show. */
  onShow: (id: string) => void;
  /** The read of the file shown where it is a text, null where it is not. */
  read: FileRead | null;
  /** Draws a markdown source. */
  markdown: (source: string) => ReactNode;
  /** The files that cannot be shown here. */
  others: readonly OtherFile[];
  /** What stands at the left of the modes. */
  head?: ReactNode;
};

/** A count as it is read: `1,208`. */
const counted = (n: number) => n.toLocaleString('en');

/** A count of lines, in words. */
const linesWord = (n: number) => `${counted(n)} ${n === 1 ? 'line' : 'lines'}`;

/** A picture's size, in words. */
const sizeWord = ({ width, height }: PictureSize) => `${width} × ${height}`;

/** The viewer a text is drawn by: markdown, a log, or plain text, as which JSON is drawn too. */
const textViewer = (name: string) => {
  const viewer = viewerOf({ kind: 'text', extension: extensionOf(name) });
  return viewer === 'markdown' || viewer === 'log' ? viewer : 'text';
};

/** The lines of a text the frame draws, and how many it has. */
const linesOf = (name: string, source: string) => {
  const lines = fileLines(source);
  const { from, to } = linesDrawn(lines.length, textViewer(name) === 'log' ? 'last' : 'first');
  return { lines: lines.slice(from, to), above: from, below: lines.length - to, count: lines.length };
};

/** What the line under the frame says of a pair: its size, both where they differ, the one's that could be read. */
const pairWord = ({ before, after }: PairRead) => {
  if (!before || !after) return before || after ? sizeWord((before ?? after)!) : null;
  return sizeWord(before) === sizeWord(after) ? sizeWord(after) : `${sizeWord(before)} → ${sizeWord(after)}`;
};

/** What the line under the frame says of a text: how long it is, or how much of a long log is drawn. */
const textWord = (name: string, read: FileRead | null) => {
  if (read?.state !== 'in') return null;
  const { above, count, lines } = linesOf(name, read.source);
  return above > 0 ? `last ${lines.length} of ${linesWord(count)}` : linesWord(count);
};

/** How many lines a long text has past those drawn, said at the end they are on. */
function Beyond({ count, way }: { count: number; way: 'above' | 'below' }) {
  if (count === 0) return null;
  return (
    <Body size="small" colorRole="on-surface-variant" className="py-2 font-mono">
      … {linesWord(count)} {way}
    </Body>
  );
}

/** A text in the frame, in a box that scrolls: markdown drawn, any other text as written, a log from its end. */
function TextShown({ name, source, markdown }: { name: string; source: string; markdown: (source: string) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => (box.current ? markScrolls(box.current) : undefined), []);
  const viewer = textViewer(name);
  const { lines, above, below, count } = linesOf(name, source);
  const text = lines.join('\n');
  return (
    <div
      ref={box}
      role="region"
      aria-label={name}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a box that scrolls takes focus
      tabIndex={0}
      data-viewer={viewer}
      className={cn('absolute inset-0 overflow-auto px-3 py-1', viewer === 'log' && 'flex flex-col-reverse', focusRing())}
    >
      <div className={cn(viewer === 'log' && 'mb-auto')}>
        <Beyond count={above} way="above" />
        {count === 0 ? (
          <Body size="medium" colorRole="on-surface-variant">
            Empty file.
          </Body>
        ) : viewer === 'markdown' ? (
          markdown(text)
        ) : (
          <Body size="small" component="div" className="font-mono wrap-anywhere whitespace-pre-wrap">
            {text}
          </Body>
        )}
        <Beyond count={below} way="below" />
      </div>
    </div>
  );
}

/** The widths of the lines held while a text is read. */
const HELD = ['w-1/2', 'w-5/6', 'w-2/3', 'w-3/4', 'w-1/3'];

/** The text shown, by where its read stands. */
function TextFile({ name, read, markdown }: { name: string; read: FileRead | null; markdown: (source: string) => ReactNode }) {
  if (read?.state === 'in') return <TextShown name={name} source={read.source} markdown={markdown} />;
  if (read?.state === 'failed')
    return (
      <div className="absolute inset-0 grid place-items-center overflow-auto p-2">
        <Body size="medium" className="text-center wrap-anywhere text-failure">
          {read.trouble}
        </Body>
      </div>
    );
  return (
    <Reading label={`Reading ${name}…`} className="absolute inset-0 overflow-hidden p-2">
      <Body size="small" component="div">
        <ReadingLines widths={HELD} className="gap-2" />
      </Body>
    </Reading>
  );
}

/** The files that cannot be shown here, each a chip that opens it in a new tab. */
function Others({ others }: { others: readonly OtherFile[] }) {
  return (
    <div className="flex flex-col gap-2">
      <Title size="small" component="p">
        Not previewed
      </Title>
      <div className="flex flex-wrap gap-2">
        {others.map((file) => (
          <Chip
            key={file.href}
            href={file.href}
            target="_blank"
            rel="noreferrer"
            className="max-w-full"
            classNames={{ label: 'truncate font-mono tracking-normal normal-case' }}
          >
            {file.name} · {file.size}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** The choices of how a pair is compared, in their order. */
const MODES: readonly (readonly [CompareMode, string])[] = [
  ['wipe', 'Wipe'],
  ['side', 'Side'],
  ['blink', 'Blink'],
];

/**
 * A list of files in one frame, one shown at a time over a strip of them all: a picture whole, a pair compared (`PairCompare`), a text by
 * its first lines and a log by its last. Under the frame, the file's place in the list, its whole name and its size, then the step's
 * sentence for it. Files that cannot be shown are chips under it all. One file alone has no strip and no number, and no file draws
 * nothing.
 *
 * Anywhere in it but on the wipe's line and in the modes, the left and right arrows show the file beside the one shown, and B swaps a
 * pair in Blink, whatever its mode was. With Alt, Ctrl or Meta held, a key stays the browser's, and an arrow with Shift the selection's.
 *
 * The modes keep their room while the list holds a pair, so the frame stays where it is from file to file.
 */
export function FilesFrame({ files, others, ...shown }: FilesFrameProps) {
  if (files.length === 0 && others.length === 0) return null;
  return (
    <section aria-label="Files" data-files-frame className="@container/files">
      <div className="flex flex-col gap-4">
        {files.length > 0 && <Shown files={files} {...shown} />}
        {others.length > 0 && <Others others={others} />}
      </div>
    </section>
  );
}

/** The control that picks how a pair is compared; Blink picked shows the before first, as B does. */
function Modes({ compared, onCompared }: { compared: Compared; onCompared: (next: Compared) => void }) {
  return (
    <ChoiceGroup
      aria-label="Compare"
      value={compared.mode}
      onChange={(mode: CompareMode) => onCompared(mode === 'blink' ? blinked(compared) : { ...compared, mode })}
    >
      {MODES.map(([mode, word]) => (
        <Choice key={mode} id={mode}>
          {word}
        </Choice>
      ))}
    </ChoiceGroup>
  );
}

/** What is said under the frame: the file's place in the list (null for one alone), its whole name, its size and the step's sentence. */
function FileLine({ place, file, fact }: { place: string | null; file: FrameFile; fact: string | null }) {
  return (
    <div className="flex flex-col gap-2">
      <Body
        size="small"
        component="div"
        aria-live="polite"
        data-file-line
        className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono"
      >
        <span className="flex min-w-0 items-start gap-2.5">
          {place !== null && <span className="shrink-0 bg-on-surface px-1 text-background">{place}</span>}{' '}
          <span className="min-w-0 wrap-anywhere">{file.name}</span>
        </span>{' '}
        <span aria-hidden="true" className="hidden h-px min-w-6 flex-1 bg-outline-variant @md/files:block" />
        {fact !== null && <span className="text-on-surface-variant">{fact}</span>}
      </Body>
      {file.says !== null && (
        <Body size="medium" className="wrap-anywhere">
          {file.says}
        </Body>
      )}
    </div>
  );
}

/** What the reads of a file's pictures ended with, by the file they are of, so one file's is never said of the next. */
type PicturesRead = { readonly id: string; readonly pair: PairRead | null; readonly size: PictureSize | null };

/** The file shown in its frame, what is said of it, and the strip. */
function Shown({ files, shown, onShow, read, markdown, head }: Omit<FilesFrameProps, 'others'>) {
  const [compared, setCompared] = useState<Compared>({ mode: 'wipe', side: 'before' });
  const [ended, setEnded] = useState<PicturesRead | null>(null);
  const at = Math.max(
    0,
    files.findIndex((file) => file.id === shown),
  );
  const file = files[at];
  if (!file) return null;
  const { pair, size } = ended?.id === file.id ? ended : { pair: null, size: null };
  const comparing = pair?.state === 'compared';
  const pairs = files.some((one) => one.kind === 'pair');
  const fact = file.kind === 'text' ? textWord(file.name, read) : pair ? pairWord(pair) : size && sizeWord(size);
  const place = files.length === 1 ? null : `${placeOf(at, files.length)}/${placeOf(files.length - 1, files.length)}`;

  const keyed = (event: KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || modified(event)) return;
    if (comparing && event.key.toLowerCase() === 'b') setCompared(blinked(compared));
    const step = stepOf(event);
    const next = step ? fileAfter(at, files.length, step) : at;
    const to = files[next];
    if (next === at || !to) return;
    onShow(to.id);
    event.currentTarget
      .querySelector<HTMLElement>(`[data-slot="carousel-item"][data-index="${next}"] [data-slot="carousel-item-container"]`)
      ?.focus({ preventScroll: true });
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- it hears the keys of the controls it holds, and is none itself
    <div className="flex flex-col gap-3" onKeyDown={keyed}>
      {(head !== undefined || pairs) && (
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">{head}</div>
          {pairs && (
            <div className={cn(!comparing && 'invisible')} inert={!comparing}>
              <Modes compared={compared} onCompared={setCompared} />
            </div>
          )}
        </div>
      )}
      <TickedFrame>
        {file.kind === 'picture' ? (
          <WholePicture key={file.id} name={file.name} src={file.src} onEnd={(own) => setEnded({ id: file.id, pair: null, size: own })} />
        ) : file.kind === 'pair' ? (
          <PairCompare
            key={file.id}
            name={file.name}
            before={file.before}
            after={file.after}
            compared={compared}
            onCompared={setCompared}
            onRead={(next) => setEnded({ id: file.id, pair: next, size: null })}
          />
        ) : (
          <TextFile key={file.id} name={file.name} read={read} markdown={markdown} />
        )}
      </TickedFrame>
      <FileLine place={place} file={file} fact={fact} />
      {files.length > 1 && <FileStrip files={files} shown={file.id} onShow={onShow} />}
    </div>
  );
}
