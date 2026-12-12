import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { fileLines, frontmatterLines } from '@/lib/fileLines';
import type { FileKey, FileValue } from '@/lib/fileKeys';
import { markScrolls } from '@/lib/useScrollMark';
import { Body, Button, Title } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { Glyph } from './Glyph';
import { MarkOutline } from './GraphMark';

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
        className={cn(open && '[&_svg]:rotate-180')}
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
    return value.open === undefined ? (
      <span className="inline-flex items-center gap-1.5 font-mono wrap-anywhere">
        <Glyph name="schema" size={16} />
        {value.name}
      </span>
    ) : (
      <Button variant="text" size="xsmall" icon={() => <Glyph name="schema" size={16} />} onPress={value.open} className="font-mono">
        {value.name}
      </Button>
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

/** The file as written: a line each, numbered, the frontmatter muted, a long line wrapping inside the box. */
function Source({ name, source }: { name: string; source: string }) {
  const lines = fileLines(source);
  const front = frontmatterLines(lines);
  return (
    <Body size="small" component="div" className="contents">
      <div
        role="region"
        aria-label={`Source of ${name}`}
        data-source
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
              className={cn('min-h-[1lh] pr-3 font-mono whitespace-pre-wrap wrap-anywhere', i < front && 'text-on-surface-variant')}
            >
              {line}
            </code>
          </div>
        ))}
      </div>
    </Body>
  );
}

/**
 * The board's one file reader, for any markdown file with frontmatter: a header (its glyph, its name, a word for its kind, its path with
 * its line count, and Read/Source, the part's only control), then, in Read, a Keys table of the keys the file sets and its body
 * (`children`, drawn by the caller), or, in Source, the file exactly as written. It names no kind of file: the caller hands it each
 * key typed (`FileKey`). It is its own container, so it stacks when narrow whatever the window is.
 * @param props.glyph The file's glyph, drawn as the caller wants.
 * @param props.name The file's name, which names the region too.
 * @param props.kind One word for what the file is: card, step, agent.
 * @param props.path Where the file is.
 * @param props.source The file's text as written, whole.
 * @param props.keys A row for each key the file sets; none draws no Keys table.
 * @param props.children The file's body, drawn as the caller wants it.
 */
export function FileView({
  glyph,
  name,
  kind,
  path,
  source,
  keys,
  children,
}: {
  glyph: ReactNode;
  name: string;
  kind: string;
  path: string;
  source: string;
  keys: readonly FileKey[];
  children?: ReactNode;
}) {
  const [asWritten, setAsWritten] = useState(false);
  const count = fileLines(source).length;
  return (
    <section aria-label={name} data-file-view className="@container/file min-w-0 space-y-4">
      <header className="space-y-1 border-b border-outline-variant pb-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex min-w-0 items-center gap-2">
            {glyph}
            <Body size="large" component="h2" className="font-mono wrap-anywhere">
              {name}
            </Body>
          </span>
          <Body size="small" colorRole="on-surface-variant">
            {kind}
          </Body>
          <span className="ml-auto inline-flex shrink-0">
            <Button variant="outlined" size="xsmall" onPress={() => setAsWritten((was) => !was)}>
              {asWritten ? 'Read' : 'Source'}
            </Button>
          </span>
        </div>
        <Body size="small" colorRole="on-surface-variant" className="font-mono wrap-anywhere">
          {path} · {count} {count === 1 ? 'line' : 'lines'}
        </Body>
      </header>
      {asWritten ? (
        <Source name={name} source={source} />
      ) : (
        <>
          {keys.length > 0 && <Keys keys={keys} />}
          {children}
        </>
      )}
    </section>
  );
}
