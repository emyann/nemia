'use client';

import type { Opens } from '../facts/opens.ts';
import type { FileRead } from '../facts/viewContext.ts';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { Body, Chip, Label, Title } from '../ds/index.ts';
import { cn, focusRing } from '../ds/utils.ts';
import { bytesWord } from '../facts/bytesWord.ts';
import { fileLines } from '../facts/fileLines.ts';
import { blinked, fileAfter, linesDrawn, type Compared, type CompareMode, type PictureSize } from '../facts/filesFrame.ts';
import { markScrolls } from './useScrollMark.ts';
import { extensionOf, viewerOf } from '../facts/viewers.ts';
import { Choice, ChoiceGroup } from './ChoiceGroup.tsx';
import { FileLabel } from './FileName.tsx';
import { FileStrip, modified, placeOf, STAYS_MS, stepOf, type FrameFile } from './FileStrip.tsx';
import { Awaited, PairCompare, WholePicture, type PairRead } from './PairCompare.tsx';
import { Reading, ReadingLines } from './Reading.tsx';
import { TEXT_LINK } from './textLink.recipe.ts';
import { TickedFrame } from './TickedFrame.tsx';

/** A file the frame cannot show, offered by its link: its name, its size in words, and where it opens, over the page or in a new tab. */
export type OtherFile = { readonly name: string; readonly size: string; readonly link: Opens };

