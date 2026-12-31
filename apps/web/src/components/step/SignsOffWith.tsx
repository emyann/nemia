import type { ReactNode } from 'react';
import type { OutputDeclarer, StepOutputServed } from 'objects';
import { Body, Title } from 'ui/ds';
import { focusRing } from 'ui/ds/utils';
import { Glyph } from 'ui/parts';
import { RouteLink } from '@/components/look';
import type { ListedStep } from '@/lib/api/workflows';
import type { PagePlace } from '@/lib/api/workflows';
import { workflowLink } from '@/lib/factoryAddress';
import { signsOffRows } from '@/lib/signsOff';
import { cn } from '@/lib/utils';
import { RankWord } from '../agent/RankWord';

const LINK = cn('underline decoration-outline underline-offset-2 hover:decoration-on-surface', focusRing());

/** Where a link to a file of the workflow's folder leads: the workflow, and the place it is read in. */
export type Folder = { from: string; workflow: string; place: PagePlace };

/**
 * A link that opens a file in the workflow's Files tab.
 * @param props.folder The workflow and the place it is read in.
 * @param props.file The file, by its name in its folder.
 * @param props.agent The agent whose folder holds it; none for a file of the workflow's own folder.
 * @param props.children The link's words.
 */
export function FileLink({
  folder,
  file,
  agent,
  children,
  ...marks
}: {
  folder: Folder;
  file: string;
  agent?: string;
  children: ReactNode;
  'data-file-link'?: string;
}) {
  return (
    <RouteLink
      {...workflowLink(folder.place, folder.from, folder.workflow, undefined, undefined, { file, agent })}
      {...marks}
      className={cn('font-mono wrap-anywhere', LINK)}
    >
      {children}
    </RouteLink>
  );
}

/**
 * A declarer's schema file, as the Files tab opens it: an agent's in its own folder.
 * @param by The declarer.
 */
export const declaredIn = (by: OutputDeclarer) => ({ file: by.file, agent: by.by === 'agent' ? by.name : undefined });

/**
 * What a step signs off with, in one table: the output merged from its agent's and its own, a row for each field — its type, whether it
 * is required, what it says and who declares it, linked to that declarer's schema file — the agent's fields first, then the step's, a rule
 * between the two. It is its own container: from `@lg/signs` three columns, below that each row stacks.
 * @param props.output The output the step signs off with, as the api serves it.
 * @param props.folder The workflow and the place it is read in, which the declarers' links lead into.
 * @param props.only A schema file: only the rows that file declares, in the folder of `agent` where it is an agent's, none for all.
 */
export function SignsOffWith({
  output,
  folder,
  only,
}: {
  output: StepOutputServed;
  folder: Folder;
  only?: { file: string; agent?: string };
}) {
  const all = signsOffRows(output);
  const rows =
    only === undefined
      ? all
      : all
          .filter(
            ({ by }) =>
              by.file === only.file && (only.agent === undefined ? by.by === 'step' : by.by === 'agent' && by.name === only.agent),
          )
          .map((row) => ({ ...row, ruled: false }));
  if (rows.length === 0) return null;
  return (
    <section aria-label="Signs off with" data-signs-off className="@container/signs min-w-0 space-y-2">
      <Title size="small" component="h3">
        Signs off with
      </Title>
      <Body size="small" component="div" className="contents">
        <div role="table" aria-label="Signs off with" className="border border-outline-variant">
          <div
            role="row"
            className="hidden grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(0,14rem)] gap-x-4 bg-surface-container px-3 py-1.5 text-on-surface-variant @lg/signs:grid"
          >
            <span role="columnheader">Field</span>
            <span role="columnheader">Says</span>
            <span role="columnheader">Declared by</span>
          </div>
          {rows.map((row) => (
            <div
              key={row.field}
              role="row"
              data-signs-row={row.field}
              data-ruled={row.ruled ? '' : undefined}
              className={cn(
                'grid grid-cols-1 gap-x-4 gap-y-1 px-3 py-2 @lg/signs:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(0,14rem)]',
                row.ruled ? 'border-t-2 border-outline' : 'border-t border-outline-variant first:border-t-0',
              )}
            >
              <div role="cell" className="min-w-0">
                <span data-field className="font-mono font-medium wrap-anywhere">
                  {row.field}
                </span>{' '}
                <span className="text-on-surface-variant">
                  {row.type} · {row.required ? 'required' : 'optional'}
                </span>
              </div>
              <div role="cell" className="min-w-0 wrap-anywhere">
                {row.description ?? <span className="text-on-surface-variant">No description.</span>}
              </div>
              <div role="cell" className="min-w-0">
                <span className="text-on-surface-variant">{row.by.by} </span>
                <span className="font-mono wrap-anywhere">{row.by.name}</span>
                <br />
                <FileLink folder={folder} {...declaredIn(row.by)} data-file-link={row.by.file}>
                  {row.by.file}
                </FileLink>
              </div>
            </div>
          ))}
        </div>
      </Body>
    </section>
  );
}

/**
 * The model a step runs on as its page says it: model, effort with its level, and context, `from <agent>` where its file does not set the
 * model; null where it has none.
 */
const modelOf = (step: ListedStep) => {
  const { model, effort, context, harness } = step.spec;
  if (!model) return null;
  const agent = step.hired ?? step.spec.agent;
  const own = step.own === null || step.own.keys.includes('model');
  return (
    <span key="model">
      {model}
      {effort && (
        <>
          {' · '}
          <RankWord scale="effort" word={effort} harness={harness} model={model} />
        </>
      )}
      {context !== null && context !== undefined && ` · ${context / 1000}k`}
      {agent && !own && ` (from ${agent})`}
    </span>
  );
};

/**
 * What the factory gives a step: the agent it hires into it (or the one its file names), the model that agent gives it and the memory a
 * run of it asks. Nothing for a step with no agent, nor where the page is read in no factory.
 * @param props.step The step, as the board reads it.
 * @param props.folder The workflow and the place it is read in, which the agent's link leads into.
 */
export function InThisFactory({ step, folder }: { step: ListedStep; folder: Folder }) {
  const agent = step.hired ?? step.spec.agent;
  if (!agent || !folder.place.factory) return null;
  const rows: Array<[string, ReactNode]> = [
    [
      'agent',
      <span key="agent" className="inline-flex items-center gap-1.5">
        <Glyph name="agents" size={16} className="text-on-surface-variant" />
        <FileLink folder={folder} file={`${agent}.md`} agent={agent} data-file-link={`${agent}.md`}>
          {agent}
        </FileLink>
        {step.hired ? <span className="text-on-surface-variant">hired</span> : null}
      </span>,
    ],
    ['model', modelOf(step)],
    ['memory', step.spec.memoryRequest ? `${step.spec.memoryRequest} requested` : null],
  ];
  return (
    <section aria-label="In this factory" data-in-factory className="min-w-0 space-y-2">
      <Title size="small" component="h3">
        In this factory
      </Title>
      <Body size="small" component="div" className="contents">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border border-outline-variant px-3 py-2">
          {rows.flatMap(([key, value]) =>
            value === null
              ? []
              : [
                  <dt key={`${key}-key`} className="text-on-surface-variant">
                    {key}
                  </dt>,
                  <dd key={`${key}-value`} className="min-w-0 font-mono wrap-anywhere">
                    {value}
                  </dd>,
                ],
          )}
        </dl>
      </Body>
    </section>
  );
}
