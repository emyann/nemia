import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { NODE_KINDS } from 'objects';
import { Body } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { FileTree, FileView, Glyph, GraphMark, MarkOutline, pressStep, Reading, ReadingLines, type FileTreeRow } from '@/components/look';
import { agentQuery } from '@/lib/api/agents';
import { keyFormQuery } from '@/lib/api/builder';
import type { PagePlace, WorkflowListing } from '@/lib/api/workflows';
import { workflowLink } from '@/lib/factoryAddress';
import { extensionOf, fileFormOf, languageOf } from '@/lib/fileForms';
import { agentFileKeys, pageFileKeys, stepFileKeys } from '@/lib/fileKeys';
import { gatesOf } from '@/lib/stepTags';
import { nodeUsesOf, openedFile, workflowFilesTree } from '@/lib/workflowFiles';
import type { FileAsked, FileRow } from '../../../contracts/workflow-files.contract.ts';
import { RouteLink } from '../agent/AgentParts';
import { Markdown } from '../markdown/Markdown';
import { InThisFactory, SignsOffWith, type Folder } from '../step/SignsOffWith';

/** The glyph a row of the tree wears: the workflow's for WORKFLOW.md, braces for a schema, the agent's for its file, else a step's. */
const glyphOf = (row: FileRow) => {
  if (row.file === 'WORKFLOW.md') return 'workflows' satisfies FileTreeRow['glyph'];
  if (row.file.endsWith('.json')) return 'schema' satisfies FileTreeRow['glyph'];
  return row.agent !== null && row.file === `${row.agent}.md`
    ? ('agents' satisfies FileTreeRow['glyph'])
    : ('step' satisfies FileTreeRow['glyph']);
};

/** The text of `path` among the folder's files, none where the folder holds none. */
const textOf = (workflow: WorkflowListing, path: string) =>
  [...(workflow.sources ?? []), ...(workflow.fileTexts ?? [])].find((file) => file.path === path)?.text ?? '';

/** What the page says of a schema file: the closeout it joins, by the steps whose closeout it is part of. */
function Joins({ steps, workflow, row, folder }: { steps: readonly string[]; workflow: WorkflowListing; row: FileRow; folder: Folder }) {
  const output = workflow.steps.find((one) => steps.includes(one.name) && one.output)?.output;
  return (
    <>
      <Body size="medium" component="p" data-joins>
        {steps.length === 0 ? 'No step signs off with this file.' : `Joins the closeout of ${steps.join(', ')}.`}
      </Body>
      {output ? <SignsOffWith output={output} folder={folder} only={{ file: row.file, agent: row.agent ?? undefined }} /> : null}
    </>
  );
}

/** A step's file in Read: what the factory gives it, what it signs off with, then its own words or that it has none. */
function StepFile({ workflow, step, folder }: { workflow: WorkflowListing; step: string; folder: Folder }) {
  const { data: form } = useQuery(keyFormQuery);
  const listed = workflow.steps.find((one) => one.name === step);
  const keys = workflow.nodes.find((node) => node.name === step)?.keys ?? {};
  const kind = NODE_KINDS.find((word) => word === keys.kind) ?? 'step';
  const agent = listed?.hired ?? listed?.spec.agent ?? null;
  const words = listed === undefined ? '' : listed.layers === null ? listed.body : listed.layers.policy;
  return (
    <FileView
      glyph={<MarkOutline kind={kind} size={16} />}
      name={`${step}.md`}
      kind={kind}
      about={[`${workflow.dir}/${step}.md`]}
      content={{
        form: 'markdown',
        source: textOf(workflow, `${step}.md`),
        keys: stepFileKeys(keys, form?.keys ?? []),
        read: (
          <>
            {listed !== undefined && <InThisFactory step={listed} folder={folder} />}
            {listed?.output ? <SignsOffWith output={listed.output} folder={folder} /> : null}
            {words.trim() !== '' ? (
              <Body size="medium" component="div" className="contents">
                <Markdown top>{words}</Markdown>
              </Body>
            ) : (
              <Body size="medium" component="p" data-no-note>
                No note; it is told its agent&apos;s file.{' '}
                {agent && (
                  <RouteLink
                    {...workflowLink(folder.place, folder.from, folder.workflow, undefined, undefined, {
                      file: `${agent}.md`,
                      agent,
                      under: step,
                    })}
                    className="font-mono underline underline-offset-2"
                  >
                    {agent}.md
                  </RouteLink>
                )}
              </Body>
            )}
          </>
        ),
      }}
    />
  );
}

/** An agent's file, or its schema, read in the place the page is, as a step's page reads its agent. */
function AgentFile({ workflow, row, folder, uses }: { workflow: WorkflowListing; row: FileRow; folder: Folder; uses: readonly string[] }) {
  const name = row.agent ?? '';
  const { data: form } = useQuery(keyFormQuery);
  const { data: agent, error } = useQuery(agentQuery(workflow.from, name, folder.place));
  if (agent === undefined && error) return <ReadTrouble what={row.file} error={error} />;
  if (agent === undefined)
    return (
      <Reading label={`Reading ${row.file}…`}>
        <Body size="medium" component="div">
          <ReadingLines widths={['w-1/2', 'w-full', 'w-11/12', 'w-5/6', 'w-full', 'w-2/3']} className="gap-2" />
        </Body>
      </Reading>
    );
  if (row.file !== `${name}.md`) {
    return (
      <FileView
        glyph={<Glyph name="schema" size={16} />}
        name={row.file}
        kind="schema"
        about={[`${agent.dir}/${row.file}`]}
        content={{ form: 'source', source: agent.schema?.text ?? '', language: 'json' }}
        note={<Joins steps={uses} workflow={workflow} row={row} folder={folder} />}
      />
    );
  }
  return (
    <FileView
      glyph={<Glyph name="agents" size={16} />}
      name={row.file}
      kind="agent"
      about={[agent.file]}
      content={{
        form: 'markdown',
        source: agent.source,
        keys: agentFileKeys(agent, form),
        read: (
          <>
            {agent.body.trim() !== '' && (
              <Body size="medium" component="div" className="contents">
                <Markdown top>{agent.body}</Markdown>
              </Body>
            )}
          </>
        ),
      }}
    />
  );
}

