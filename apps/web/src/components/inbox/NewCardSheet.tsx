import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { CARD_FILES_MOST } from 'objects';
import { Body, Checkbox, IconButton, SideSheet } from '@/components/ui/ds';
import { CutComboBox, CutPress, CutSelect, CutTextArea, CutTextField } from '@/components/look';
import { factoriesQuery, type Factory } from '@/lib/api/factories';
import { fileCard, inboxPageQuery, queueCard } from '@/lib/api/inbox';
import { cardFiling, factoriesOffered, factoryPreset, labelsMissingSaid } from '@/lib/inbox';
import { inputsAdded } from '@/lib/startInputs';
import { sayWritten } from '@/lib/written';
import { ReadTrouble } from '../frame/ReadTrouble';
import { StartInputs } from '../run/StartInputs';
import { useCardsFound } from './useCardsFound';

/** What a card is filed with: its first line, the title, and below it the details. */
const bodyOf = (title: string, details: string) => (details.trim() === '' ? title.trim() : `${title.trim()}\n\n${details.trim()}`);

/** A list of what was added to the card, each with the key that takes it off: the cards it runs after, the labels it carries. */
function Added({ label, items, onRemove }: { label: string; items: readonly string[]; onRemove: (item: string) => void }) {
  if (items.length === 0) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item} className="flex items-center gap-1">
          <Body size="small" component="span" className="font-mono">
            {item}
          </Body>
          <IconButton size="xsmall" variant="standard" icon={X} aria-label={`Take ${item} off`} onPress={() => onRemove(item)} />
        </li>
      ))}
    </ul>
  );
}

/**
 * The cards a new card runs after: a field that finds a card by its words and adds it, and the ones added, each with the key that takes
 * it off.
 */
function AfterField({ after, onChange }: { after: readonly string[]; onChange: (names: string[]) => void }) {
  const [text, setText] = useState('');
  const found = useCardsFound(text, after);
  const add = (name: string) => {
    setText('');
    onChange([...after, name]);
  };
  return (
    <div className="flex flex-col gap-2">
      <CutComboBox
        label="Run it after"
        text={text}
        onText={setText}
        suggestions={found.suggestions}
        reading={found.reading}
        onPick={add}
        onSubmit={add}
        placeholder="Find a card by its words"
      />
      {found.error !== null && <ReadTrouble what="the cards" error={found.error} size="small" />}
      <Added label="Runs after" items={after} onRemove={(name) => onChange(after.filter((n) => n !== name))} />
    </div>
  );
}

/**
 * The labels of a new card: a field that suggests those in use, each with how many cards hold it, and takes a `key=value` typed, and the
 * ones added.
 */
function LabelsField({ labels, onChange }: { labels: readonly string[]; onChange: (labels: string[]) => void }) {
  const [text, setText] = useState('');
  const { data, error, isPending } = useQuery(inboxPageQuery({ limit: 1 }));
  const inUse = data?.labels ?? [];
  const word = text.trim().toLowerCase();
  const suggestions = inUse
    .filter((l) => !labels.includes(`${l.key}=${l.value}`) && `${l.key}=${l.value}`.toLowerCase().includes(word))
    .slice(0, 8)
    .map((l) => ({ id: `${l.key}=${l.value}`, label: `${l.key}: ${l.value}`, hint: String(l.cards) }));
  const add = (label: string) => {
    setText('');
    if (/^[^=\s]+=\S+$/.test(label) && !labels.includes(label)) onChange([...labels, label]);
  };
  return (
    <div className="flex flex-col gap-2">
      <CutComboBox
        label="Labels"
        text={text}
        onText={setText}
        suggestions={suggestions}
        reading={isPending}
        onPick={add}
        onSubmit={add}
        placeholder="key=value"
      />
      {data === undefined && error !== null && <ReadTrouble what="the labels in use" error={error} size="small" />}
      <Added label="Labels" items={labels} onRemove={(label) => onChange(labels.filter((l) => l !== label))} />
    </div>
  );
}

/** What a filing was refused with, in the api's words. */
function NotFiled({ message }: { message: string }) {
  return (
    <div data-refused className="space-y-1 border border-failure bg-failure-container px-3 py-2">
      <Body size="medium" className="font-medium text-on-failure-container">
        Not filed. The api refused it:
      </Body>
      <Body size="small" className="font-mono whitespace-pre-wrap break-words text-on-failure-container">
        {message}
      </Body>
    </div>
  );
}

/**
 * The factory and workflow a new card runs in: the factory picked among those offered, and the workflows it offers by name. While the
 * factories are read the field says so and takes no press; a read that failed says why under it.
 */
