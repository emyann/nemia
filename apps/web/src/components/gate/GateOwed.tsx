/**
 * The files a gate asks a yes for, judged one at a time: the look's frame over those it can show, a row for each it cannot, and Accept or
 * Decline for each. An answer goes on to the next file left and leaves the focus where it was, so a person answers with one key; nothing
 * is sent until the gate's press (`Gate.tsx`), and any answer can be changed before it. What moves comes from a press: the count rolls
 * and the words of a decline unfold. The pictures never do.
 */
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Choice, ChoiceGroup, FilesFrame, RollingCount } from '@/components/look';
import { Body, Button, Chip, Disclosure, DisclosurePanel, TextField } from '@/components/ui/ds';
import { filesShown } from '@/lib/filesShown';
import { draftOf, type FileDraft, fileNext, filesLeft, type OwedFiles, owedFiles } from '@/lib/gateOwed';
import { useFileRead } from '@/lib/useFileRead';
import { Markdown } from '../markdown/Markdown';
import { GateSection } from './GateSection';

/** A person's yes or no. */
type Answer = FileDraft['answer'];

/** What is told of an answer given: the yes or the no, and the words of a no. */
type OnSay = (answer: Answer, words: string) => void;

/** The place of the answers of the file the frame shows, among those of the rows, each at its path. */
const IN_FRAME = 'frame';
const rowOf = (path: string) => `row:${path}`;

