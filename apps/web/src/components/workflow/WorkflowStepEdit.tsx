import { useState, type ReactNode } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { NODE_KINDS } from 'objects';
import { CutPress, FileView, MarkdownEditor, MarkOutline, TextLink, ReadTrouble } from '@/components/look';
import { Body, Button } from 'ui/ds';
import { stepQuery, workflowQuery, type PagePlace, type WorkflowListing, type WorkflowStepPage } from '@/lib/api/workflows';
import { WriteRefusal } from '@/lib/api/read';
import { stepFileKeys } from '@/lib/fileKeys';
import { fromWord } from '@/lib/factories';
import { workflowLink } from '@/lib/factoryAddress';
import { EDIT_WAYS, editPress, type EditPress, type Problem } from '@/lib/stepEdit';
import { Markdown } from 'ui/parts';
import { StepCheck } from '../step/edit/StepCheck';
import { StepConflict } from '../step/edit/StepConflict';
import { rowsOf, useStepEdit } from '../step/edit/useStepEdit';
import { StepSettings } from '../setting/StepSettings';
import { agentOf } from '../step/page/StepAgentTab';
import { WorkflowTrail } from './WorkflowPage';

/** What Read draws of the text: the keys and note the check read, in the file reader; none while a check is out. */
function readOf(edit: ReturnType<typeof useStepEdit>, page: WorkflowStepPage, written: WorkflowListing, step: string, kind: string) {
  const keys =
    edit.offer === 'unchanged'
      ? (written.nodes.find((node) => node.name === step)?.keys ?? {})
      : edit.offer === 'save' && edit.answered?.kind === 'clean'
        ? edit.answered.keys
        : null;
  if (keys === null) return undefined;
  const note = edit.offer === 'unchanged' ? page.layers.policy : edit.answered?.kind === 'clean' ? edit.answered.body : '';
  return (
    <FileView
      glyph={<MarkOutline kind={NODE_KINDS.find((word) => word === kind) ?? 'step'} size={16} />}
      name={`${step}.md`}
      kind={kind}
      about={[]}
      content={{
        form: 'markdown',
        source: edit.text,
        keys: stepFileKeys(keys, page.keys),
        read:
          note === '' ? null : (
            <Body size="medium" component="div" className="contents">
              <Markdown top>{note}</Markdown>
            </Body>
          ),
      }}
    />
  );
}

/** The page's head: the step's name, where its file comes from and why it may not be written, Discard and the press, Save or Propose. */
function EditHead({
  step,
  kind,
  line,
  press,
  saved,
  onDiscard,
  onPress,
  edit,
}: {
  step: string;
  kind: string;
  line: string;
  press: EditPress;
  saved: ReactNode;
  onDiscard: () => void;
  onPress: () => void;
  edit: ReturnType<typeof useStepEdit>;
}) {
  const word = press === 'propose' ? 'Propose' : 'Save';
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 space-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3">
          <MarkOutline kind={NODE_KINDS.find((word) => word === kind) ?? 'step'} size={20} />
          <Body size="large" component="h1" className="font-mono font-semibold wrap-anywhere">
            {step}
          </Body>
        </div>
        <Body size="small" colorRole="on-surface-variant" component="p" data-edit-way>
          {line}
        </Body>
        {saved}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outlined" size="small" onPress={onDiscard}>
          Discard
        </Button>
        {edit.offer === 'save' || edit.offer === 'saving' ? (
          <CutPress pending={edit.offer === 'saving'} onPress={onPress}>
            {word}
          </CutPress>
        ) : (
          <Button variant="outlined" size="small" isDisabled>
            {word}
          </Button>
        )}
      </div>
    </header>
  );
}

/** The proposal a save of a factory's own workflow was filed as, linked. */
function SavedAs({ factory, proposal }: { factory: string; proposal: string }) {
  return (
    <Body size="small" component="p" data-saved-as>
      Proposal{' '}
      <TextLink to="/factories/$factory/proposals/$name" params={{ factory, name: proposal }}>
        {proposal}
      </TextLink>
    </Body>
  );
}

