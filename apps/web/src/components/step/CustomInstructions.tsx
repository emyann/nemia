import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  clearCustomInstructions,
  customInstructionsQuery,
  writeCustomInstructions,
  type CustomInstructions as Words,
} from '../../lib/api/agents.ts';
import { AgentRefused } from '../agent/AgentParts';
import { Reading, PendingButton } from '@/components/look';
import { Button, Skeleton, TextField } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * What a panel of custom instructions says of where the words reach and when a save takes effect: `told`, who is told them; `takes`, when
 * a change reaches them, marked `frozen` or `told`; `saved` and `cleared`, said after a write; `clearAsks`, the question Clear asks;
 * `placeholder`, the empty draft's hint; `unread`, what words that do not read stop.
 */
type Reach = {
  told: (name: ReactNode) => ReactNode;
  takes: { mark: 'frozen' | 'told'; words: string };
  saved: string;
  cleared: string;
  clearAsks: string;
  placeholder: (name: string) => string;
  unread: (name: string) => string;
};

/** The words for an agent hired by steps: told to each step it fills, frozen on a run as it starts. */
const HIRED: Reach = {
  told: (name) => <>Told to every {name} after its instructions.</>,
  takes: {
    mark: 'frozen',
    words: 'Started runs keep their words.',
  },
  saved: 'Saved. New runs use them.',
  cleared: 'Cleared. New runs get none.',
  clearAsks: 'Clear the words?',
  placeholder: () => 'A house rule, a language, a habit.',
  unread: (name) => `Unreadable. Fix or clear them to start ${name}:`,
};

/** The words for the store's own agent, hired by no step: told in her session as it is filed, and to her open session when they change. */
export const SESSION: Reach = {
  told: (name) => <>Told to {name} after her own instruction.</>,
  takes: {
    mark: 'told',
    words: 'Her open session gets changes within seconds.',
  },
  saved: 'Saved. She is told now.',
  cleared: 'Cleared. She is told now.',
  clearAsks: 'Clear the words?',
  placeholder: () => 'How your factories run; what she may answer at Auto.',
  unread: () => 'Unreadable: she gets nothing until you fix or clear them:',
};

/**
 * A person's custom instructions for every agent named `name`: what they are and when they reach the agent, in the words of its `reach`
 * (`HIRED` unless given), the file the api keeps them in, the words to write, and Clear. They are the person's, not the agent's file's, so
 * the repository's agents take them too, the name looked for in `repo`, the repository the agent is read from (none for yours). A save
 * or a clear sets what the page shows from the api's answer and reads the words again; a refusal is shown in the api's words.
 */
export function CustomInstructions({ name, repo, reach = HIRED }: { name: string; repo?: string; reach?: Reach }) {
  const queryClient = useQueryClient();
  const query = customInstructionsQuery(name, repo);
  const { data, error } = useQuery(query);
  const settle = (now: Words) => {
    queryClient.setQueryData(query.queryKey, now);
    void queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true });
  };
  const save = useMutation({
    mutationFn: (words: string) => writeCustomInstructions(name, words, repo),
    onSuccess: settle,
  });
  const clear = useMutation({
    mutationFn: () => clearCustomInstructions(name, repo),
    onSuccess: settle,
  });
  const done = save.isSuccess ? reach.saved : clear.isSuccess ? reach.cleared : null;
  const failed = save.error
    ? { verb: 'Not saved', message: save.error.message }
    : clear.error
      ? { verb: 'Not cleared', message: clear.error.message }
      : null;
  return (
    <section
      id="custom-instructions"
      aria-label="Custom instructions"
      data-custom-instructions
      className="space-y-3 border-t border-outline-variant pt-4"
    >
      <div className="space-y-1">
        <h2 className="text-title-small">Custom instructions</h2>
        <p className="text-body-small text-on-surface-variant">{reach.told(<code className="font-mono">{name}</code>)}</p>
        <p
          data-custom-frozen={reach.takes.mark === 'frozen' || undefined}
          data-custom-told={reach.takes.mark === 'told' || undefined}
          className="text-body-small text-on-surface-variant"
        >
          {reach.takes.words}
        </p>
      </div>
      {data ? (
        <CustomForm
          key={`${data.words ?? ''}\n${data.error ?? ''}`}
          custom={data}
          reach={reach}
          out={save.isPending ? 'save' : clear.isPending ? 'clear' : null}
          onSave={(words) => {
            clear.reset();
            save.mutate(words);
          }}
          onClear={() => {
            save.reset();
            clear.mutate();
          }}
        />
      ) : error instanceof Error ? (
        <ReadTrouble what="the custom instructions" error={error} className="text-body-small text-on-surface-variant" />
      ) : (
        <Reading label="Reading instructions…" className="flex flex-col gap-2">
          <Skeleton shape="rectangle" className="h-24" />
          <Skeleton shape="rectangle" className="h-9 w-20" />
        </Reading>
      )}
      {done && (
        <p data-custom-done className="text-body-small text-on-surface-variant">
          {done}
        </p>
      )}
      {failed && (
        <div data-custom-refused>
          <AgentRefused message={failed.message} users={[]} from="user" verb={failed.verb} />
        </div>
      )}
    </section>
  );
}

