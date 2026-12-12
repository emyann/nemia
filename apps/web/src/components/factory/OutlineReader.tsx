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
import { Button, TextField } from '@/components/ui/ds';
import { ink } from '@/lib/meaning';
import { itemsOf, outlineOf, withAdded, withSegment, type Segment } from '@/lib/outline';
import { Markdown } from '../markdown/Markdown';

/** What the reader is doing to the file: reading, editing the picked item (or the whole file where it has none), or adding one. */
type Doing = 'reading' | 'editing' | 'adding';

/** A segment's text as the reader shows it: a list entry's marker taken off, its lead kept. */
const shown = (text: string) => text.replace(/^(?:[-*+]|\d+[.)])\s+/, '').trimEnd();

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
  const group = item === undefined ? undefined : outline.groups.find((g) => g.items[0] === item);
  const intro = group === undefined ? '' : words.slice(group.intro.start, group.intro.end).replace(/^#{1,6}\s.*\n?/, '').trim();
  const writing = useMutation({
    mutationFn: (next: string) => save(next),
    onSuccess: () => setDoing('reading'),
  });
  const begin = (next: Doing) => {
    writing.reset();
    setDraft(next === 'adding' ? '' : words.slice(range.start, range.end).trimEnd());
    setDoing(next);
  };
  const submit = () => writing.mutate(doing === 'adding' ? withAdded(words, outline, draft) : withSegment(words, range, draft));
  const unchanged = doing === 'adding' ? draft.trim() === '' : draft.trim() === words.slice(range.start, range.end).trim();
  return (
    <div data-outline-reader className="flex min-w-0 flex-col gap-4 @3xl/page:flex-row @3xl/page:items-start">
      {items.length > 0 && (
        <nav aria-label={label} data-outline className="flex min-w-0 flex-col gap-1 @3xl/page:w-72 @3xl/page:shrink-0">
          {outline.groups.map((g, gi) => (
            <Fragment key={gi}>
              {g.title !== null && g.items.length > 0 && <span className="px-3 pt-2 text-label-medium text-on-surface-variant">{g.title}</span>}
              {g.items.map((it) => (
                <Button
                  key={it.number}
                  variant="text"
                  size="small"
                  data-outline-item={it.number}
                  aria-current={items[at]?.number === it.number ? 'true' : undefined}
                  className={items[at]?.number === it.number ? 'justify-start bg-secondary-container' : 'justify-start'}
                  onPress={() => {
                    setPicked(it.number - 1);
                    setDoing('reading');
                  }}
                >
                  {it.number}. {it.title}
                </Button>
              ))}
            </Fragment>
          ))}
        </nav>
      )}
      <section aria-label="Reader" data-reader className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span data-reader-place className="text-label-medium text-on-surface-variant">
            {item === undefined ? 'The whole file' : `${at + 1} of ${items.length}`}
          </span>
          <span className="ml-auto flex items-center gap-2">
            {editable && doing === 'reading' && (
              <Button variant="outlined" size="xsmall" data-reader-edit onPress={() => begin('editing')}>
                Edit
              </Button>
            )}
            {editable && noun !== undefined && doing === 'reading' && (
              <Button variant="outlined" size="xsmall" data-reader-add onPress={() => begin('adding')}>
                Add a {noun}
              </Button>
            )}
            {menu}
          </span>
        </div>
        {doing === 'reading' ? (
          <div data-reader-text className="min-w-0 text-body-medium">
            {intro !== '' && <div data-reader-intro className="mb-3 text-on-surface-variant"><Markdown>{intro}</Markdown></div>}
            {words.trim() === '' ? (
              <span className="text-on-surface-variant">Nothing written yet.</span>
            ) : (
              <Markdown>{item === undefined ? words : shown(words.slice(range.start, range.end))}</Markdown>
            )}
          </div>
        ) : (
          <form
            aria-label={doing === 'adding' ? `Add a ${noun ?? 'item'}` : 'Edit in place'}
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!unchanged) submit();
            }}
          >
            <TextField
              multiline
              label={doing === 'adding' ? `New ${noun ?? 'item'}` : 'Words'}
              value={draft}
              onChange={setDraft}
              inputClassName="min-h-40 font-mono"
              placeholder={doing === 'adding' ? '- **Its lead.** What it says.' : undefined}
            />
            <div className="flex flex-wrap items-center gap-2">
              <CutPress type="submit" pending={writing.isPending} isDisabled={unchanged}>
                Save
              </CutPress>
              <Button variant="outlined" isDisabled={writing.isPending} onPress={() => setDoing('reading')}>
                Cancel
              </Button>
              {note !== undefined && <span className="text-body-small text-on-surface-variant">{note}</span>}
            </div>
          </form>
        )}
        {writing.isError && (
          <p role="alert" data-reader-refused className={`font-mono text-body-small break-words whitespace-pre-wrap ${ink.failure}`}>
            Not saved: {writing.error.message}
          </p>
        )}
        {doing === 'reading' && items.length > 1 && (
          <div className="flex gap-2">
            <Button variant="outlined" size="xsmall" isDisabled={at === 0} onPress={() => setPicked(at - 1)}>
              Previous
            </Button>
            <Button variant="outlined" size="xsmall" isDisabled={at === items.length - 1} onPress={() => setPicked(at + 1)}>
              Next
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