/**
 * The page that edits one step's file, at …/<step>/edit: its trail ending at Edit, its name with Discard and Save, where the file comes
 * from and why it may not be written, the factory's settings the step reads folded under one line, then the markdown editor with
 * Nemia's check beside it (under it while narrow). The board checks nothing: each pause in typing asks the api's dry run of the write; a
 * problem's fix is written by a press, asked again at once, and the editor takes the focus on its line, since the press goes with it;
 * Save is offered only for text it answered with no problem, and writes the workflow at the version read. A workflow changed since
 * writes nothing and keeps the text, with Compare and Take theirs.
 * @param props.from Where the workflow is read from.
 * @param props.workflow The workflow's name.
 * @param props.step The step's name.
 * @param props.place The factory and repository the page is read in.
 */
export function WorkflowStepEdit({ from, workflow, step, place }: { from: string; workflow: string; step: string; place: PagePlace }) {
  const navigate = useNavigate();
  const { data: page } = useSuspenseQuery(stepQuery(from, workflow, step, place));
  const { data: written } = useSuspenseQuery(workflowQuery(from, workflow, place));
  const way = EDIT_WAYS[written.from];
  const press = editPress(written.from, written.savesApproved);
  const edit = useStepEdit({ from, workflow, step, place }, written, page.source, press);
  const line = press === 'propose' && 'proposeLine' in way ? way.proposeLine : way.line;
  const factory = place.factory;
  const onPress = () =>
    edit.save.mutate(edit.text, {
      onSuccess: (saved) => {
        if (press === 'propose' && factory !== undefined && saved.proposal !== null)
          void navigate({ to: '/factories/$factory/proposals/$name', params: { factory, name: saved.proposal } });
      },
    });
  const saved = press === 'save' && edit.offer === 'unchanged' ? edit.proposal : null;
  const [goTo, setGoTo] = useState<{ line: number; at: number } | undefined>(undefined);
  const onFix =
    edit.fix &&
    ((problem: Problem) => {
      edit.fix?.(problem);
      if (problem.line !== null) setGoTo({ line: problem.line, at: Date.now() });
    });
  const kind = String(written.nodes.find((node) => node.name === step)?.keys.kind ?? 'step');
  const failing = edit.offer === 'problems' || edit.offer === 'conflict';
  const staleSave = edit.save.error instanceof WriteRefusal && edit.save.error.status === 409;
  return (
    <article className="min-w-0 space-y-6">
      <WorkflowTrail from={from} workflow={workflow} step={step} place={place} edit />
      <EditHead
        step={step}
        kind={kind}
        line={`${fromWord(written.from, place.factory)} · ${line}`}
        press={press}
        saved={factory !== undefined && saved !== null && <SavedAs factory={factory} proposal={saved} />}
        onDiscard={() => void navigate(workflowLink(place, from, workflow, step))}
        onPress={onPress}
        edit={edit}
      />
      {edit.save.isError && !staleSave && (
        <Body size="small" component="p" role="alert" className="text-failure" data-save-error>
          {edit.save.error.message}
        </Body>
      )}
      {edit.answered === undefined && edit.checkError !== null && (
        <ReadTrouble what="Nemia's check" error={edit.checkError} then="Type again to ask once more." size="small" />
      )}
      {edit.conflict && <StepConflict rows={edit.theirs === null ? null : rowsOf(step, edit.theirs, edit.text)} onTake={edit.take} />}
      <StepSettings folded factory={factory} step={{ workflow, step, agent: agentOf(page) }} />
      <div className="grid min-w-0 grid-cols-1 items-start gap-6 @3xl/page:grid-cols-[minmax(0,1fr)_340px]">
        <MarkdownEditor
          name={`${step}.md`}
          glyph={<MarkOutline kind={NODE_KINDS.find((word) => word === kind) ?? 'step'} size={16} />}
          text={edit.text}
          base={edit.base}
          onText={edit.type}
          readOnly={press === 'none'}
          problems={edit.placed.placed.flatMap((problem) =>
            problem.line === null ? [] : [{ line: problem.line, column: problem.column, message: problem.message }],
          )}
          boxed={'\\$\\{\\{[^}]*\\}\\}'}
          goTo={goTo}
          dirty={edit.text !== edit.base}
          status={{ word: edit.word, ink: failing ? 'failure' : 'rest' }}
          read={readOf(edit, page, written, step, kind)}
        />
        <StepCheck
          word={edit.word}
          failing={failing}
          placed={edit.placed}
          step={step}
          changes={rowsOf(step, edit.base, edit.text)}
          onGoTo={(line) => setGoTo({ line, at: Date.now() })}
          onFix={onFix}
        />
      </div>
    </article>
  );
}