/** The file that is open, in the board's one reader. */
function Opened({
  workflow,
  row,
  folder,
  usesOf,
}: {
  workflow: WorkflowListing;
  row: FileRow;
  folder: Folder;
  usesOf: (row: FileRow) => string[];
}) {
  if (row.agent !== null) return <AgentFile workflow={workflow} row={row} folder={folder} uses={usesOf(row)} />;
  if (row.file === 'WORKFLOW.md') {
    return (
      <FileView
        glyph={<Glyph name="workflows" size={16} />}
        name="WORKFLOW.md"
        kind="workflow"
        about={[`${workflow.dir}/WORKFLOW.md`]}
        content={{
          form: 'markdown',
          source: textOf(workflow, 'WORKFLOW.md'),
          keys: pageFileKeys(workflow),
          read: (
            <>
              {workflow.body?.trim() ? (
                <Body size="medium" component="div" className="contents">
                  <Markdown top>{workflow.body}</Markdown>
                </Body>
              ) : null}
            </>
          ),
        }}
      />
    );
  }
  if (row.node !== null) return <StepFile workflow={workflow} step={row.node} folder={folder} />;
  const text = textOf(workflow, row.file);
  if (row.file.endsWith('.json')) {
    return (
      <FileView
        glyph={<Glyph name="schema" size={16} />}
        name={row.file}
        kind="schema"
        about={[`${workflow.dir}/${row.file}`]}
        content={{ form: 'source', source: text, language: 'json' }}
        note={<Joins steps={usesOf(row)} workflow={workflow} row={row} folder={folder} />}
      />
    );
  }
  const extension = extensionOf(row.file);
  return (
    <FileView
      glyph={<Glyph name="step" size={16} />}
      name={row.file}
      kind="file"
      about={[`${workflow.dir}/${row.file}`]}
      content={
        fileFormOf({ extension, mediaType: null, text: true }) === 'markdown'
          ? {
              form: 'markdown',
              source: text,
              keys: [],
              read: (
                <>
                  <Body size="medium" component="div" className="contents">
                    <Markdown top>{text}</Markdown>
                  </Body>
                </>
              ),
            }
          : { form: 'source', source: text, language: languageOf(extension) }
      }
    />
  );
}

/**
 * A workflow's Files tab: its small map, whose nodes are files of the folder, the folder's tree beside it (a File picker where the page
 * is narrow) and the file that is open. A press on a row or a node opens its file in the address, so a link reopens it and Back goes to
 * the one before.
 * @param props.workflow The workflow as the board reads it whole.
 * @param props.place The factory and repository it is read in.
 * @param props.asked The file the address names, and the agent whose folder holds it; none opens WORKFLOW.md.
 */
export function WorkflowFiles({ workflow, place, asked }: { workflow: WorkflowListing; place: PagePlace; asked: FileAsked }) {
  const navigate = useNavigate();
  const uses = useMemo(() => nodeUsesOf(workflow), [workflow]);
  const rows = useMemo(() => workflowFilesTree(uses), [uses]);
  const opened = openedFile(rows, asked);
  const row = rows.find((one) => one.id === opened.id) ?? rows[0];
  const folder: Folder = { from: workflow.from, workflow: workflow.name, place };
  const open = (target: Pick<FileRow, 'file' | 'agent' | 'under'>) =>
    void navigate({
      to: '.',
      search: (search: Record<string, unknown>) => ({
        ...search,
        tab: 'files' as const,
        file: target.file,
        agent: target.agent ?? undefined,
        under: target.under ?? undefined,
      }),
      resetScroll: false,
    });
  const usesOf = (of: FileRow) =>
    uses.nodes
      .filter((node) => (of.agent === null ? node.output === of.file : node.agent?.output === of.file && node.agent.name === of.agent))
      .map((node) => node.name);
  if (row === undefined) return <Body size="medium">This folder has no files.</Body>;
  return (
    <section aria-label="Files" className="min-w-0 space-y-4">
      <div className="min-w-0 space-y-1">
        <Body size="small" colorRole="on-surface-variant">
          Press a node to open its file.
        </Body>
        <div className="max-w-full overflow-x-auto" data-graph-mark-box>
          <GraphMark
            size="s"
            workflow={{ graph: workflow.graph, gates: gatesOf(workflow.steps) }}
            wrap={pressStep((step) => open({ file: `${step}.md`, agent: null, under: null }), opened.node)}
          />
        </div>
      </div>
      <div className="grid min-w-0 gap-4 @3xl/page:grid-cols-[22rem_minmax(0,1fr)]">
        <FileTree
          label={`Files of ${workflow.name}`}
          rows={rows.map((one) => ({ id: one.id, name: one.file, glyph: glyphOf(one), word: one.word, depth: one.depth }))}
          selected={row.id}
          onOpen={(id) => {
            const target = rows.find((one) => one.id === id);
            if (target) open(target);
          }}
        />
        <div className="min-w-0">
          <Opened workflow={workflow} row={row} folder={folder} usesOf={usesOf} />
        </div>
      </div>
    </section>
  );
}
