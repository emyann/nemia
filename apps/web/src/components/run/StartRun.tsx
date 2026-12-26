import { useId, useState } from 'react';
import { waitTitle } from '@/lib/blocking';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { startRun, type Place, type Started, type WorkflowRow } from '../../lib/api/workflows.ts';
import type { RunView } from '../../lib/api/judged.ts';
import { files as startFiles } from '../../lib/api/objects.ts';
import { startCard } from '../../lib/api/inbox.ts';
import { standingOf, titleOf } from '../../lib/factory';
import { usePickerRuns } from '../../lib/pickerRuns.ts';
import { ContextPicker, ShowOlder } from '../agent/ContextPicker';
import { runsMoved } from '@/lib/runWrites';
import { namespaceOf } from '@/lib/factories';
import { Reading, PendingButton } from '@/components/look';
import { listPicked, type Picked, pickOf, type Refusal, refusalOf } from '@/lib/refusal';
import { RefusalBox } from '../remedy/RefusalBox';
import { Body, Checkbox, Skeleton, TextField } from '@/components/ui/ds';
import { pastLimit, StartInputs } from './StartInputs';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * A brief, the runs the new run waits on, the runs it reads as context (`ContextPicker`), and the button that starts a run of the
 * workflow with them: then the new run, linked to its page, or the api's refusal in full — the loader's, the CLI `start`'s
 * (`afterRefusal`'s, for a run it will not wait on, or `contextRefusal`'s, for one it will not read), or its own about the brief.
 *
 * Given a `card`, it starts that inbox card through the Card's verb (`startCard`), as the CLI's `start <inbox>/<card>.md --brief <brief>`
 * does: the brief is prefilled with the card's body, to make into the work, and the start is refused in the package's words — a card not
 * there, one started already. `onStarted` is told of a start the api took, the card staying in the inbox as `started`, which the caller
 * shows; the Workflows page gives none, and says where the run is itself. `repo` is where the run starts: for a card, the repository its
 * factory wires for the workflow (`startRepo`), what the runs to wait on are listed from. A card's start sits under the workflow it
 * picks, with no rule of its own above it. `place` starts it in a factory, on one of its repositories, which `repo` then is too; a card's
 * start sends the factory alone, and the workflow by its name (`startCard`), for the factory places its run.
 *
 * A start reads the list of runs again alone (`exact`): a prefix would reach every run's decision,
 * which is keyed by the run's state and read again under a key of its own.
 *
 * Files the run is handed (`StartInputs`), as the client hands a start its inputs, are uploaded when Start is pressed, one after another,
 * into the namespace the start goes to, then named among its inputs by their ids (`startRun`, `startCard`); the button says how many
 * are sent. A file past the files api's limit keeps the form from starting. The ids of those uploaded are kept while the form lives, so a
 * start refused for another reason sends none of them again; a start the api took clears them with the brief, and one refused for a file
 * the api keeps no more (`files.unkept`, by the refusal's causes alone) forgets that file's id, so the next press uploads it again.
 *
 * A card's inbox is read again after any answer to its start. Taken, the card stays in it, `started`; refused, it may have left or
 * started behind the page's back — a 404 for a card dropped, a 409 for one started — and this form with it. So the caller given
 * `onRefused` shows the refusal where it outlives the form, told it and null when the start is asked again; the form then shows none of
 * its own. A refusal carries its ways out and how the form makes the start again (`START_KEYS`): what was asked, with what a person picked
 * laid over it, which it still does once it has closed.
 */
export function StartRun({ repo, ...asks }: Asks & { repo?: string }) {
  const { workflow, card, place, onRefused } = asks;
  const { start, refusal, handed, brief, setBrief, after, setAfter, context, setContext } = useStart(asks);
  return (
    <div className="space-y-3">
      <form
        aria-label={card ? `Start ${card.name}` : `Start a run of ${workflow.name}`}
        className={card ? 'space-y-2' : 'space-y-2 border-t border-outline-variant pt-4'}
        onSubmit={(event) => {
          event.preventDefault();
          start.mutate({ workflow: workflow.name, brief, after, context, files: handed.files });
        }}
      >
        <TextField
          multiline
          label={card ? 'Brief' : 'Start a run'}
          value={brief}
          onChange={setBrief}
          placeholder="What to do"
          className="w-full"
        />
        <StartInputs {...handed.drawn(start.isPending)} />
        <AfterPicker selected={after} onChange={setAfter} />
        <ContextPicker selected={context} onChange={setContext} />
        <div className="flex flex-wrap items-center gap-3">
          <StartPress pending={start.isPending} held={!brief.trim() || handed.files.some(pastLimit)}>
            {startWords(start.isPending, handed.files.length, handed.sent)}
          </StartPress>
          <Where workflow={workflow} repo={repo} factory={place?.factory} card={!!card} />
        </div>
        {start.isSuccess && <StartedLine id={start.data.id} after={start.variables.after} />}
      </form>
      {!onRefused && (
        <RefusalBox
          refusal={refusal}
          not="Not started"
          namespace={namespaceOf(start.variables?.factory ?? place?.factory)}
          onDone={() => start.reset()}
        />
      )}
    </div>
  );
}

/** What a start form is of, and whom it tells: `card` starts that filed card, `place` is where a run with no card starts. */
type Asks = {
  workflow: WorkflowRow;
  card?: { name: string; factory: string | null; body: string };
  place?: Place;
  onStarted?: (started: Started) => void;
  onRefused?: (refusal: Refusal | null) => void;
};

/** A start form's fields and its one write, with the refusal it last met. */
function useStart({ workflow, card, place, onStarted, onRefused }: Asks) {
  const queryClient = useQueryClient();
  const [brief, setBrief] = useState(card?.body ?? '');
  const [after, setAfter] = useState<string[]>([]);
  const [context, setContext] = useState<string[]>([]);
  const handed = useHandedFiles();
  const start = useMutation({
    mutationFn: (asked: Asked) => {
      const start = {
        workflow: asked.workflow,
        brief: asked.brief,
        ...(asked.after.length ? { after: asked.after } : {}),
        ...(asked.context.length ? { context: asked.context } : {}),
        ...(asked.files.length ? { files: handed.sending(asked.files) } : {}),
      };
      const at = asked.factory === undefined ? place : { factory: asked.factory };
      if (card) return startCard(card, start, at?.factory);
      return startRun(asked.workflow === workflow.name && at === place ? { ...start, from: workflow.from } : start, at);
    },
    onMutate: () => onRefused?.(null),
    onSuccess: (started) => {
      if (!card) {
        setBrief('');
        setAfter([]);
        setContext([]);
        handed.clear();
      }
      void runsMoved(queryClient);
      onStarted?.(started);
    },
    onError: (error, asked) => {
      handed.refused(error, asked.files);
      onRefused?.(refused(error, asked));
    },
    onSettled: () => {
      if (card) void queryClient.invalidateQueries({ queryKey: ['inbox'] });
    },
  });

  const refused = (error: Error, asked: Asked) =>
    refusalOf(error, { command: 'start', keys: START_KEYS, holds: ['brief'], make: (picked) => start.mutate(askedAgain(asked, picked)) });

  const refusal = start.isError ? refused(start.error, start.variables) : null;
  return { start, refusal, handed, brief, setBrief, after, setAfter, context, setContext };
}

/** The form's Start: it waits while its press is out (`pending`), and is disabled while `held`. */
function StartPress({ pending, held, children }: { pending: boolean; held: boolean; children: string }) {
  return (
    <PendingButton pending={pending} variant="outlined" type="submit" size="xsmall" isDisabled={held}>
      {children}
    </PendingButton>
  );
}

/** What a start was asked with. */
type Asked = {
  workflow: string;
  /** The factory picked in a way out; the form's own place where none was. */
  factory?: string;
  brief: string;
  after: string[];
  context: string[];
  files: File[];
};

/** What of a refused start the form can change, by the keys of the `start` command. */
const START_KEYS = ['workflows', 'factory', 'after', 'context'];

/** The start `asked` with what was picked of it laid over, everything else as it was. */
const askedAgain = (asked: Asked, picked: readonly Picked[]) => {
  const factory = pickOf(picked, 'factory') ?? asked.factory;
  return {
    ...asked,
    workflow: pickOf(picked, 'workflows') ?? asked.workflow,
    ...(factory === undefined ? {} : { factory }),
    after: listPicked(asked.after, picked, 'after'),
    context: listPicked(asked.context, picked, 'context'),
  } satisfies Asked;
};

/**
 * The files a start hands its run, as the form lists them, with how many of them a press has uploaded and the ids of those it has, kept
 * while the form lives so a start refused for another reason sends none again (`sending`); `refused` forgets the id of each file a
 * refusal says the api keeps no more, `clear` empties both once a start is taken, and `drawn` is what
 * `StartInputs` is drawn with while a start is pressed or not.
 */
function useHandedFiles() {
  const [files, setFiles] = useState<File[]>([]);
  const [uploaded] = useState(() => new Map<File, string>());
  const [sent, setSent] = useState(0);
  const sending = (listed: File[]) => {
    setSent(0);
    return { listed, sent: uploaded, onSent: setSent };
  };
  const refused = (refusal: Error, listed: readonly File[]) => {
    startFiles.unkept(listed, uploaded, refusal);
  };
  const clear = () => {
    setFiles([]);
    uploaded.clear();
  };
  const drawn = (pending: boolean) => ({
    files,
    onChange: setFiles,
    sent,
    uploading: pending && files.length > 0,
    isDisabled: pending,
  });
  return { files, sent, sending, refused, clear, drawn };
}

/** What the Start button says: Start, or while pressed, which file of how many it uploads, then Starting. */
const startWords = (pending: boolean, files: number, sent: number) =>
  !pending ? 'Start' : files > 0 && sent < files ? `Uploading ${sent + 1} of ${files}…` : 'Starting…';

/**
 * That run `id` was started, linked to its page, and when its steps are filed: on the daemon's next pass, once each of `after` has
 * succeeded.
 */
function StartedLine({ id, after }: { id: string; after: readonly string[] }) {
  return (
    <Body size="medium" data-started={id}>
      Started{' '}
      <Link to="/runs/$runId" params={{ runId: id }} className="font-mono underline underline-offset-2">
        <Body size="medium" component="span">
          {id}
        </Body>
      </Link>
      . Nothing is filed until the daemon&apos;s next pass
      {after.length > 0 && (
        <>
          , and {after.join(' and ')} {after.length > 1 ? 'have' : 'has'} succeeded
        </>
      )}
      .
    </Body>
  );
}

/**
 * Where a start runs: in folders, for a team whose every step works in one, else on `repo` — the repository of a factory that attaches the
 * workflow when none is given, the default factory working on none — and in `factory` when one is named; from the workflow's folder; and,
 * for a card, that it stays in the inbox, listed as started.
 */
function Where({ workflow, repo, factory, card }: { workflow: WorkflowRow; repo?: string; factory?: string; card: boolean }) {
  return (
    <Body size="small" component="span" colorRole="on-surface-variant" className="min-w-0">
      {workflow.folderTeam ? (
        'Works in folders it makes for each step'
      ) : (
        <>Runs in {repo ? <code className="font-mono break-all">{repo}</code> : 'the repository of a factory that attaches it'}</>
      )}
      {factory && (
        <>
          {' '}
          in the factory <code className="font-mono">{factory}</code>
        </>
      )}
      , from <code className="font-mono break-all">{workflow.dir}</code>
      {card && ', and the card stays in the inbox, listed as started'}.
    </Body>
  );
}

/**
 * The runs a new run waits on (the CLI's `start --after`): every run of the store, those not finished newest
 * created first, then the finished newest finished first, a page of them at a time with Show older for the next (`usePickerRuns`), each
 * by its title and id, picked as many as it waits on. None is left out for a reason the board would have to work out — which runs it may
 * wait on is the package's to say (`afterRefusal`), and its refusal is shown with the start's.  The runs not finished are
 * read as the picker opens, not on the list's beat, and read again with the feed. A title wraps within its row, read whole, and no row
 * runs past the card it is in, however long the title.
 */
function AfterPicker({ selected, onChange }: { selected: readonly string[]; onChange: (after: string[]) => void }) {
  const runs = usePickerRuns();
  const legend = useId();
  const offered: RunView[] | null = runs.reading ? null : [...runs.open, ...runs.finished];

  return (
    <fieldset aria-labelledby={legend} className="min-w-0 space-y-1.5">
      <Body size="medium" component="legend" id={legend} className="font-medium">
        After
      </Body>
      <Body size="small">Starts once each succeeds, handed what each concluded.</Body>
      {runs.error ? (
        <ReadTrouble what="the runs to wait on" error={runs.error} size="small" />
      ) : !offered ? (
        <Reading label="Reading the runs…" className="divide-y divide-outline-variant border border-outline">
          {[0, 1, 2].map((at) => (
            <Body size="medium" component="div" key={at} className="flex items-center gap-2 px-2 py-1">
              <Skeleton shape="rectangle" className="size-4" />
              <Skeleton className="flex-1" />
            </Body>
          ))}
        </Reading>
      ) : !offered.length ? (
        <Body size="small">No run to wait on.</Body>
      ) : (
        <ul aria-label="Runs to wait on" className="max-h-44 divide-y divide-outline-variant overflow-y-auto border border-outline">
          {offered.map((run) => (
            <li key={run.id} data-run={run.id}>
              <Checkbox
                value={run.id}
                isSelected={selected.includes(run.id)}
                onChange={(checked) => onChange(checked ? [...selected, run.id] : selected.filter((id) => id !== run.id))}
                className="flex w-full cursor-pointer px-2 hover:bg-surface-container-high"
              >
                <Body size="medium" component="span" className="flex min-w-0 flex-1 items-baseline gap-2">
                  <span data-run-title className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]" title={titleOf(run)}>
                    {titleOf(run)}
                  </span>
                  <Body size="small" component="span" colorRole="on-surface-variant" className="hidden shrink-0 font-mono @md/page:inline">
                    {run.id}
                  </Body>
                  <Body
                    size="small"
                    component="span"
                    colorRole="on-surface-variant"
                    data-standing
                    className="shrink-0"
                    title={waitTitle(run.waiting)}
                  >
                    {standingOf(run)}
                  </Body>
                </Body>
              </Checkbox>
            </li>
          ))}
        </ul>
      )}
      {!runs.error && runs.more && <ShowOlder pending={runs.olderReading} onPress={runs.older} />}
    </fieldset>
  );
}
