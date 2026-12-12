/**
 * A markdown file read one part at a time: an outline of its headings and bold leads beside a reader (above it where the page is narrow).
 * The reader shows the picked item, its place in the file and Previous and Next; Edit works in place on that item alone, with Save the
 * one filled action, and the file is written whole through `save` with only that item's range changed (`withSegment`). Where `noun` is
 * given, an Add button opens an empty box that adds a new item (`withAdded`). A file with no item is read whole. One reader serves the
 * rules and what Nemia reads (`RulesTab`, `InstructionReader`).
 */
import { useMutation } from '@tanstack/react-query';
import { Fragment, useState, type ReactNode } from 'react';
import { CutPress } from '@/components/look';
import { Body, Button, Label, TextField } from '@/components/ui/ds';
import { ink } from '@/lib/meaning';
import { itemsOf, outlineOf, withAdded, withSegment, type Outline, type OutlineItem, type Segment } from '@/lib/outline';
import { Markdown } from '../markdown/Markdown';

/** The whole file as it reads once the box is saved: the item replaced, or a new one added and shown. */
const writeOf = (doing: Doing, words: string, outline: Outline, range: Segment, draft: string) =>
  doing === 'adding' ? { words: withAdded(words, outline, draft), show: addedAt(outline) } : { words: withSegment(words, range, draft) };

/** The write of the whole file: once done the reader reads again, at `show` where the write names the item to show. */
function useWrite(save: (words: string) => Promise<unknown>, setPicked: (at: number) => void, done: () => void) {
  return useMutation({
    mutationFn: ({ words }: { words: string; show?: number }) => save(words),
    onSuccess: (_saved, { show }) => {
      if (show !== undefined) setPicked(show);
      done();
    },
  });
}

/** The place, from 0, the item added by `withAdded` takes: after the last item of the first group that has one. */
const addedAt = (outline: Outline) => outline.groups.find((g) => g.items.length > 0)?.items.at(-1)?.number ?? 0;

/** What the reader is doing to the file: reading, editing the picked item (or the whole file where it has none), or adding one. */
type Doing = 'reading' | 'editing' | 'adding';

/** A segment's text as the reader shows it: a list entry's marker taken off, its lead kept. */
const shown = (text: string) => text.replace(/^(?:[-*+]|\d+[.)])\s+/, '').trimEnd();

/** The intro of the group an item opens, without its heading line: what stands between the heading and the item. */
const introOf = (words: string, outline: Outline, item: OutlineItem | undefined) => {
  const group = item === undefined ? undefined : outline.groups.find((g) => g.items[0] === item);
  if (group === undefined) return '';
  return words
    .slice(group.intro.start, group.intro.end)
    .replace(/^#{1,6}\s.*\n?/, '')
    .trim();
};

/** The outline: each group's title over its items, the picked one marked, a press picking one. */
function OutlineNav({
  outline,
  label,
  at,
  onPick,
}: {
  outline: Outline;
  label: string;
  at: number | undefined;
  onPick: (number: number) => void;
}) {
  return (
    <nav aria-label={label} data-outline className="flex min-w-0 flex-col gap-1 @3xl/page:w-72 @3xl/page:shrink-0">
      {outline.groups.map((g, gi) => (
        <Fragment key={gi}>
          {g.title !== null && g.items.length > 0 && (
            <Label component="span" size="medium" className="px-3 pt-2 text-on-surface-variant">
              {g.title}
            </Label>
          )}
          {g.items.map((it) => (
            <Button
              key={it.number}
              variant="outlined"
              size="small"
              data-outline-item={it.number}
              aria-current={at === it.number ? 'true' : undefined}
              className={at === it.number ? 'justify-start bg-secondary-container' : 'justify-start'}
              onPress={() => onPick(it.number)}
            >
              {it.number}. {it.title}
            </Button>
          ))}
        </Fragment>
      ))}
    </nav>
  );
}

/** What a person types to change the file: the box, Save the one filled action, Cancel and the line beside them. */
function ItemForm({
  doing,
  noun,
  note,
  draft,
  unchanged,
  pending,
  onDraft,
  onSubmit,
  onCancel,
}: {
  doing: 'editing' | 'adding';
  noun: string | undefined;
  note: string | undefined;
  draft: string;
  unchanged: boolean;
  pending: boolean;
  onDraft: (draft: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const adding = doing === 'adding';
  return (
    <form
      aria-label={adding ? `Add a ${noun ?? 'item'}` : 'Edit in place'}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!unchanged) onSubmit();
      }}
    >
      <TextField
        multiline
        label={adding ? `New ${noun ?? 'item'}` : 'Words'}
        value={draft}
        onChange={onDraft}
        inputClassName="min-h-40 font-mono"
        placeholder={adding ? '- **Its lead.** What it says.' : undefined}
      />
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" pending={pending} isDisabled={unchanged}>
          Save
        </CutPress>
        <Button variant="outlined" isDisabled={pending} onPress={onCancel}>
          Cancel
        </Button>
        {note !== undefined && (
          <Body component="span" size="small" className="text-on-surface-variant">
            {note}
          </Body>
        )}
      </div>
    </form>
  );
}

