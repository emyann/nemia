import { ByteSize } from 'effect';
import { PaperclipIcon } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CARD_FILES_BYTES_MOST, CARD_FILES_MOST, type CardFileStatus } from 'objects';
import { Body, DropZone, FileTrigger } from 'ui/ds';
import { FileName, Glyph, Reading, ReadingLines } from 'ui/parts';
import { FileTree, FileView, PendingButton, type FileContent, type FileTreeRow, ReadTrouble } from '@/components/look';
import { attachToCard, cardFileUrl, cardPreviewUrl, detachFromCard, type InboxCardPage } from '@/lib/api/inbox';
import { cardFileTextQuery } from '@/lib/cardFileText';
import { extensionOf, fileFormOf, languageOf, READ_MOST, treeWordOf } from 'ui/facts/fileForms';
import { startedCard } from '@/lib/inbox';
import { Markdown } from 'ui/parts';
import { CardFile } from './CardFile';

/** What a card carries at most, in words. */
const MOST_WORDS = `${CARD_FILES_MOST} files and ${ByteSize.format(ByteSize.bytes(CARD_FILES_BYTES_MOST))}`;

/** The row of the card's own file in the tree, and of the folder that holds the attached ones. */
const CARD_ROW = 'card';
const FOLDER_ROW = 'files';

/** The id of an attached file's row. */
const rowOf = (name: string) => `file:${name}`;

/** What an attached file says of itself beside its name: its type, its size, whether its text names it. */
const aboutOf = (file: CardFileStatus) =>
  [
    file.mediaType ?? null,
    file.size === undefined ? null : ByteSize.format(ByteSize.bytes(file.size)),
    file.inText ? 'in its text' : null,
  ].filter((part) => part !== null);

/** The api's refusal of the last change to the card's files, in full. */
function NotChanged({ message }: { message: string }) {
  return (
    <div data-refused className="space-y-1 border border-failure bg-failure-container px-3 py-2">
      <Body size="medium" className="font-medium text-on-failure-container">
        Not changed. The api refused it:
      </Body>
      <Body size="small" className="font-mono whitespace-pre-wrap break-words text-on-failure-container">
        {message}
      </Body>
    </div>
  );
}

/**
 * Where files are dropped or chosen to attach to a card, with what a card carries at most and the api's refusal of the last change. Its
 * press waits while an attachment is `pending`, and the zone is off while that or another change (`held`) is out.
 */
function AttachZone({
  pending,
  held,
  onAttach,
  refused,
}: {
  pending: boolean;
  held: boolean;
  onAttach: (files: File[]) => void;
  refused: string | null;
}) {
  return (
    <div className="space-y-2">
      <DropZone
        aria-label="Files to attach to the card"
        isDisabled={pending || held}
        className="flex-row flex-wrap justify-start gap-3 p-3 text-start"
        onDrop={(event) => {
          void Promise.all(event.items.flatMap((item) => (item.kind === 'file' ? [item.getFile()] : []))).then(onAttach);
        }}
      >
        <PaperclipIcon aria-hidden size={20} className="shrink-0" />
        <span className="min-w-0 flex-1">
          <Body size="medium" component="span" className="block">
            Attach files: drop them here, or
          </Body>
          <Body size="small" colorRole="on-surface-variant" component="span" className="block">
            A card carries {MOST_WORDS} at most.
          </Body>
        </span>
        <FileTrigger allowsMultiple onSelect={(list) => onAttach([...(list ?? [])])}>
          <PendingButton pending={pending} isDisabled={held} variant="tonal" size="small">
            Choose files
          </PendingButton>
        </FileTrigger>
      </DropZone>
      {refused !== null && <NotChanged message={refused} />}
    </div>
  );
}

/** The tree's rows: the card's own file, then the folder of its attached files, each with its glyph and word. */
const rowsOf = (card: InboxCardPage) => {
  const rows: FileTreeRow[] = [{ id: CARD_ROW, name: card.file.split('/').at(-1) ?? card.file, glyph: 'inbox', word: 'card', depth: 0 }];
  if (card.files.length === 0) return rows;
  rows.push({ id: FOLDER_ROW, name: 'files', glyph: 'folder', word: String(card.files.length), depth: 0, opens: false });
  for (const file of card.files) {
    const { glyph, word } = treeWordOf(file.name, file.mediaType ?? null);
    rows.push({ id: rowOf(file.name), name: file.name, glyph, word: file.kept ? word : 'let go of', depth: 1 });
  }
  return rows;
};

/** What an attached file's reader is handed for its bytes read as `text` (null where they are not text), by its name and stored type. */
const contentOf = (file: CardFileStatus, href: string, text: string | null | undefined) => {
  const extension = extensionOf(file.name);
  const mediaType = file.mediaType ?? null;
  const size = file.size === undefined ? null : ByteSize.format(ByteSize.bytes(file.size));
  const other = { form: 'other', href, size, mediaType } satisfies FileContent;
  if (text === null || text === undefined) return { content: other as FileContent, said: false };
  const form = fileFormOf({ extension, mediaType, text: true });
  const said = mediaType !== null && !mediaType.startsWith('text/');
  if (form === 'markdown') return { content: { form, source: text, keys: [], read: <Markdown>{text}</Markdown> } as FileContent, said };
  if (form === 'source') return { content: { form, source: text, language: languageOf(extension) } as FileContent, said };
  return { content: other as FileContent, said: false };
};

