/**
 * The parts of a step's page that say what a run of it will be told, read now: its agent, hired by the factory picked or named by its
 * file; the layers, each beside where it is edited; and its newest runs, each linked to what that run was told. And the way back from a
 * run's step to this page (`StepPageLink`).
 */
import { Body, Label, Tag } from '@/components/ui/ds';
import { NODE_KINDS, type StepOutputServed } from 'objects';
import { FileView, MarkOutline } from '@/components/look';
import { stepFileKeys } from '../../lib/fileKeys.ts';
import type { PagePlace, WorkflowStepPage } from '../../lib/api/workflows.ts';
import type { WorkflowPageAddress } from '../../lib/api/address.ts';
import { stepAnchor } from '../../lib/asks';
import { SOURCE_BADGES } from '../../lib/skills';
import { titleOf } from '../../lib/factory';
import { placeOfAddress } from '../../lib/factories';
import { definitionLink, workflowLink } from '../../lib/factoryAddress';
import { clockWord } from '../../lib/quota';
import { useNow } from '../../lib/useNow';
import { cn } from '../../lib/utils';
import { AgentLink, RouteLink, SkillLink } from '../agent/AgentParts';
import { FactoryTag } from '../factory/FactoryTag';
import { Markdown } from '../markdown/Markdown';
import { SignsOffWith } from './SignsOffWith';
import { Told, type LayerHomes } from './Told';
import { focusRing } from '../ui/ds/utils';

const LINK = cn('underline decoration-outline underline-offset-2 hover:decoration-on-surface', focusRing());

/**
 * The step's agent: the one the factory picked hires into it, marked as hired (`data-hired`); else the one its file names, or that it names
 * none, and with no factory picked, each factory that hires into the step, linked to this page in that factory (`data-hired-in`).
 */
export function StepAgent({ page, place = {} }: { page: WorkflowStepPage; place?: PagePlace }) {
  const { from, workflow, step, factory, hired, hiredIn } = page;
  if (factory && hired) {
    return (
      <Body size="small" data-step-agent className="leading-6">
        Its agent: <AgentLink from={from} name={hired} place={place} className="text-on-surface" />{' '}
        <Tag variant="outlined" data-hired={factory}>
          hired by {factory}
        </Tag>
        , whose instructions it is told first.
      </Body>
    );
  }
  const named = page.keys.find((row) => row.key === 'agent')?.value ?? null;
  return (
    <div className="space-y-1">
      <Body size="small" colorRole="on-surface-variant" data-step-agent>
        {named ? (
          <>
            Its agent: <AgentLink from={from} name={named} place={place} className="text-on-surface" />, named by its file, whose
            instructions it is told first.
          </>
        ) : (
          'Its file names no agent.'
        )}
      </Body>
      {!factory && hiredIn.length > 0 && (
        <Body size="small" className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          Hired into this step by:
          {hiredIn.map((hire) => (
            <RouteLink
              key={hire.factory}
              {...workflowLink({ factory: hire.factory }, from, workflow, step)}
              data-hired-in={hire.factory}
              className={cn('text-on-surface', LINK)}
            >
              {hire.factory}
              <span className="text-on-surface-variant"> ({hire.agent})</span>
            </RouteLink>
          ))}
        </Body>
      )}
    </div>
  );
}

/**
 * Where each layer of the step lives, for `Told`: the agent's file, on its page; your custom instructions, on the agent's page too, a
 * a repository's agent's read in `place`; the
 * factory's rules, on the Settings of the factory the page is read in, null where it is read in none; the step's own file, edited in its
 * workflow's builder for one of yours and named by its path for the repository's; and each skill's page, where the api found it, or
 * for one with no page that the repository has, a skill named with its folder, its name as written and that it is the repository's.
 * `place` is the factory and repository the page is read in, kept on the way to the builder.
 */
function homesOf(page: WorkflowStepPage, place: PagePlace) {
  const agent = page.layers.agent;
  const file = `${page.dir}/${page.step}.md`;
  return {
    instructions: agent && (
      <>
        lives in <AgentLink from={page.from} name={agent} place={place} />
        's file
      </>
    ),
    custom: agent && (
      <>
        written on{' '}
        <RouteLink
          {...definitionLink('agent', page.from, agent, place)}
          hash="custom-instructions"
          data-home-link="custom"
          className={cn('font-mono', LINK)}
        >
          {agent}'s page
        </RouteLink>
      </>
    ),
    factory: agent && page.factory && (
      <>
        written on{' '}
        <RouteLink to="/factories/$factory/settings" params={{ factory: page.factory }} data-home-link="factory" className={LINK}>
          {page.factory}'s Settings
        </RouteLink>
      </>
    ),
    words:
      page.from === 'user' ? (
        <>
          lives in its file, edited in{' '}
          <RouteLink {...workflowLink(place, page.from, page.workflow, undefined, true)} data-home-link="words" className={LINK}>
            the workflow's builder
          </RouteLink>
        </>
      ) : (
        <>
          lives in <code className="font-mono">{file}</code>
        </>
      ),
    skill: (name) => {
      const found = [...(page.shares.agent?.skills ?? []), ...page.shares.step.skills].find((skill) => skill.name === name);
      if (found?.from) return <SkillLink from={found.from} name={name} place={place} />;
      if (!found?.foundIn) return name;
      return (
        <span data-skill-found-in={found.foundIn} title={found.foundIn}>
          {name} <span className="text-on-surface-variant">· {SOURCE_BADGES.repo}</span>
        </span>
      );
    },
  } satisfies LayerHomes;
}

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
 * What a run of the step will be told, read now: the layers, each beside where it lives (`homesOf`), each headed an h2, straight under
 * the page's h1.
 */
export function StepTold({ page, place }: { page: WorkflowStepPage; place: PagePlace }) {
  return <Told told={null} layers={page.layers} filed={false} homes={homesOf(page, place)} level={2} />;
}

/**
 * The step's newest runs, in the factory picked: each by its title, its time and its factory, linked to the step on its run's page, where
 * what it was told is read — or that the run has not reached the step yet; or that no run holds the step yet.
 */
export function RecentRuns({ page }: { page: WorkflowStepPage }) {
  const now = new Date(useNow(60_000));
  return (
    <section aria-label="Recent runs" data-recent-runs className="space-y-2">
      <Label size="medium" component="h2" colorRole="on-surface-variant" className="uppercase">
        Recent runs
      </Label>
      {page.recentRuns.length === 0 ? (
        <Body size="medium">No run holds this step yet{page.factory ? ` in ${page.factory}` : ''}.</Body>
      ) : (
        <ul className="space-y-1.5">
          {page.recentRuns.map((run) => (
            <Body
              size="medium"
              component="li"
              key={run.id}
              data-recent-run={run.id}
              className="flex flex-wrap items-center gap-x-2 gap-y-1"
            >
              <RouteLink to="/runs/$runId" params={{ runId: run.id }} hash={stepAnchor(page.step)} className={cn('min-w-0 truncate', LINK)}>
                {titleOf(run)}
              </RouteLink>
              <Body size="small" component="span" colorRole="on-surface-variant">
                {clockWord(new Date(run.createdAt), now)}
              </Body>
              {run.factory && <FactoryTag name={run.factory} />}
              <Body size="small" component="span" colorRole="on-surface-variant">
                {run.filed ? 'What it was told' : 'not reached yet'}
              </Body>
            </Body>
          ))}
        </ul>
      )}
    </section>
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
