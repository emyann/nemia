import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fieldChanges } from 'objects';
import { checkStepFile, saveStepFile, workflowQuery, type PagePlace, type WorkflowListing } from '@/lib/api/workflows';
import { WriteRefusal } from '@/lib/api/read';
import { markedRows } from '@/lib/diffRows';
import { problemOf, problemsPlaced, saveOffer, statusWord } from '@/lib/stepEdit';

/** How long the text rests before Nemia's check is asked, in milliseconds. */
const PAUSE = 500;

/**
 * The lines that turn `from` into `to` as a step's file, drawn as a diff.
 * @param step The step's name.
 * @param from The text before.
 * @param to The text after.
 */
export const rowsOf = (step: string, from: string, to: string) =>
  fieldChanges('Workflow', step, { file: from }, { file: to }).flatMap((field) => markedRows(field.lines));

/** The text as read or last saved, as typed, and as the last pause asked the check of it; typing asks the check after a pause. */
function useTexts(source: string) {
  const pause = useRef(0);
  const [base, setBase] = useState(source);
  const [text, setText] = useState(source);
  const [asked, setAsked] = useState(source);
  const [saved, setSaved] = useState(false);
  useEffect(() => () => window.clearTimeout(pause.current), []);
  const type = (next: string) => {
    window.clearTimeout(pause.current);
    setText(next);
    setSaved(false);
    pause.current = window.setTimeout(() => setAsked(next), PAUSE);
  };
  const replace = (next: string) => {
    window.clearTimeout(pause.current);
    setBase(next);
    setText(next);
    setAsked(next);
  };
  const markSaved = (sent: string) => (setBase(sent), setSaved(sent === text));
  return { base, text, asked, saved, type, replace, markSaved };
}

/** Where a page is read: the workflow's address. */
type Address = { from: string; workflow: string; step: string; place: PagePlace };

/** Nemia's check of the text last asked, the api's dry run: its answer, kept while a newer one is out. */
function useCheck({ from, workflow, step, place }: Address, listing: WorkflowListing, editable: boolean, base: string, asked: string) {
  const check = useQuery({
    queryKey: ['step-check', from, workflow, step, place.factory ?? null, place.repo ?? null, listing.version, asked],
    queryFn: ({ signal }) => checkStepFile(listing, step, asked, signal),
    enabled: editable && asked !== base,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    placeholderData: keepPreviousData,
  });
  return {
    answered: check.data !== undefined && !check.isPlaceholderData ? check.data : undefined,
    latest: check.data,
    error: check.error,
  };
}

/** The workflow as it is now, read once a conflict stands: the step's file and the version it is at. */
function useTheirs({ from, workflow, step, place }: Address, conflict: boolean) {
  const theirs = useQuery({
    ...workflowQuery(from, workflow, place),
    queryKey: ['workflow', from, workflow, place.factory ?? null, place.repo ?? null, 'theirs'],
    enabled: conflict,
    staleTime: 0,
    gcTime: 0,
  });
  const text = theirs.data?.sources?.find((file) => file.path === `${step}.md`)?.text;
  return text === undefined || theirs.data === undefined ? null : { text, version: theirs.data.version };
}

/**
 * What the edit page holds: the texts, Nemia's check of the text typed, the problems on its lines and above, what Save offers, the
 * write and the conflict a stale version leaves. The board decides nothing of the text: the api's check does.
 * @param address The workflow's address, to read and write it by.
 * @param listing The workflow as read.
 * @param source The step's file as read.
 * @param editable Whether the workflow is one the board writes.
 */
export function useStepEdit(address: Address, listing: WorkflowListing, source: string, editable: boolean) {
  const client = useQueryClient();
  const texts = useTexts(source);
  const [version, setVersion] = useState(listing.version);
  const [staleText, setStaleText] = useState<string | null>(null);
  const current = { ...listing, version };
  const { answered, latest, error } = useCheck(address, current, editable, texts.base, texts.asked);
  const conflict = staleText === texts.text || answered?.kind === 'conflict';
  const theirs = useTheirs(address, conflict);
  const problems =
    texts.asked !== texts.base && latest?.kind === 'problems' ? latest.causes.map((cause) => problemOf(cause, address.step)) : [];
  const save = useMutation({
    mutationFn: (sent: string) => saveStepFile(current, address.step, sent),
    onSuccess: (view, sent) => {
      texts.markSaved(sent);
      setVersion(view.version);
      void client.invalidateQueries({ queryKey: ['workflow'] });
      void client.invalidateQueries({ queryKey: ['workflows'] });
    },
    onError: (refused) => {
      if (refused instanceof WriteRefusal && refused.status === 409) setStaleText(texts.text);
    },
  });
  const checked = conflict
    ? { text: texts.text, problems: 0, conflict: true }
    : answered === undefined
      ? null
      : { text: texts.asked, problems: problems.length, conflict: false };
  const offer = saveOffer({ editable, base: texts.base, text: texts.text, checked, saving: save.isPending });
  const take = () => {
    if (theirs === null) return;
    texts.replace(theirs.text);
    setVersion(theirs.version);
    setStaleText(null);
    void client.invalidateQueries({ queryKey: ['workflow'] });
  };
  return {
    ...texts,
    offer,
    word:
      offer === 'unchanged' && texts.saved
        ? 'Saved'
        : offer === 'checking' && error !== null
          ? 'Not checked'
          : statusWord(offer, problems.length),
    placed: problemsPlaced(problems, address.step, texts.text.split('\n').length),
    answered,
    conflict,
    theirs: theirs?.text ?? null,
    take,
    save,
    checkError: error,
  };
}
