/**
 * The parts of a step's page that read its file (`StepWritten`), and the way back from a run's step to this page (`StepPageLink`).
 */
import { Body } from '@/components/ui/ds';
import { NODE_KINDS, type StepOutputServed } from 'objects';
import { FileView, MarkOutline } from '@/components/look';
import { stepFileKeys } from '../../lib/fileKeys.ts';
import type { PagePlace, WorkflowStepPage } from '../../lib/api/workflows.ts';
import type { WorkflowPageAddress } from '../../lib/api/address.ts';
import { placeOfAddress } from '../../lib/factories';
import { workflowLink } from '../../lib/factoryAddress';
import { RouteLink } from '../agent/AgentParts';
import { Markdown } from '../markdown/Markdown';
import { SignsOffWith } from './SignsOffWith';

/**
 * The step's file in the file reader (`FileView`): the keys its own file sets, typed, then its own words rendered — the policy, never the
 * agent's words the loader fills its body with — or, with Source, the file as written. The words' shallowest heading is an h3, under the
 * page's h2s, whatever depth the file writes it at.
 * @param props.page The step's page, for its file's text, its path and each key's meaning.
 * @param props.nodeKeys The keys its own file writes, as it writes them (the Workflow's `nodes`); none for a step the workflow lacks.
 * @param props.output What the step signs off with, drawn as Signs off with before its words; none for a step that declares none.
 * @param props.place The factory and repository the page is read in, which the declarers' links lead into.
 */
export function StepWritten({
  page,
  nodeKeys,
  output = null,
  place = {},
}: {
  page: WorkflowStepPage;
  nodeKeys: Readonly<Record<string, unknown>>;
  output?: StepOutputServed | null;
  place?: PagePlace;
}) {
  const file = `${page.dir}/${page.step}.md`;
  const kind = NODE_KINDS.find((word) => word === nodeKeys.kind) ?? 'step';
  return (
    <FileView
      glyph={<MarkOutline kind={kind} size={16} />}
      name={`${page.step}.md`}
      kind={kind}
      about={[file]}
      content={{
        form: 'markdown',
        source: page.source,
        keys: stepFileKeys(nodeKeys, page.keys),
        read: (
          <>
            {output !== null && <SignsOffWith output={output} folder={{ from: page.from, workflow: page.workflow, place }} />}
            {page.layers.policy !== '' && (
              <Body size="medium" component="div" className="contents">
                <Markdown top>{page.layers.policy}</Markdown>
              </Body>
            )}
          </>
        ),
      }}
    />
  );
}

/**
 * The way from a run's step to the step's own page, in the run's place: what a run of it will be told now. Nothing for a run whose
 * workflow the board pages on no address (`page` null).
 */
export function StepPageLink({ page, step }: { page: WorkflowPageAddress | null; step: string }) {
  if (!page) return null;
  return (
    <Body size="small" component="span">
      <RouteLink
        {...workflowLink(placeOfAddress(page), page.from, page.workflow, step)}
        data-step-page-link={step}
        className="text-on-surface-variant hover:text-on-surface"
      >
        What it will be told now →
      </RouteLink>
    </Body>
  );
}
