import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { fieldChanges } from 'objects';
import { CutPress, MarkdownEditor, MarkOutline } from '@/components/look';
import { FileView } from '@/components/look';
import { Body, Button } from '@/components/ui/ds';
import {
  checkStepFile,
  saveStepFile,
  stepQuery,
  workflowQuery,
  type PagePlace,
} from '@/lib/api/workflows';
import { WriteRefusal } from '@/lib/api/read';
import { stepFileKeys } from '@/lib/fileKeys';
import { markedRows } from '@/lib/diffRows';
import { fromWord } from '@/lib/factories';
import { workflowLink } from '@/lib/factoryAddress';
import { EDIT_WAYS, problemOf, problemsPlaced, saveOffer, statusWord } from '@/lib/stepEdit';
import { NODE_KINDS } from 'objects';
import { Markdown } from '../markdown/Markdown';
import { StepCheck } from '../step/edit/StepCheck';
import { StepConflict } from '../step/edit/StepConflict';
import { WorkflowTrail } from './WorkflowPage';

/** How long the text rests before Nemia's check is asked, in milliseconds. */
const PAUSE = 500;

/** The lines that turn `from` into `to` as a step's file, drawn as a diff. */
const rowsOf = (step: string, from: string, to: string) =>
  fieldChanges('Workflow', step, { file: from }, { file: to }).flatMap((field) => markedRows(field.lines));

/**
 * The page that edits one step's file, at …/<step>/edit: its trail ending at Edit, its name with Discard and Save, where the file comes
 * from and why it may not be written, then the markdown editor with Nemia's check beside it (under it while narrow). The board checks
 * nothing: each pause in typing asks the api's dry run of the write; Save is offered only for text it answered with no problem, and
 * writes the workflow at the version read. A workflow changed since writes nothing and keeps the text, with Compare and Take theirs.
 * @param props.from Where the workflow is read from.
 * @param props.workflow The workflow's name.
 * @param props.step The step's name.
 * @param props.place The factory and repository the page is read in.
 */