/**
 * The file, the words and the buttons, drawn anew whenever the words read change: Save while the draft holds words other than those kept,
 * and Clear, asked twice, while there is a file. The one of the two still `out` waits, and the other is off.
 */
function CustomForm({
  custom,
  reach,
  out,
  onSave,
  onClear,
}: {
  custom: Words;
  reach: Reach;
  out: 'save' | 'clear' | null;
  onSave: (words: string) => void;
  onClear: () => void;
}) {
  const [draft, setDraft] = useState(custom.words ?? '');
  const [asking, setAsking] = useState(false);
  const unchanged = draft.trim() === (custom.words ?? '');
  const held = custom.words !== null || custom.error !== null;

  return (
    <form
      aria-label={`Custom instructions for ${custom.name}`}
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim() && !unchanged) onSave(draft);
      }}
    >
      <p data-custom-file className="font-mono text-body-small break-all text-on-surface-variant">
        {custom.file}
        {!held && ' — none yet'}
      </p>
      {custom.error !== null && (
        <div data-custom-error className="space-y-1 border border-failure bg-failure-container px-3 py-2">
          <p className="text-body-medium font-medium text-on-failure-container">{reach.unread(custom.name)}</p>
          <p className="font-mono text-body-small whitespace-pre-wrap break-words text-on-failure-container">{custom.error}</p>
        </div>
      )}
      <TextField label="Words" multiline value={draft} onChange={setDraft} placeholder={reach.placeholder(custom.name)} />
      <div className="flex flex-wrap items-center gap-2">
        <PendingButton pending={out === 'save'} variant="outlined" type="submit" isDisabled={out !== null || !draft.trim() || unchanged}>
          {out === 'save' ? 'Writing…' : 'Save'}
        </PendingButton>
        {held && (
          <Clear
            asks={reach.clearAsks}
            asking={asking}
            pending={out === 'clear'}
            held={out === 'save'}
            onAsk={setAsking}
            onClear={onClear}
          />
        )}
      </div>
    </form>
  );
}

/**
 * Clear, asked twice: the first press asks, `asks` the question, and the second removes the words, the question open until they are gone.
 */
function Clear({
  asks,
  asking,
  pending,
  held,
  onAsk,
  onClear,
}: {
  asks: string;
  asking: boolean;
  pending: boolean;
  held: boolean;
  onAsk: (asking: boolean) => void;
  onClear: () => void;
}) {
  if (!asking)
    return (
      <Button variant="outlined" onPress={() => onAsk(true)} isDisabled={held}>
        Clear…
      </Button>
    );
  return (
    <span data-custom-clear-asks className="flex flex-wrap items-center gap-2 text-body-small text-on-surface-variant">
      {asks}
      <PendingButton pending={pending} isDisabled={held} variant="outlined" color="error" onPress={onClear}>
        {pending ? 'Clearing…' : 'Clear'}
      </PendingButton>
      <Button variant="outlined" onPress={() => onAsk(false)} isDisabled={pending || held}>
        Keep them
      </Button>
    </span>
  );
}
