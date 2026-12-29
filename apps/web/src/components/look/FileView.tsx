import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { SourceLanguage } from 'ui/facts/fileForms';
import { fileLines, frontmatterLines } from 'ui/facts/fileLines';
import { HIGHLIGHT_LIMIT, sourceTokens, type SourceToken } from 'ui/facts/highlight';
import type { FileKey, FileValue } from '@/lib/fileKeys';
import { markScrolls } from 'ui/parts';
import { Body, Button, Title } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { FileName } from 'ui/parts';
import { Glyph } from 'ui/parts';
import { MarkOutline } from './NodeShape';
import { Picture, TEXT_LINK } from 'ui/parts';

/** How many names a list shows whole: a longer one is folded behind its count. */
const FOLDED_AFTER = 12;

/**
 * A list of names as bordered mono tags that wrap; past `FOLDED_AFTER` it is folded behind its count, closed, and opens into a box that
 * scrolls on its own.
 */
function Chips({ items, many }: { items: readonly string[]; many: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLUListElement>(null);
  useEffect(() => (box.current ? markScrolls(box.current) : undefined), [open]);
  const folded = items.length > FOLDED_AFTER;
  const list = (
    <ul
      ref={box}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a box that scrolls takes focus
      tabIndex={folded ? 0 : undefined}
      aria-label={folded ? `${items.length} ${many}` : undefined}
      data-chips
      className={cn('flex flex-wrap gap-1', folded && 'max-h-44 overflow-auto border border-outline-variant bg-surface-container p-2')}
    >
      {items.map((item) => (
        <Body key={item} size="small" component="li" className="border border-outline-variant px-1.5 py-0.5 font-mono wrap-anywhere">
          {item}
        </Body>
      ))}
    </ul>
  );
  if (!folded) return list;
  return (
    <div className="space-y-1.5">
      <Button
        variant="text"
        size="xsmall"
        icon={ChevronDown}
        aria-expanded={open}
        data-fold
        onPress={() => setOpen((was) => !was)}
        className={cn('-ml-3', open && '[&_svg]:rotate-180')}
      >
        {items.length} {many}
      </Button>
      {open && list}
    </div>
  );
}

/** One value, drawn by its type. */
function Value({ value }: { value: FileValue }) {
  if (value.type === 'mark')
    return (
      <span className="inline-flex items-center gap-1.5">
        <MarkOutline kind={value.kind} size={16} />
        <span className="font-mono">{value.word}</span>
      </span>
    );
  if (value.type === 'chips') return <Chips items={value.items} many={value.many ?? 'items'} />;
  if (value.type === 'file')
    return (
      <span className="inline-flex items-center gap-1.5 font-mono wrap-anywhere">
        <Glyph name="schema" size={16} />
        {value.name}
      </span>
    );
  return <span className={cn(value.mono && 'font-mono', 'wrap-anywhere')}>{value.text}</span>;
}

/** The keys a file sets, a row each: the key, its meaning on hover where it has one, then its value; stacked while the reader is narrow. */
function Keys({ keys }: { keys: readonly FileKey[] }) {
  return (
    <section aria-label="Keys" className="space-y-2">
      <Title size="small" component="h3">
        Keys
      </Title>
      <Body size="small" component="div" className="contents">
        <div role="table" aria-label="Keys" className="border border-outline-variant">
          {keys.map(({ key, meaning, value }) => (
            <div
              key={key}
              role="row"
              data-key={key}
              className="grid grid-cols-1 gap-x-4 gap-y-1 border-t border-outline-variant px-3 py-2 first:border-t-0 @sm/file:grid-cols-[7.5rem_1fr] @lg/file:grid-cols-[10.5rem_1fr]"
            >
              <div role="rowheader" className="min-w-0">
                <span
                  title={meaning ?? undefined}
                  className={cn(
                    'font-mono font-medium wrap-anywhere',
                    meaning !== null && 'cursor-help underline decoration-dotted underline-offset-4',
                  )}
                >
                  {key}
                </span>
              </div>
              <div role="cell" data-value className="min-w-0">
                <Value value={value} />
              </div>
            </div>
          ))}
        </div>
      </Body>
    </section>
  );
}

/** The tokens of a text's lines, made for the text and language they were made of. */
type Tokened = { source: string; language: SourceLanguage; lines: readonly (readonly SourceToken[])[] };

/**
 * The tokens of each line of `lines`, the first `front` as yaml and the rest in `language`: null until the highlighter has them, and
 * for ever for a text past `HIGHLIGHT_LIMIT`, plain text or a highlighter that fails, which leave the plain lines.
 */
function useTokens(source: string, lines: readonly string[], front: number, language: SourceLanguage) {
  const [made, setMade] = useState<Tokened | null>(null);
  useEffect(() => {
    if (source.length > HIGHLIGHT_LIMIT || (language === 'text' && front === 0)) return;
    let cancelled = false;
    const part = (from: number, to: number, as: SourceLanguage) =>
      as === 'text' || from >= to
        ? Promise.resolve(lines.slice(from, to).map((line) => [{ content: line, style: {} }] satisfies SourceToken[]))
        : sourceTokens(lines.slice(from, to).join('\n'), as);
    Promise.all([part(0, front, 'yaml'), part(front, lines.length, language)]).then(
      ([head, rest]) => {
        if (!cancelled) setMade({ source, language, lines: [...head, ...rest] });
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [source, lines, front, language]);
  return made?.source === source && made.language === language ? made.lines : null;
}

/**
 * The file as written: a line each, numbered, highlighted by its language once the highlighter has it (the frontmatter as yaml), a long
 * line wrapping inside the box.
 */
function Source({ name, source, language, frontmatter }: { name: string; source: string; language: SourceLanguage; frontmatter: boolean }) {
  const lines = fileLines(source);
  const front = frontmatter ? frontmatterLines(lines) : 0;
  const tokens = useTokens(source, lines, front, language);
  return (
    <Body size="small" component="div" className="contents">
      <div
        role="region"
        aria-label={`Source of ${name}`}
        data-source
        data-language={language}
        className="overflow-auto border border-outline-variant bg-surface-container py-2"
      >
        {lines.map((line, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- a line has no identity but its place in the file
          <div key={i} className="grid grid-cols-[2.75rem_minmax(0,1fr)]">
            <span aria-hidden="true" className="pr-3 text-right text-outline select-none">
              {i + 1}
            </span>
            <code
              data-line
              className={cn(
                'min-h-[1lh] pr-3 font-mono whitespace-pre-wrap wrap-anywhere [&_span]:text-(--shiki-light) dark:[&_span]:text-(--shiki-dark)',
                tokens === null && i < front && 'text-on-surface-variant',
              )}
            >
              {tokens === null
                ? line
                : (tokens[i] ?? []).map((token, j) => (
                    // oxlint-disable-next-line react/no-array-index-key -- a token has no identity but its place in the line
                    <span key={j} style={token.style}>
                      {token.content}
                    </span>
                  ))}
            </code>
          </div>
        ))}
      </div>
    </Body>
  );
}

/**
 * What the reader is handed to draw, in the form the file opens as (`fileFormOf`, `ui/facts/fileForms`): markdown, with its keys and its
 * body drawn by the caller; source, highlighted by its language; a picture, its preview read at `src` and the
 * original at `full`; or any other file, said by its type and
 * size with a link to download it.
 */
export type FileContent =
  | { form: 'markdown'; source: string; keys: readonly FileKey[]; read: ReactNode }
  | { form: 'source'; source: string; language: SourceLanguage }
  | { form: 'picture'; src: string; full: string; alt: string }
  | { form: 'other'; href: string; size: string | null; mediaType: string | null }
  | { form: 'unread'; trouble: ReactNode };

/** The one line a file's header says of it beside its name: what it is, then its line count where it is text. */
const linesOf = (content: FileContent) => {
  if (content.form !== 'markdown' && content.form !== 'source') return [];
  const count = fileLines(content.source).length;
  return [`${count} ${count === 1 ? 'line' : 'lines'}`];
};

/**
 * A picture, contained in a box that scrolls on its own, never taller than most of the window, its place held while it is read; and
 * under it, once it is read, a link to it at its full size.
 */
function Pictured({ name, src, full, alt }: { name: string; src: string; full: string; alt: string }) {
  const [read, setRead] = useState(false);
  return (
    <div className="space-y-2">
      <div data-picture className="flex justify-center overflow-auto border border-outline-variant bg-surface-container p-2">
        <Picture
          src={src}
          alt={alt}
          label={`Reading ${name}…`}
          className="max-h-[70vh] max-w-full object-contain"
          onEnd={(size) => setRead(size !== null)}
        />
      </div>
      {read && (
        <Body size="small" component="p" className="font-mono">
          <a href={full} target="_blank" rel="noreferrer" className={cn(TEXT_LINK, 'underline')}>
            Full size
          </a>
        </Body>
      )}
    </div>
  );
}

/** A file the reader does not show: its type and size, and a link to download it. */
function Other({ name, href, size, mediaType }: { name: string; href: string; size: string | null; mediaType: string | null }) {
  const said = [mediaType, size].filter((part) => part !== null).join(' · ');
  return (
    <div data-other className="flex flex-wrap items-center gap-x-4 gap-y-2 border border-outline-variant bg-surface-container px-3 py-3">
      <Body size="medium" component="p" className="min-w-0 flex-1 wrap-anywhere">
        This file is not shown here{said === '' ? '' : ` (${said})`}.
      </Body>
      <Button variant="outlined" size="small" href={href} download={name}>
        Download
      </Button>
    </div>
  );
}

/**
 * The board's one file reader, for any file a page holds: a header (its glyph, its name cut in the middle where it is long, a word for its
 * kind, the parts of `about` with its line count where it is text, then Read/Source for a markdown file and the caller's `actions`),
 * then the file in the form it opens as (`content`): markdown read, with a Keys table of the keys it sets and its body, or as written;
 * source, highlighted; a picture; a download; or why it could not be read. It names no kind of file: the caller hands it each key typed
 * (`FileKey`). It is its own container, so it stacks when narrow whatever the window is.
 * @param props.glyph The file's glyph, drawn as the caller wants.
 * @param props.name The file's name, which names the region too.
 * @param props.kind One word for what the file is: card, step, agent, file.
 * @param props.about The parts of the file's second line, joined with a dot: its path, its type, its size.
 * @param props.content The file in the form it opens as.
 * @param props.note A quiet line under the file.
 * @param props.actions Controls beside Read/Source in the header, as the caller wants them.
 */
export function FileView({
  glyph,
  name,
  kind,
  about,
  content,
  note,
  actions,
}: {
  glyph: ReactNode;
  name: string;
  kind: string;
  about: readonly string[];
  content: FileContent;
  note?: ReactNode;
  actions?: ReactNode;
}) {
  const [asWritten, setAsWritten] = useState(false);
  return (
    <section aria-label={name} data-file-view className="@container/file min-w-0 space-y-4">
      <header className="space-y-1 border-b border-outline-variant pb-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex min-w-0 items-center gap-2">
            {glyph}
            <Body size="large" component="h2" className="min-w-0 font-mono">
              <FileName name={name} />
            </Body>
          </span>
          <Body size="small" colorRole="on-surface-variant">
            {kind}
          </Body>
          <span className="ml-auto inline-flex shrink-0 items-center gap-2">
            {actions}
            {content.form === 'markdown' && (
              <Button variant="outlined" size="xsmall" onPress={() => setAsWritten((was) => !was)}>
                {asWritten ? 'Read' : 'Source'}
              </Button>
            )}
          </span>
        </div>
        <Body size="small" colorRole="on-surface-variant" className="font-mono wrap-anywhere">
          {[...about, ...linesOf(content)].join(' · ')}
        </Body>
      </header>
      {content.form === 'markdown' &&
        (asWritten ? (
          <Source name={name} source={content.source} language="markdown" frontmatter />
        ) : (
          <>
            {content.keys.length > 0 && <Keys keys={content.keys} />}
            {content.read}
          </>
        ))}
      {content.form === 'source' && <Source name={name} source={content.source} language={content.language} frontmatter={false} />}
      {content.form === 'picture' && <Pictured name={name} src={content.src} full={content.full} alt={content.alt} />}
      {content.form === 'other' && <Other name={name} href={content.href} size={content.size} mediaType={content.mediaType} />}
      {content.form === 'unread' && content.trouble}
      {note !== undefined && (
        <Body size="small" colorRole="on-surface-variant" component="div">
          {note}
        </Body>
      )}
    </section>
  );
}