function PlaceFields({
  read,
  offered,
  factory,
  picked,
  onFactory,
  onWorkflow,
}: {
  read: { isPending: boolean; isError: boolean; error: unknown };
  offered: ReturnType<typeof factoriesOffered<Factory>>;
  factory: Factory | null;
  picked: string | null;
  onFactory: (name: string) => void;
  onWorkflow: (name: string) => void;
}) {
  return (
    <>
      <CutSelect
        label="Factory"
        value={factory?.name ?? ''}
        onChange={onFactory}
        isDisabled={read.isPending}
        choices={
          read.isPending ? [] : [{ id: '', label: 'No factory: chosen at start' }, ...offered.map((f) => ({ id: f.name, label: f.name }))]
        }
        placeholder={read.isPending ? 'Reading factories…' : 'No factory: chosen at start'}
      />
      {read.isError && offered.length === 0 && <ReadTrouble what="the factories" error={read.error} size="small" />}
      {factory && (
        <CutSelect
          label="Workflow"
          value={picked ?? ''}
          onChange={onWorkflow}
          isDisabled={(factory.workflows ?? []).length === 0}
          choices={[{ id: '', label: 'None: chosen at start' }, ...(factory.workflows ?? []).map((name) => ({ id: name, label: name }))]}
          placeholder="None: chosen at start"
        />
      )}
    </>
  );
}

/**
 * The form of a new card, in the side sheet: its title and details, the factory and workflow it runs in, the cards it runs after (found
 * by their words), its labels (suggested from those in use, with how many cards hold each), its files, and whether it starts once it
 * is filed. File card is the one filled press. `shown` is the factory the page is of, which the form starts on; `onDone` closes the
 * sheet. Filed, the snackbar names the card and offers Open, and names each label key its factory requires that the card lacks, which
 * refuses nothing; a refusal stays in the form, in the api's words.
 */
export function NewCardForm({ shown, onDone }: { shown: string | undefined; onDone: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const factories = useQuery(factoriesQuery);
  const offered = factoriesOffered(factories.data ?? []);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [workflow, setWorkflow] = useState('');
  const [after, setAfter] = useState<string[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [given, setGiven] = useState<File[]>([]);
  const [starts, setStarts] = useState(false);
  const factory = offered.find((f) => f.name === (chosen ?? factoryPreset(shown, offered))) ?? null;
  const picked = factory?.workflows?.includes(workflow) ? workflow : null;
  const file = useMutation({
    mutationFn: async () => {
      const filed = await fileCard({
        ...cardFiling({ idea: bodyOf(title, details), factory, workflow: picked }),
        label: labels,
        after,
        given,
      });
      const queued = starts && factory !== null && picked !== null;
      if (queued) await queueCard({ name: filed.name, factory: factory.name });
      return { name: filed.name, started: queued, missing: labelsMissingSaid(filed.labelsMissing) };
    },
    onSuccess: ({ name, started, missing }) => {
      sayWritten(started ? 'started' : 'filed', name, () => void navigate({ to: '/inbox/$name', params: { name } }), missing?.sentence);
      void queryClient.invalidateQueries({ queryKey: ['inbox'] });
      onDone();
    },
  });
  return (
    <form
      aria-label="New card"
      className="flex flex-col gap-4"
      onPaste={(event) => {
        const pasted = [...event.clipboardData.files];
        if (pasted.length > 0) setGiven(inputsAdded(given, pasted));
      }}
      onSubmit={(event) => {
        event.preventDefault();
        file.mutate();
      }}
    >
      <CutTextField label="Title" value={title} onChange={setTitle} isRequired />
      <CutTextArea label="Details" value={details} onChange={setDetails} placeholder="What it is about." />
      <PlaceFields
        read={factories}
        offered={offered}
        factory={factory}
        picked={picked}
        onFactory={(name) => {
          setChosen(name);
          setWorkflow('');
        }}
        onWorkflow={setWorkflow}
      />
      <AfterField after={after} onChange={setAfter} />
      <LabelsField labels={labels} onChange={setLabels} />
      <StartInputs
        label="Files"
        note={`A picture its text names, ![shot](shot.png), is shown on its page. ${CARD_FILES_MOST} files at most.`}
        files={given}
        onChange={setGiven}
        isDisabled={file.isPending}
      />
      <Checkbox isSelected={starts} onChange={setStarts} isDisabled={factory === null || picked === null}>
        Start it once it is filed
      </Checkbox>
      {file.isError && <NotFiled message={file.error.message} />}
      <div className="flex items-center gap-3">
        <CutPress pending={file.isPending} type="submit" isDisabled={title.trim() === ''}>
          {file.isPending ? 'Filing…' : 'File card'}
        </CutPress>
      </div>
    </form>
  );
}

/**
 * The page's New card: the one filled press of the Inbox, which opens the new card's side sheet (`NewCardForm`). `factory` is the factory
 * the page is of, where it is a factory's.
 */
export function NewCard({ factory }: { factory?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <CutPress onPress={() => setOpen(true)} data-new-card="">
        New card
      </CutPress>
      <SideSheet variant="modal" title="New card" isOpen={open} onClose={() => setOpen(false)} className="from-yours">
        {open && <NewCardForm shown={factory} onDone={() => setOpen(false)} />}
      </SideSheet>
    </>
  );
}