export function WorkflowStepEdit({ from, workflow, step, place }: { from: string; workflow: string; step: string; place: PagePlace }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { data: page } = useSuspenseQuery(stepQuery(from, workflow, step, place));
  const { data: written } = useSuspenseQuery(workflowQuery(from, workflow, place));
  const way = EDIT_WAYS[written.from];
  const [base, setBase] = useState(page.source);
  const [version, setVersion] = useState(written.version);
  const [text, setText] = useState(page.source);
  const [asked, setAsked] = useState(page.source);
  const pause = useRef(0);
  const [saved, setSaved] = useState(false);
  const [staleText, setStaleText] = useState<string | null>(null);
  const [goTo, setGoTo] = useState<{ line: number; at: number } | undefined>(undefined);
  const listing = { ...written, version };
  const kind = NODE_KINDS.find((word) => word === written.nodes.find((node) => node.name === step)?.keys.kind) ?? 'step';

  useEffect(() => () => window.clearTimeout(pause.current), []);
  const check = useQuery({
    queryKey: ['step-check', from, workflow, step, place.factory ?? null, place.repo ?? null, version, asked],
    queryFn: ({ signal }) => checkStepFile(listing, step, asked, signal),
    enabled: way.editable && asked !== base,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    placeholderData: keepPreviousData,
  });
  const answered = check.data !== undefined && !check.isPlaceholderData ? check.data : undefined;
  const conflict = staleText === text || answered?.kind === 'conflict';
  const theirs = useQuery({
    ...workflowQuery(from, workflow, place),
    queryKey: ['workflow', from, workflow, place.factory ?? null, place.repo ?? null, 'theirs'],
    enabled: conflict,
    staleTime: 0,
    gcTime: 0,
  });
  const theirText = theirs.data?.sources?.find((file) => file.path === `${step}.md`)?.text ?? null;
  const problems = check.data?.kind === 'problems' ? check.data.causes.map((cause) => problemOf(cause, step)) : [];
  const placed = problemsPlaced(problems, step, text.split('\n').length);

  const save = useMutation({
    mutationFn: () => saveStepFile(listing, step, text),
    onSuccess: (view) => {
      setBase(text);
      setVersion(view.version);
      setSaved(true);
      void client.invalidateQueries({ queryKey: ['workflow'] });
      void client.invalidateQueries({ queryKey: ['workflows'] });
    },
    onError: (error) => {
      if (error instanceof WriteRefusal && error.status === 409) setStaleText(text);
    },
  });
  const offer = saveOffer({
    editable: way.editable,
    base,
    text,
    checked: conflict
      ? { text, problems: 0, conflict: true }
      : answered === undefined
        ? null
        : { text: asked, problems: problems.length, conflict: false },
    saving: save.isPending,
  });
  const word = offer === 'unchanged' && saved ? 'Saved' : statusWord(offer, problems.length);
  const failing = offer === 'problems' || offer === 'conflict';
  const back = () => void navigate(workflowLink(place, from, workflow, step));

  const type = (next: string) => {
    window.clearTimeout(pause.current);
    setText(next);
    setSaved(false);
    pause.current = window.setTimeout(() => setAsked(next), PAUSE);
  };
  const take = () => {
    if (theirText === null || theirs.data === undefined) return;
    window.clearTimeout(pause.current);
    setBase(theirText);
    setText(theirText);
    setAsked(theirText);
    setVersion(theirs.data.version);
    setStaleText(null);
    void client.invalidateQueries({ queryKey: ['workflow'] });
  };

  const nodeKeys =
    offer === 'unchanged' ? (written.nodes.find((node) => node.name === step)?.keys ?? {}) : answered?.kind === 'clean' ? answered.keys : null;
  const note = offer === 'unchanged' ? page.layers.policy : answered?.kind === 'clean' ? answered.body : '';
  const readable = (offer === 'unchanged' || offer === 'save') && nodeKeys !== null;

  return (
    <article className="min-w-0 space-y-6">
      <WorkflowTrail from={from} workflow={workflow} step={step} place={place} edit />
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3">
            <MarkOutline kind={kind} size={20} />
            <Body size="large" component="h1" className="font-mono font-semibold wrap-anywhere">
              {step}
            </Body>
          </div>
          <Body size="small" colorRole="on-surface-variant" component="p" data-edit-way>
            {fromWord(written.from, place.factory)} · {way.line}
          </Body>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="text" size="small" onPress={back}>
            Discard
          </Button>
          {offer === 'save' || offer === 'saving' ? (
            <CutPress pending={offer === 'saving'} isDisabled={offer === 'saving'} onPress={() => save.mutate()}>
              Save
            </CutPress>
          ) : (
            <Button variant="outlined" size="small" isDisabled>
              Save
            </Button>
          )}
        </div>
      </header>
      {save.isError && !(save.error instanceof WriteRefusal && save.error.status === 409) && (
        <Body size="small" component="p" role="alert" className="text-failure" data-save-error>
          {save.error.message}
        </Body>
      )}
      {conflict && <StepConflict rows={theirText === null ? null : rowsOf(step, theirText, text)} onTake={take} />}
      <div className="grid min-w-0 grid-cols-1 gap-6 @3xl/page:grid-cols-[minmax(0,1fr)_340px]">
        <MarkdownEditor
          name={`${step}.md`}
          glyph={<MarkOutline kind={kind} size={16} />}
          text={text}
          base={base}
          onText={type}
          readOnly={!way.editable}
          problems={placed.placed.flatMap((problem) => (problem.line === null ? [] : [{ line: problem.line, column: problem.column, message: problem.message }]))}
          boxed={'\\$\\{\\{[^}]*\\}\\}'}
          goTo={goTo}
          dirty={text !== base}
          status={{ word, ink: failing ? 'failure' : 'rest' }}
          read={
            readable ? (
              <FileView
                glyph={<MarkOutline kind={kind} size={16} />}
                name={`${step}.md`}
                kind={kind}
                about={[]}
                content={{
                  form: 'markdown',
                  source: text,
                  keys: stepFileKeys(nodeKeys, page.keys),
                  read:
                    note === '' ? null : (
                      <Body size="medium" component="div" className="contents">
                        <Markdown top>{note}</Markdown>
                      </Body>
                    ),
                }}
              />
            ) : undefined
          }
        />
        <StepCheck
          word={word}
          failing={failing}
          placed={placed}
          step={step}
          changes={rowsOf(step, base, text)}
          onGoTo={(line) => setGoTo({ line, at: Date.now() })}
        />
      </div>
    </article>
  );
}