/** A file its factory no longer keeps: its name, its Remove, and the failure line, with nothing to show. */
function NotKept({ name, remove }: { name: string; remove: React.ReactNode }) {
  return (
    <div data-not-kept className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Body size="large" component="p" className="min-w-0 font-mono">
          <FileName name={name} />
        </Body>
        {remove}
      </div>
      <div className="border border-failure bg-failure-container px-3 py-2">
        <Body size="medium" className="text-on-failure-container">
          Let go of: attach it again.
        </Body>
      </div>
    </div>
  );
}

/**
 * An attached file in the reader: a picture's preview, with a link to its full size; a file kept and small enough read as text, whose
 * bytes decide whether it is read as markdown, as source highlighted by its extension, or said by name, size and type with a download;
 * one that could not be read said so in its place; a file too large said so; and a file no longer kept said so, with nothing to show.
 */
function Attached({ card, file, remove }: { card: InboxCardPage; file: CardFileStatus; remove: React.ReactNode }) {
  const href = cardFileUrl(card, file.file);
  const mediaType = file.mediaType ?? null;
  const picture = file.kept && fileFormOf({ extension: extensionOf(file.name), mediaType, text: null }) === 'picture';
  const readable = file.kept && !picture && (file.size === undefined || file.size <= READ_MOST);
  const { data: text, error, isPending } = useQuery({ ...cardFileTextQuery(card, file.file), enabled: readable });
  const header = {
    glyph: <Glyph name={treeWordOf(file.name, mediaType).glyph} size={16} />,
    name: file.name,
    kind: 'file',
    actions: remove,
  };
  const about = aboutOf(file);
  if (!file.kept) return <NotKept name={file.name} remove={remove} />;
  if (picture)
    return (
      <FileView {...header} about={about} content={{ form: 'picture', src: cardPreviewUrl(card, file.file), full: href, alt: file.name }} />
    );
  if (readable && isPending)
    return (
      <Reading label={`Reading ${file.name}…`}>
        <Body size="medium" component="div">
          <ReadingLines widths={['w-1/2', 'w-full', 'w-11/12', 'w-5/6', 'w-full', 'w-2/3']} className="gap-2" />
        </Body>
      </Reading>
    );
  if (readable && text === undefined && error !== null)
    return <FileView {...header} about={about} content={{ form: 'unread', trouble: <ReadTrouble what={file.name} error={error} /> }} />;
  const { content, said } = contentOf(file, href, readable ? text : null);
  return <FileView {...header} about={about} content={content} note={said ? `Stored as ${mediaType}; shown as text.` : undefined} />;
}

/**
 * The card's Files tab: a tree of the card's own file first, then its attached files, and the file that is open in the board's one
 * reader, as GitHub opens files. Before the card is started the tree has the drop zone under it, and each attached file a Remove.
 * @param props.card The card, as its page reads it.
 * @param props.open The attached file that is open, by its name in the card; none for the card's own file.
 * @param props.onOpen Opens an attached file, or the card's own for none.
 */
export function CardFilesTab({
  card,
  open,
  onOpen,
}: {
  card: InboxCardPage;
  open: string | undefined;
  onOpen: (file: string | undefined) => void;
}) {
  const queryClient = useQueryClient();
  const changed = () => queryClient.invalidateQueries({ queryKey: ['inbox'] });
  const attach = useMutation({ mutationFn: (given: File[]) => attachToCard(card, given), onSuccess: changed });
  const detach = useMutation({
    mutationFn: (file: string) => detachFromCard(card, file),
    onSuccess: (_, file) => {
      if (open === file) onOpen(undefined);
      return changed();
    },
  });
  const canChange = !startedCard(card);
  const opened = open === undefined ? undefined : card.files.find((file) => file.name === open);
  const rows = rowsOf(card);
  const refusal = attach.error ?? detach.error;
  return (
    <div className="grid gap-6 @3xl/page:grid-cols-[22rem_minmax(0,1fr)]">
      <FileTree
        label="Files"
        rows={rows}
        selected={opened === undefined ? CARD_ROW : rowOf(opened.name)}
        onOpen={(id) => {
          onOpen(id === CARD_ROW ? undefined : id.slice('file:'.length));
        }}
        foot={
          canChange ? (
            <AttachZone
              pending={attach.isPending}
              held={detach.isPending}
              onAttach={(given) => given.length > 0 && attach.mutate(given)}
              refused={refusal === null ? null : refusal.message}
            />
          ) : undefined
        }
      />
      <div className="min-w-0">
        {opened === undefined ? (
          <CardFile card={card} />
        ) : (
          <Attached
            key={opened.name}
            card={card}
            file={opened}
            remove={
              canChange ? (
                <PendingButton
                  variant="outlined"
                  size="xsmall"
                  pending={detach.isPending && detach.variables === opened.name}
                  isDisabled={attach.isPending || detach.isPending}
                  onPress={() => detach.mutate(opened.name)}
                >
                  Remove
                </PendingButton>
              ) : undefined
            }
          />
        )}
      </div>
    </div>
  );
}