/** Previous and Next, each held at its end of the file. */
function Steps({ at, count, onStep }: { at: number; count: number; onStep: (to: number) => void }) {
  return (
    <div className="flex gap-2">
      <Button variant="outlined" size="xsmall" isDisabled={at === 0} onPress={() => onStep(at - 1)}>
        Previous
      </Button>
      <Button variant="outlined" size="xsmall" isDisabled={at === count - 1} onPress={() => onStep(at + 1)}>
        Next
      </Button>
    </div>
  );
}

/** The picked item as it reads: its group's intro where it opens the group, then its own text. */
function ItemText({ words, intro, text }: { words: string; intro: string; text: string | undefined }) {
  return (
    <Body component="div" size="medium" data-reader-text className="min-w-0">
      {intro !== '' && (
        <div data-reader-intro className="mb-3 text-on-surface-variant">
          <Markdown>{intro}</Markdown>
        </div>
      )}
      {words.trim() === '' ? <span className="text-on-surface-variant">Nothing written yet.</span> : <Markdown>{text ?? words}</Markdown>}
    </Body>
  );
}

/** Why the file was not written, in the api's words. */
function Refused({ message }: { message: string }) {
  return (
    <Body
      component="p"
      size="small"
      role="alert"
      data-reader-refused
      className={`font-mono break-words whitespace-pre-wrap ${ink.failure}`}
    >
      Not saved: {message}
    </Body>
  );
}

/** The head of the reader: where it is in the file, Edit and Add where it may, and the reader's ⋯. */
function ReaderHead({
  place,
  editable,
  noun,
  menu,
  onBegin,
}: {
  place: string;
  editable: boolean;
  noun: string | undefined;
  menu: ReactNode;
  onBegin: (doing: 'editing' | 'adding') => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label component="span" size="medium" data-reader-place className="text-on-surface-variant">
        {place}
      </Label>
      <span className="ml-auto flex items-center gap-2">
        {editable && (
          <Button variant="outlined" size="xsmall" data-reader-edit onPress={() => onBegin('editing')}>
            Edit
          </Button>
        )}
        {editable && noun !== undefined && (
          <Button variant="outlined" size="xsmall" data-reader-add onPress={() => onBegin('adding')}>
            Add a {noun}
          </Button>
        )}
        {menu}
      </span>
    </div>
  );
}

/**
 * The reader of `words`. `editable` is whether this page writes the file (a folder's file is read only); `note` is the line beside
 * Save; `noun` names what Add adds, none where nothing is added; `menu` is the reader's ⋯, drawn at its head; `save` writes the whole
 * file and resolves when it is written; `label` names the outline for a screen reader.
 */
export function OutlineReader({
  words,
  label,
  editable,
  note,
  noun,
  menu,
  save,
}: {
  words: string;
  label: string;
  editable: boolean;
  note?: string;
  noun?: string;
  menu?: ReactNode;
  save: (words: string) => Promise<unknown>;
}) {
  const outline = outlineOf(words);
  const items = itemsOf(outline);
  const [picked, setPicked] = useState(0);
  const [doing, setDoing] = useState<Doing>('reading');
  const [draft, setDraft] = useState('');
  const at = Math.min(picked, Math.max(items.length - 1, 0));
  const item = items[at];
  const range: Segment = item?.segment ?? { start: 0, end: words.length };
  const writing = useWrite(save, setPicked, () => setDoing('reading'));
  const begin = (next: Doing) => {
    writing.reset();
    setDraft(next === 'adding' ? '' : words.slice(range.start, range.end).trimEnd());
    setDoing(next);
  };
  const was = words.slice(range.start, range.end).trim();
  const reading = doing === 'reading';
  return (
    <div data-outline-reader className="flex min-w-0 flex-col gap-4 @3xl/page:flex-row @3xl/page:items-start">
      {items.length > 0 && (
        <OutlineNav
          outline={outline}
          label={label}
          at={item?.number}
          onPick={(number) => {
            setPicked(number - 1);
            setDoing('reading');
          }}
        />
      )}
      <section aria-label="Reader" data-reader className="flex min-w-0 flex-1 flex-col gap-3">
        <ReaderHead
          place={item === undefined ? 'The whole file' : `${at + 1} of ${items.length}`}
          editable={editable && reading}
          {...{ noun, menu }}
          onBegin={begin}
        />
        {reading ? (
          <ItemText
            words={words}
            intro={introOf(words, outline, item)}
            text={item === undefined ? undefined : shown(words.slice(range.start, range.end))}
          />
        ) : (
          <ItemForm
            doing={doing}
            noun={noun}
            note={note}
            draft={draft}
            unchanged={doing === 'adding' ? draft.trim() === '' : draft.trim() === was}
            pending={writing.isPending}
            onDraft={setDraft}
            onSubmit={() => writing.mutate(writeOf(doing, words, outline, range, draft))}
            onCancel={() => setDoing('reading')}
          />
        )}
        {writing.isError && <Refused message={writing.error.message} />}
        {reading && items.length > 1 && <Steps at={at} count={items.length} onStep={setPicked} />}
      </section>
    </div>
  );
}
