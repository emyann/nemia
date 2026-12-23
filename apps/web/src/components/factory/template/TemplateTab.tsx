import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Reading, ReadingLines } from '@/components/look';
import { Body } from '@/components/ui/ds';
import type { Factory } from '@/lib/api/factories';
import {
  appliedAgentsQuery,
  appliedFilesQuery,
  appliedProgramsQuery,
  appliedSkillsQuery,
  appliedTemplateQuery,
  appliedWorkflowsQuery,
} from '@/lib/api/templates';
import { AgentView } from './AgentView';
import { BranchView } from './BranchView';
import { branchRows, readFileOf, readText, treeOf, pathTo, type Applied, type TreeNode } from './model';
import { RootView } from './RootView';
import { SettingsView } from './SettingsView';
import { TemplateFileView } from './TemplateFileView';
import { TemplateTree } from './TemplateTree';
import { WorkflowView } from './WorkflowView';

/** What the inspector draws for a node. */
type Shown = { applied: Applied; factory: Factory; tree: TreeNode; node: TreeNode };

/** The view of a workflow, or of a step of it (its row marked), where the workflow is there. */
function workflowOf({ applied, factory }: Shown, kind: string, rest: string) {
  const [name, step] = rest.split('/');
  const workflow = applied.workflows?.find((w) => w.metadata.name === name);
  return kind === 'workflow' || kind === 'step'
    ? workflow && (
        <WorkflowView workflow={workflow} template={applied.template} factory={factory} step={kind === 'step' ? (step ?? null) : null} />
      )
    : undefined;
}

/** The view of a file the template holds: an access file, a file of its tree or the rules. */
function fileOf({ applied }: Shown, kind: string, rest: string) {
  const { template, files } = applied;
  if (kind === 'rules') {
    const path = typeof template.spec.rules === 'object' ? template.spec.rules.path : 'nemia.yaml';
    return files?.rules === undefined ? undefined : <TemplateFileView path={path} file={readText(path, files.rules)} kind="rules" />;
  }
  const file = kind === 'file' || kind === 'access' ? files?.files.find((f) => f.path === rest) : undefined;
  return file && <TemplateFileView path={rest} file={readFileOf(rest, file.content)} kind={kind} />;
}

/** The list of a branch, or of the branch a leaf is in, with the leaf's row marked. */
function branchOf({ applied, factory, tree, node }: Shown) {
  const above = pathTo(tree, node.id) ?? [];
  const parent = above.at(-2);
  const shown = node.children.length > 0 || parent === undefined || parent.id === 'template' ? node : parent;
  return (
    <BranchView
      factory={factory}
      branch={shown.id.replace(/:.*/, '')}
      title={shown.name}
      template={applied.template.metadata.name}
      rows={branchRows(applied, shown)}
      marked={shown.id === node.id ? null : node.id}
      about={shown.id === 'agents' ? 'A hire is the agent chosen to do a step.' : undefined}
      read={shown.word !== null}
    />
  );
}

/**
 * The applied template read again once a change filed to the factory `name` is no longer being applied: the factories' own read says when
 * (`apply`), and reads the factories alone.
 */
function useReadOnceApplied(name: string, apply: Factory['apply']) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (apply !== 'applying') return;
    return () => void queryClient.invalidateQueries({ queryKey: ['factories', name] });
  }, [apply, name, queryClient]);
}

/** The view of the node picked, by its id; its branch's list where it has no view of its own. */
function Inspector(shown: Shown) {
  const { applied, factory, node } = shown;
  const [kind, rest] = [node.id.slice(0, Math.max(node.id.indexOf(':'), 0)), node.id.slice(node.id.indexOf(':') + 1)];
  const agent = kind === 'agent' ? applied.agents?.find((a) => a.metadata.name === rest) : undefined;
  if (node.id === 'template') return <RootView applied={applied} factory={factory} refused={null} />;
  if (node.id === 'settings') return <SettingsView template={applied.template} factory={factory} />;
  if (agent !== undefined) return <AgentView agent={agent} template={applied.template} factory={factory} />;
  return workflowOf(shown, kind, rest) ?? fileOf(shown, node.id === 'rules' ? 'rules' : kind, rest) ?? branchOf(shown);
}

/**
 * The Template tab of a factory's settings: the tree of what its template brings, read through the api at the version the factory
 * applied, beside the inspector of the node picked, which the address keeps (`?tab=template&node=`). Narrow, the tree sits above the
 * inspector, capped in height and scrolling in its own box. Where the template cannot be read, the api's words stand over the upgrade
 * state and the conditions.
 * @param props.factory The factory, a templated one.
 * @param props.node The id of the node picked; the template where it names none.
 */
export function TemplateTab({ factory, node }: { factory: Factory; node: string | undefined }) {
  const name = factory.name;
  const navigate = useNavigate();
  useReadOnceApplied(name, factory.apply);
  const template = useQuery(appliedTemplateQuery(name));
  const workflows = useQuery(appliedWorkflowsQuery(name));
  const agents = useQuery(appliedAgentsQuery(name));
  const skills = useQuery(appliedSkillsQuery(name));
  const programs = useQuery(appliedProgramsQuery(name));
  const files = useQuery(appliedFilesQuery(name));
  if (template.data === undefined)
    return template.isError ? (
      <div data-template-tab={name}>
        <RootView applied={null} factory={factory} refused={template.error} />
      </div>
    ) : (
      <Reading label="Reading template…">
        <ReadingLines widths={['60%', '90%', '75%']} />
      </Reading>
    );
  const applied: Applied = {
    template: template.data,
    workflows: workflows.data,
    agents: agents.data,
    skills: skills.data,
    programs: programs.data,
    files: files.data,
  };
  const tree = treeOf(applied, factory);
  const picked = pathTo(tree, node ?? 'template')?.at(-1) ?? tree;
  const pick = (id: string) =>
    void navigate({
      to: '/factories/$factory/settings',
      params: { factory: name },
      search: { tab: 'template', ...(id === 'template' ? {} : { node: id }) },
      resetScroll: false,
    });
  return (
    <div
      data-template-tab={name}
      className="grid min-w-0 grid-cols-1 items-start gap-4 @3xl/page:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]"
    >
      <nav
        aria-label="Template tree"
        data-template-tree
        className="max-h-80 min-w-0 overflow-auto border border-outline-variant @3xl/page:max-h-none"
      >
        <TemplateTree root={tree} selected={picked.id} onPick={pick} />
      </nav>
      <div className="min-w-0" data-template-inspector>
        <Inspector applied={applied} factory={factory} tree={tree} node={picked} />
        {[workflows, agents, skills, programs, files].some((q) => q.isError) && (
          <Body size="small" component="p" className="pt-2 text-failure">
            Part of the template did not read.
          </Body>
        )}
      </div>
    </div>
  );
}