type FilesFrameProps = {
  /** What the files are, for whoever hears the page: `Files` where not given. */
  label?: string | undefined;
  /** The files, in the order of the strip. */
  files: readonly FrameFile[];
  /** The id of the file shown; one that is no file's shows the first. */
  shown: string;
  /** Told the id of the file to show. */
  onShow: (id: string) => void;
  /** The id of the file the caller goes on to from the one shown, held ahead; the one after it in the list where not given. */
  onward?: string | undefined;
  /** The read of the file shown where it is a text, null where it is not. */
  read: FileRead | null;
  /** Draws a markdown source. */
  markdown: (source: string) => ReactNode;
  /** The files that cannot be shown here. */
  others: readonly OtherFile[];
  /** What stands at the left of the modes. */
  head?: ReactNode;
  /** What stands at the end of the line under the frame: a control for the file shown. */
  action?: ReactNode;
  /** Takes the focus from the dialog it is drawn in, once, as it is first drawn, so its keys work with no press before them. */
  takesFocus?: boolean;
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

/** How a text is drawn: its markdown by its caller. */
type TextDrawn = Pick<FilesFrameProps, 'markdown'>;

/** A text in the frame, in a box that scrolls: markdown drawn, any other text as written, a log from its end. */
function TextShown({ name, source, markdown }: { name: string; source: string } & TextDrawn) {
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
function TextFile({ name, read, ...drawn }: { name: string; read: FileRead | null } & TextDrawn) {
  if (read?.state === 'in') return <TextShown name={name} source={read.source} {...drawn} />;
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

/** The files that cannot be shown here, each a chip that opens it. */
function Others({ others }: { others: readonly OtherFile[] }) {
  return (
    <div className="flex flex-col gap-2">
      <Title size="small" component="p">
        Not previewed
      </Title>
      <div className="flex flex-wrap gap-2">
        {others.map((file) => (
          <Chip key={file.link.href} {...file.link} className="max-w-full" classNames={{ label: 'min-w-0' }}>
            <FileLabel name={file.name} size={file.size} />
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
 * A list of files in one frame, one shown at a time beside a strip of them all, over it where there is less than 48rem: a picture whole, a
 * pair compared (`PairCompare`), a text by its first lines and a log by its last. Under the frame, the step's sentence for the file, led by
 * the word of how it changed; then its place in the list, its whole name, its size and a link to each of its pictures at its full size.
 * Files that cannot be shown are chips under it all. One file alone has no strip and no number, and no file draws nothing.
 *
 * Anywhere in it but on the wipe's line and in the modes, the left and right arrows show the file beside the one shown, and B swaps a
 * pair in Blink, whatever its mode was. With Alt, Ctrl or Meta held, a key stays the browser's, and an arrow with Shift the selection's.
 *
 * The picture shown is asked for first, once the file has stayed for `STAYS_MS`, at once as the frame is first drawn; once its read has
 * ended, so is that of the file to come (`onward`), held hidden behind it (`data-ahead`), so going on shows it at once. No other file's
 * is asked for: not one an arrow held down only passes.
 *
 * The modes keep their room while the list holds a pair, so the frame stays where it is from file to file.
 */
export function FilesFrame({ label = 'Files', files, others, ...shown }: FilesFrameProps) {
  if (files.length === 0 && others.length === 0) return null;
  return (
    <section aria-label={`${label}, one at a time`} data-files-frame className="@container/files">
      <div className="flex flex-col gap-4">
        {files.length > 0 && <Shown label={label} files={files} {...shown} />}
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

/** A picture at its full size, by the words of its link. */
type FullSize = { readonly words: string; readonly href: string };

/**
 * What is said of a file: the word of how it changed, then its step's sentence, each where there is one; nothing where there is neither.
 * @param props.mark The word of how it changed.
 * @param props.says The sentence.
 */
export function FileSaid({ mark, says }: { mark?: string | undefined; says: string | null }) {
  if (mark === undefined && says === null) return null;
  return (
    <Body size="medium" data-file-said className="min-w-0 wrap-anywhere">
      {mark !== undefined && (
        <Label size="medium" component="span" data-file-mark className="mr-2 uppercase">
          {mark}
        </Label>
      )}{' '}
      {says}
    </Body>
  );
}

type FileLineProps = {
  place: string | null;
  file: FrameFile;
  fact: string | null;
  fulls: readonly FullSize[];
  action: ReactNode;
};

/**
 * What is said under the frame: the step's sentence, led by the word of how the file changed; then the file's place in the list (null for
 * one alone), its whole name, its size and its pictures at their full size, with the caller's `action` at that line's end.
 */
function FileLine({ place, file, fact, fulls, action }: FileLineProps) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <FileSaid mark={file.mark} says={file.says} />
      <div className="flex items-center gap-1">
        <Body
          size="small"
          component="div"
          aria-live="polite"
          data-file-line
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1 font-mono"
        >
          <span className="flex min-w-0 items-start gap-2.5">
            {place !== null && <span className="shrink-0 bg-on-surface px-1 text-background">{place}</span>}{' '}
            <span className="min-w-0 wrap-anywhere">{file.name}</span>
          </span>{' '}
          <span aria-hidden="true" className="hidden h-px min-w-6 flex-1 bg-outline-variant @md/files:block" />
          {fact !== null && <span className="text-on-surface-variant">{fact}</span>}
          {fulls.length > 0 && (
            <span className="flex gap-2.5">
              {fulls.map(({ words, href }) => (
                <a key={words} href={href} target="_blank" rel="noreferrer" className={cn(TEXT_LINK, 'underline')}>
                  {words}
                </a>
              ))}
            </span>
          )}
        </Body>
        {action}
      </div>
    </div>
  );
}

/** What the reads of a file's pictures say so far: a pair's, or how the one picture's ended, null where it could not be read. */
type PicturesRead = { readonly pair: PairRead } | { readonly size: PictureSize | null };

/** Whether what a file shows is read, or could not be: until then nothing else is asked for. */
const hasEnded = (file: FrameFile, read: FileRead | null, pictures: PicturesRead | undefined) => {
  if (file.kind === 'text') return read !== null && read.state !== 'out';
  return pictures !== undefined && !('pair' in pictures && pictures.pair.state === 'waiting');
};

/** What the line under the frame says of a file beside its name, null while there is nothing to say. */
const factOf = (file: FrameFile, read: FileRead | null, pictures: PicturesRead | undefined) => {
  if (file.kind === 'text') return textWord(file.name, read);
  if (pictures === undefined) return null;
  if ('pair' in pictures) return pairWord(pictures.pair);
  if (pictures.size === null) return null;
  return [sizeWord(pictures.size), ...(file.size === undefined ? [] : [bytesWord(file.size)])].join(' · ');
};

/** The links to the pictures of a file at their full size: of those read, none while one is out or where it failed. */
const fullsOf = (file: FrameFile, pictures: PicturesRead | undefined) => {
  if (file.kind === 'text' || pictures === undefined) return [];
  if (file.kind === 'picture')
    return 'size' in pictures && pictures.size ? [{ words: 'Full size', href: file.full } satisfies FullSize] : [];
  if (!('pair' in pictures) || pictures.pair.state === 'waiting') return [];
  return [
    ...(pictures.pair.before ? [{ words: 'Full before', href: file.full.before } satisfies FullSize] : []),
    ...(pictures.pair.after ? [{ words: 'Full after', href: file.full.after } satisfies FullSize] : []),
  ];
};

/**
 * Gives `keys`, the element that hears the frame's keys, the focus of the dialog around it as it is first drawn, where `takes`: at once
 * where the dialog has it, else as it gets it, which a dialog drawn in the same moment does after what it holds. A focus that has gone
 * to anything in the dialog by then is left there.
 */
function useTakenFocus(keys: RefObject<HTMLElement | null>, takes: boolean) {
  useEffect(() => {
    const dialog = takes ? keys.current?.closest<HTMLElement>('[role="dialog"]') : null;
    if (!dialog) return undefined;
    const take = () => keys.current?.focus({ preventScroll: true });
    if (document.activeElement === dialog) take();
    else if (!dialog.contains(document.activeElement)) dialog.addEventListener('focus', take, { once: true });
    return () => dialog.removeEventListener('focus', take);
  }, [keys, takes]);
}

/** The id of the last file shown that has stayed for `STAYS_MS`, `id` being the one shown now: the first one has from the start. */
function useStayed(id: string | undefined) {
  const [stayed, setStayed] = useState(id);
  useEffect(() => {
    const timer = setTimeout(() => setStayed(id), STAYS_MS);
    return () => clearTimeout(timer);
  }, [id]);
  return stayed;
}

/**
 * What the pictures of the file shown and of `next`, the one to come, say as they are read, and which may be asked for: `drawn` where the
 * file shown's are, since it has stayed or was held ahead as it came, and `ahead` the one to come, once the file shown has nothing out.
 */
function useReads(file: FrameFile | undefined, next: FrameFile | undefined, read: FileRead | null) {
  const [reads, setReads] = useState<ReadonlyMap<string, PicturesRead>>(new Map());
  const stayed = useStayed(file?.id);
  const [held, setHeld] = useState<string | null>(null);
  if (!file) return { pictures: undefined, drawn: false, ahead: [], keep: () => {} };
  const pictures = reads.get(file.id);
  const comes = next !== undefined && next.id !== file.id && next.kind !== 'text';
  const ahead = comes && stayed === file.id && hasEnded(file, read, pictures) ? [next] : [];
  if (ahead[0] && ahead[0].id !== held) setHeld(ahead[0].id);
  const keep = (id: string, said: PicturesRead) =>
    setReads((was) => new Map([...[...was].filter(([one]) => one === file.id || one === next?.id), [id, said]]));
  return { pictures, drawn: file.kind === 'text' || stayed === file.id || held === file.id, ahead, keep };
}

/** What a file is drawn by, its pictures asked for first or after the page's others, and told how they are read. */
type FileDrawnProps = Pick<FilesFrameProps, 'read' | 'markdown'> & {
  file: FrameFile;
  first: boolean;
  compared: Compared;
  onCompared: (next: Compared) => void;
  onRead: (said: PicturesRead) => void;
};

/** One file by its kind: a picture whole, a pair compared, or a text. */
function FileDrawn({ file, first, read, markdown, compared, onCompared, onRead }: FileDrawnProps) {
  if (file.kind === 'text') return <TextFile name={file.name} read={read} markdown={markdown} />;
  const fetchPriority = first ? 'high' : 'low';
  if (file.kind === 'picture')
    return <WholePicture name={file.name} src={file.src} fetchPriority={fetchPriority} onEnd={(size) => onRead({ size })} />;
  return (
    <PairCompare
      name={file.name}
      before={file.before}
      after={file.after}
      fetchPriority={fetchPriority}
      compared={compared}
      onCompared={onCompared}
      onRead={(pair) => onRead({ pair })}
    />
  );
}

/** The line over the frame: the caller's head, and the modes of a pair, which keep their room while no pair is compared. */
function HeadLine({ head, modes, comparing }: { head: ReactNode; modes: ReactNode; comparing: boolean }) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2', modes && 'min-h-10')}>
      <div className="min-w-0">{head}</div>
      {modes && (
        <div className={cn(!comparing && 'invisible')} inert={!comparing}>
          {modes}
        </div>
      )}
    </div>
  );
}

/** The file shown in its frame, what is said of it, and the strip. */
function Shown({
  label,
  files,
  shown,
  onShow,
  onward,
  read,
  markdown,
  head,
  action,
  takesFocus = false,
}: Omit<FilesFrameProps, 'others' | 'label'> & { label: string }) {
  const keys = useRef<HTMLDivElement>(null);
  useTakenFocus(keys, takesFocus);
  const [compared, setCompared] = useState<Compared>({ mode: 'wipe', side: 'before' });
  const at = Math.max(
    0,
    files.findIndex((file) => file.id === shown),
  );
  const file = files[at];
  const next = files.find((one) => one.id === onward) ?? files[fileAfter(at, files.length, 'next')];
  const { pictures, drawn, ahead, keep } = useReads(file, next, read);
  if (!file) return null;
  const comparing = drawn && pictures !== undefined && 'pair' in pictures && pictures.pair.state === 'compared';
  const pairs = files.some((one) => one.kind === 'pair');
  const fact = factOf(file, read, pictures);
  const place = files.length === 1 ? null : `${placeOf(at, files.length)}/${placeOf(files.length - 1, files.length)}`;

  const drawing = { read, markdown, compared, onCompared: setCompared };

  const keyed = (event: KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || modified(event)) return;
    if (comparing && event.key.toLowerCase() === 'b') setCompared(blinked(compared));
    const step = stepOf(event);
    const stepped = step ? fileAfter(at, files.length, step) : at;
    const to = files[stepped];
    if (stepped === at || !to) return;
    onShow(to.id);
    event.currentTarget
      .querySelector<HTMLElement>(`[data-slot="carousel-item"][data-index="${stepped}"] [data-slot="carousel-item-container"]`)
      ?.focus({ preventScroll: true });
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- it hears the keys of the controls it holds, and is none itself
    <div
      ref={keys}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- no stop of the Tab key: a dialog's focus is put here, for its keys
      tabIndex={takesFocus ? -1 : undefined}
      data-hears-keys
      className="group/keys flex flex-col gap-3 outline-hidden"
      onKeyDown={keyed}
    >
      {(head !== undefined || pairs) && (
        <HeadLine head={head} modes={pairs && <Modes compared={compared} onCompared={setCompared} />} comparing={comparing} />
      )}
      <div
        className={cn(
          'grid grid-cols-[minmax(0,1fr)] gap-3',
          files.length > 1 && '@3xl/files:grid-cols-[minmax(0,1fr)_10.5rem] @3xl/files:gap-x-4',
        )}
      >
        <TickedFrame>
          {[file, ...ahead].map((one) => (
            <div key={one.id} hidden={one !== file} data-ahead={one === file ? undefined : ''} className="absolute inset-0">
              {one === file && !drawn ? (
                <Awaited name={one.name} />
              ) : (
                <FileDrawn file={one} first={one === file} onRead={(said) => keep(one.id, said)} {...drawing} />
              )}
            </div>
          ))}
        </TickedFrame>
        <FileLine place={place} file={file} fact={fact} fulls={fullsOf(file, pictures)} action={action} />
        {files.length > 1 && (
          <div className="min-w-0 @3xl/files:relative @3xl/files:col-start-2 @3xl/files:row-start-1">
            <div className="@3xl/files:absolute @3xl/files:inset-0">
              <FileStrip label={`All ${label.toLowerCase()}`} files={files} shown={file.id} onShow={onShow} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