/** The words of a no, in a box that takes the focus: Decline gives them, once there are some. */
function Declining({
  path,
  words,
  onWords,
  onSay,
  onCancel,
}: {
  path: string;
  words: string;
  onWords: (words: string) => void;
  onSay: () => void;
  onCancel: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector('textarea')?.focus(), []);
  return (
    <form
      ref={form}
      aria-label={`Decline ${path}`}
      className="space-y-3 pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (words.trim()) onSay();
      }}
    >
      <TextField aria-label="What is wrong" multiline value={words} onChange={onWords} supportingText="Its next try is told it." />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="tonal" isDisabled={!words.trim()}>
          Decline
        </Button>
        <Button variant="outlined" onPress={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Accept or Decline for one file, and the words of its no: written in place, and said under the choice once given. */
function FileAnswer({ path, place, draft, onSay }: { path: string; place: string; draft: FileDraft | undefined; onSay: OnSay }) {
  const root = useRef<HTMLDivElement>(null);
  const [writing, setWriting] = useState<{ path: string; words: string } | null>(null);
  const open = writing?.path === path;
  const write = () => setWriting(open ? null : { path, words: draft?.answer === 'decline' ? draft.words : '' });
  return (
    <div ref={root} data-file-answer={place} className="min-w-0">
      <ChoiceGroup
        aria-label={`Answer for ${path}`}
        value={draft?.answer ?? null}
        onChange={(answer: Answer) => {
          if (answer === 'decline') return write();
          setWriting(null);
          onSay('accept', '');
        }}
      >
        <Choice id="accept" data-answer="accept">
          Accept
        </Choice>
        <Choice id="decline" data-answer="decline">
          Decline
        </Choice>
      </ChoiceGroup>
      {draft?.answer === 'decline' && !open && (
        <div className="flex flex-wrap items-baseline gap-x-2 pt-2">
          <Body size="small" component="p" data-declined-words className="min-w-0 break-words whitespace-pre-wrap">
            {draft.words}
          </Body>
          <Button variant="outlined" size="xsmall" onPress={write}>
            Edit
          </Button>
        </div>
      )}
      <Disclosure isExpanded={open} onExpandedChange={(next) => !next && setWriting(null)} data-fold="decline">
        <DisclosurePanel isUnstyled>
          {open && (
            <Declining
              path={path}
              words={writing.words}
              onWords={(words) => setWriting({ path, words })}
              onSay={() => {
                setWriting(null);
                onSay('decline', writing.words);
              }}
              onCancel={() => {
                setWriting(null);
                root.current?.querySelector<HTMLElement>('[data-answer="decline"]')?.focus();
              }}
            />
          )}
        </DisclosurePanel>
      </Disclosure>
    </div>
  );
}

/** What the section is handed: see `GateOwed`. */
type Owed = {
  files: OwedFiles;
  drafts: readonly FileDraft[];
  onDrafts: ((drafts: readonly FileDraft[]) => void) | null;
};

/** The files in the order they are drawn, the one the frame shows, and what an answer does: it goes on to the next one left. */
function useJudging({ files: { items }, drafts, onDrafts }: Owed) {
  const section = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const said = (path: string, among = drafts) => {
    const file = items.find((one) => one.path === path);
    return file && draftOf(file, among);
  };
  const { framed, chips } = filesShown(owedFiles(items), 'viewer');
  const left = filesLeft(items, drafts);
  const order = [...framed.map((file) => file.id), ...chips.map((file) => file.path)];
  const placeOf = (path: string) => (framed.some((file) => file.id === path) ? IN_FRAME : rowOf(path));

  const focusOn = (place: string, answer: Answer) =>
    section.current?.querySelector<HTMLElement>(`[data-file-answer="${CSS.escape(place)}"] [data-answer="${answer}"]`)?.focus();

  const say = (path: string, answer: Answer, words: string) => {
    const file = items.find((one) => one.path === path);
    if (!file || !onDrafts) return;
    const next = [...drafts.filter((d) => d.path !== path), { path, content: file.content, answer, words }];
    onDrafts(next);
    const to = fileNext(
      order.map((one) => said(one, next) === undefined),
      order.indexOf(path),
    );
    const goes = (to === null ? undefined : order[to]) ?? path;
    if (placeOf(goes) === IN_FRAME) setPicked(goes);
    focusOn(placeOf(goes), placeOf(goes) === placeOf(path) ? answer : 'accept');
  };

  const acceptAll = () => {
    const [first] = order;
    if (!onDrafts || first === undefined) return;
    const yes = left.map(({ path, content }) => ({ path, content, answer: 'accept' as const, words: '' }));
    onDrafts([...drafts.filter((d) => !yes.some((y) => y.path === d.path)), ...yes]);
    focusOn(placeOf(first), 'accept');
  };

  const shown = framed.find((file) => file.id === picked) ?? framed[0];
  return { section, framed, chips, left, shown, show: setPicked, said, say, acceptAll };
}

/** What a plate says of an answer. */
const ANSWERED = { accept: 'accepted', decline: 'declined' } as const;

/** A file with no preview: a chip that opens it in a new tab, a word where it was added or removed, and its answers. */
function OwedRow({ path, url, says, children }: { path: string; url: string; says: string | undefined; children: ReactNode }) {
  return (
    <li data-owed-row={path} title={path} className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Chip
          href={url}
          target="_blank"
          rel="noreferrer"
          className="max-w-full"
          classNames={{ label: 'truncate font-mono tracking-normal normal-case' }}
        >
          {path}
        </Chip>
        {says !== undefined && (
          <Body size="small" component="span" colorRole="on-surface-variant">
            {says}
          </Body>
        )}
      </div>
      {children}
    </li>
  );
}

/**
 * The section of the files a gate asks about: how many are left, the frame, and a row for each file with no preview.
 * @param props.files The files the gate lists, and why they are not read where they are not.
 * @param props.drafts What the person said so far.
 * @param props.onDrafts Told what they said, each answer in place of the one before of its file; null for a viewer who may not answer,
 *   who sees the files alone.
 */
export function GateOwed({ files, drafts, onDrafts }: Owed) {
  const { section, framed, chips, left, shown, show, said, say, acceptAll } = useJudging({ files, drafts, onDrafts });
  const read = useFileRead(shown);
  const marked = framed.map((file) => {
    const draft = said(file.id);
    return draft === undefined ? file : { ...file, answered: ANSWERED[draft.answer] };
  });
  const answerOf = (path: string, place: string) =>
    onDrafts && <FileAnswer path={path} place={place} draft={said(path)} onSay={(answer, words) => say(path, answer, words)} />;

  return (
    <GateSection
      name="owed"
      title="Changed files"
      note={
        files.message ?? (
          <span data-files-left={left.length}>
            <RollingCount value={left.length} /> left
          </span>
        )
      }
      action={
        onDrafts && left.length > 1 ? (
          <Button variant="outlined" size="xsmall" data-accept-all onPress={acceptAll}>
            Accept all
          </Button>
        ) : undefined
      }
    >
      <div ref={section} className="flex min-w-0 flex-col gap-4 empty:hidden">
        {shown && (
          <FilesFrame
            files={marked}
            shown={shown.id}
            onShow={show}
            read={read}
            markdown={(source) => <Markdown>{source}</Markdown>}
            others={[]}
          />
        )}
        {shown && answerOf(shown.id, IN_FRAME)}
        {chips.length > 0 && (
          <ul className="flex flex-col gap-4">
            {chips.map((file) => (
              <OwedRow key={file.path} path={file.path} url={file.url} says={file.says}>
                {answerOf(file.path, rowOf(file.path))}
              </OwedRow>
            ))}
          </ul>
        )}
      </div>
    </GateSection>
  );
}
