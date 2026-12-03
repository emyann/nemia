import type { ReactNode } from 'react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import type { CapabilitiesUnread } from 'objects';
import { when } from '../step/Facts';
import { ServerState } from '../factory/FactoryServers';
import { AllowedReach, ASKS, CHIP, PLAIN, Reach, STRUCK } from '../step/Reach';
import {
  capabilitiesQuery,
  type Capabilities,
  type Described,
  type McpServer,
  type MeasuredTools,
  type ReadOnlyCommands,
  type StepReach,
} from '@/lib/api/capabilities';
import type { PagePlace } from '@/lib/api/workflows';
import { skillsLink } from '@/lib/factoryAddress';
import { factoriesQuery } from '@/lib/api/factories';
import { sidebarFactories } from '@/lib/sidebar';
import { Link } from '@tanstack/react-router';
import { repoName } from '@/lib/factory';
import { container, hairline } from '@/lib/meaning';
import { libraryCount, libraryQuery } from '@/lib/api/storeLibrary';
import { Reading, ReadingLines } from '@/components/look';
import { Body, Skeleton } from '@/components/ui/ds';

/**
 * How many items the store's library holds, besides what this repository offers, and a link to the Library, where a factory's adds are
 * read; nothing while it is read, and nothing where it does not read, the page being about the repository.
 */
function LibraryCount() {
  const { data } = useQuery(libraryQuery());
  if (data === undefined) return null;
  return (
    <p data-capabilities-library={data.length} className="text-body-medium text-on-surface-variant">
      The store's library holds {libraryCount(data)}, which a factory adds from:{' '}
      <Link to="/library" className="underline underline-offset-2 hover:text-on-surface">
        open the Library
      </Link>
      .
    </p>
  );
}

/** The rows each section of the page is drawn with while it is read: skills, agents, MCP servers. */
const SECTIONS_READ = [3, 2, 2];

/**
 * The page while the repository is read and each MCP server it enables is asked for its tools: its opening line, then its sections, each
 * a heading and a list of rows. Shown at once: the router holds a pending page back a second already.
 */
export function CapabilitiesReading() {
  return (
    <Reading label="Reading the repository, and asking each MCP server it enables for its tools…" at="now" className="space-y-8">
      <ReadingLines widths={['w-full', 'w-1/2']} className="text-body-medium" />
      {SECTIONS_READ.map((rows, at) => (
        <div key={at} className="space-y-3">
          <Skeleton className="w-28 text-title-small" />
          <div className="divide-y divide-outline-variant rounded-lg border border-outline-variant">
            {Array.from({ length: rows }, (_, row) => (
              <div key={row} className="px-3 py-2">
                <ReadingLines widths={['w-40', 'w-3/4']} className="text-body-medium" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </Reading>
  );
}

/**
 * What the repository of the address's place offers a step (the factory its path names, `?repo=`), section by section, each thing with
 * the file it was read from; where the api reads none, why and what to do (`Unread`), and no section.
 */
export function CapabilitiesPage({ place: search }: { place: PagePlace }) {
  const { data } = useSuspenseQuery(capabilitiesQuery(search));
  const { repo, unread, skills, agents, mcp, denied, asked, warnings, measured, readOnly, steps } = data;
  if (unread !== undefined || repo === undefined) return <Unread unread={unread} />;

  return (
    <article className="space-y-8">
      <p className="text-body-medium text-on-surface-variant">
        What this repository offers a step, read from <code className="font-mono text-body-small">{repo}</code>. What a step was actually
        given is on its run's page.
      </p>
      <LibraryCount />

      {warnings.map((warning) => (
        <p key={warning} className="rounded bg-surface-container-highest px-3 py-2 text-body-medium text-on-surface-variant">
          {warning}
        </p>
      ))}

      <Section
        title="Skills"
        count={skills.length}
        empty={
          <>
            No skills: nothing matches <Path path=".claude/skills/*/SKILL.md" />.
          </>
        }
      >
        {skills.map((skill) => (
          <DescribedRow key={skill.source} item={skill} />
        ))}
      </Section>

      <Section
        title="Agents"
        count={agents.length}
        empty={
          <>
            No agents: nothing matches <Path path=".claude/agents/*.md" />.
          </>
        }
      >
        {agents.map((agent) => (
          <DescribedRow key={agent.source} item={agent} />
        ))}
      </Section>

      <Section
        title="MCP servers"
        count={mcp.length}
        empty={
          <>
            No MCP servers: <Path path=".mcp.json" /> declares none.
          </>
        }
      >
        {mcp.map((server) => (
          <ServerRow key={server.name} server={server} />
        ))}
      </Section>

      <Section
        title="Denied"
        count={denied.length}
        empty={
          <>
            Nothing denied: <Path path=".claude/settings.json" /> has no <code className="font-mono text-body-small">permissions.deny</code>
            .
          </>
        }
      >
        {denied.map(({ rule, source }) => (
          <RuleRow key={rule} rule={rule} source={source} refuses={refusedBy(mcp, rule)} />
        ))}
      </Section>

      <Section
        title="Asks"
        count={asked.length}
        empty={
          <>
            Nothing asks by a rule: <Path path=".claude/settings.json" /> has no{' '}
            <code className="font-mono text-body-small">permissions.ask</code>.
          </>
        }
      >
        {asked.map(({ rule, source }) => (
          <RuleRow key={rule} rule={rule} source={source} />
        ))}
      </Section>

      <Section
        title="What each step gets"
        count={steps.length}
        empty={
          <>
            No steps: no workflow under <Path path="workflows/" />, or yours, reads as one.
          </>
        }
      >
        {steps.map((step) => (
          <StepRow key={`${step.from}:${step.workflow}/${step.step}`} step={step} measured={measured} readOnly={readOnly} />
        ))}
      </Section>
    </article>
  );
}

const LINK = 'underline underline-offset-2';

/** Each factory the sidebar lists, a link to its Skills, which read this page's capabilities in that factory. */
function FactoryLinks() {
  const factories = useQuery(factoriesQuery).data;
  return (
    <ul className="flex flex-col gap-1">
      {sidebarFactories(factories, undefined, undefined).map((factory) => (
        <li key={factory.name}>
          <Link {...skillsLink({ factory: factory.name })} data-pick-factory={factory.name} className={LINK}>
            <Body component="span" size="medium" className="font-mono">
              {factory.name}
            </Body>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Why the page reads no repository, and what to do, as the api says it (`CapabilitiesUnread`): for several factories, each a link to its
 * Skills, which read the page in that factory; for a factory on several repositories, each a link to this page on
 * it (`?repo=`); for no factory, the lines that file one. An answer with neither a repository nor a reason says only that it read none.
 */
function Unread({ unread }: { unread: CapabilitiesUnread | undefined }) {
  return (
    <article data-unread={unread?.reason ?? 'none'} className="flex flex-col gap-4">
      <p className="text-body-medium text-on-surface-variant">{unread?.message ?? 'The api read no repository for this page.'}</p>
      {unread?.reason === 'several-factories' && <FactoryLinks />}
      {unread?.reason === 'several-repositories' && unread.factory !== null && (
        <ul className="flex flex-col gap-1">
          {unread.repos.map((repo) => (
            <li key={repo} title={repo}>
              <Link
                {...skillsLink({ ...(unread.factory !== null && { factory: unread.factory }), repo })}
                data-pick-repo={repo}
                className={`font-mono text-body-medium ${LINK}`}
              >
                {repoName(repo)}
              </Link>{' '}
              <span className="font-mono text-body-small text-on-surface-variant">{repo}</span>
            </li>
          ))}
        </ul>
      )}
      {unread?.reason === 'no-factory' && (
        <ul className="flex flex-col gap-1">
          {unread.commands.map((line) => (
            <li key={line}>
              <code data-command className="font-mono text-body-small">
                {line}
              </code>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

function Section({ title, count, empty, children }: { title: string; count: number; empty: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="flex items-center gap-2 text-title-small">
        {title}
        <span
          data-count
          className="rounded-full bg-surface-container-highest px-2 py-0.5 font-mono text-body-small leading-none tabular-nums text-on-surface-variant"
        >
          {count}
        </span>
      </h2>
      {count > 0 ? (
        <ul className="divide-y divide-outline-variant rounded-lg border border-outline-variant">{children}</ul>
      ) : (
        <p className="text-body-medium text-on-surface-variant">{empty}</p>
      )}
    </section>
  );
}

/** Where a thing was read from, relative to the repository. */
const Path = ({ path }: { path: string }) => <code className="font-mono text-body-small text-on-surface-variant">{path}</code>;

function DescribedRow({ item }: { item: Described }) {
  return (
    <li className="space-y-1 px-3 py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
        <p className="font-medium">{item.name}</p>
        <Path path={item.source} />
      </div>
      {item.description ? (
        <p className="text-body-medium text-on-surface-variant">{item.description}</p>
      ) : (
        <p className="text-body-medium italic text-on-surface-variant">No description</p>
      )}
    </li>
  );
}

/**
 * One MCP server of the checkout's `.mcp.json`. Where the **default factory** — the one every run and card that names none runs in —
 * records a server of the same name, the same state chip the factory's settings page draws is drawn here (`ServerState`); a server it
 * does not record has no sign-in of ours to show, and gets none.
 */
function ServerRow({ server }: { server: McpServer }) {
  const { name, enabled, tools, error, notAsked, checkedAt, factoryState } = server;

  return (
    <li aria-label={`MCP server ${name}`} className="space-y-2 px-3 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{name}</span>
        {factoryState !== null && <ServerState state={factoryState} />}
        <span
          className={`${CHIP} ${enabled ? container.sage : hairline}`}
          title={enabled ? 'Enabled by .claude/settings.json' : 'Not enabled by .claude/settings.json'}
        >
          {enabled ? 'enabled' : 'not enabled'}
        </span>
        {tools && (
          <span className="text-body-small text-on-surface-variant">{tools.length === 1 ? '1 tool' : `${tools.length} tools`}</span>
        )}
        <span className="ml-auto">
          <Path path={server.source} />
        </span>
      </div>

      <p className="break-all font-mono text-body-small text-on-surface">
        {server.command ? [server.command, ...server.args].join(' ') : server.url}
      </p>

      {notAsked && <p className="text-body-medium text-on-surface-variant">{notAsked}</p>}

      {error && (
        <pre className="whitespace-pre-wrap break-words rounded bg-failure-container p-2 font-mono text-body-small leading-snug text-on-failure-container">
          {error}
        </pre>
      )}

      {tools &&
        (tools.length > 0 ? (
          <ul className="divide-y divide-outline-variant">
            {tools.map((tool) => (
              <li
                key={tool.name}
                data-denied={tool.denied ?? undefined}
                className="grid grid-cols-1 gap-x-4 py-1 @md/page:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]"
              >
                <span className="flex min-w-0 items-center gap-2 font-mono text-body-small" title={`mcp__${name}__${tool.name}`}>
                  <span className={tool.denied ? 'truncate line-through decoration-outline' : 'truncate'}>{tool.name}</span>
                  {tool.denied && (
                    <span className={`${CHIP} ${container.grey}`} title={`Denied by ${tool.denied} in .claude/settings.json`}>
                      denied
                    </span>
                  )}
                </span>
                <span className="truncate text-body-medium text-on-surface-variant" title={tool.description ?? undefined}>
                  {tool.description?.split('\n')[0] ?? '—'}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-medium text-on-surface-variant">It lists no tools.</p>
        ))}

      {checkedAt && (
        <p className="text-body-small text-on-surface-variant">
          Asked {when(checkedAt)}. The api asks each server once while it runs: restart it, or change the server's entry in{' '}
          <Path path=".mcp.json" />, to ask again.
        </p>
      )}
    </li>
  );
}

/** The servers a step's fence names, as its line reads: the names, or that it names none and so loads none. */
const serversNamed = (names: readonly string[]) => names.join(', ') || 'none named: its sessions load no server';

/** The tools of the listed servers that `rule` is the one to refuse, by server. */
const refusedBy = (mcp: Capabilities['mcp'], rule: string) =>
  mcp.flatMap((server) => (server.tools ?? []).filter((tool) => tool.denied === rule).map((tool) => `${server.name} · ${tool.name}`));

/** A rule of the settings — a deny, with the listed tools it refuses, or an ask rule — and where it was read. */
function RuleRow({ rule, source, refuses = [] }: { rule: string; source: string; refuses?: string[] }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-3 py-2">
      <span className="break-all font-mono text-body-small">{rule}</span>
      {refuses.length > 0 && (
        <span className="text-body-small text-on-surface-variant">
          refuses {refuses.length > 3 ? `${refuses.length} listed tools` : refuses.join(', ')}
        </span>
      )}
      <span className="ml-auto">
        <Path path={source} />
      </span>
    </li>
  );
}

const OWN = "the harness's own";

/**
 * What one step of a workflow gets: the fence its file declares, its mode under its harness's own name (Codex's sandbox, Claude Code's
 * permission mode), then — on Claude Code, whose set was measured — the tools it has (what was only inferred, dashed), the skills it can
 * load, the tools of each server the checkout enables, the deny and ask rules that hold for it, and what it runs without asking: Claude
 * Code's read-only commands, and what the settings allow it. A server's tool is refused where a rule denies it, where the step runs in
 * `dontAsk` and no rule allows it, and where an ask rule makes it ask while something denies an ask without a prompt (`askDenier`:
 * `dontAsk`, or a job). A Codex step is its fence and nothing more: it reads no settings, and what a Codex session is given was not
 * measured.
 */
function StepRow({ step, measured, readOnly }: { step: StepReach; measured: MeasuredTools; readOnly: ReadOnlyCommands }) {
  const { fence, tools, skills, mcp, denied, asked, allowed } = step;
  const whyInferred = new Map(measured.inferred.map((t) => [t.name, t.why]));

  return (
    <li aria-label={`Step ${step.workflow} · ${step.step}`} data-step={`${step.workflow}/${step.step}`} className="space-y-3 px-3 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">
          {step.workflow} <span className="text-on-surface-variant">·</span> {step.step}
        </span>
        <span className={`${CHIP} bg-surface-container-highest text-on-surface-variant`}>{step.harness}</span>
        {step.from === 'user' && <span className={`${CHIP} ${container.grey}`}>yours</span>}
      </div>

      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-0.5 text-body-small">
        {(
          [
            ['tools', fence.tools ? fence.tools.join(', ') || 'none' : `${OWN} set`],
            ['disallowed tools', fence.disallowedTools.join(', ') || 'nothing'],
            ['allowed tools', fence.allowedTools.join(', ') || 'nothing'],
            step.harness === 'codex' ? ['sandbox', fence.sandbox ?? OWN] : ['permission mode', fence.permissionMode ?? OWN],
            ['effort', fence.effort ?? OWN],
            ['mcp', serversNamed(fence.mcp)],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-on-surface-variant">{label}</dt>
            <dd className="min-w-0 break-words font-mono">{value}</dd>
          </div>
        ))}
      </dl>

      {!step.claudeCode ? (
        <p data-not-claimed className="text-body-medium text-on-surface-variant">
          Runs on {step.harness}, which has no tool list: its fence is its sandbox, the step's <span className="font-mono">sandbox:</span>.
          What a {step.harness} session is given was not measured, so no tool, skill or server is claimed for it. {allowed.why}
        </p>
      ) : (
        <>
          {tools && (
            <Reach label="Tools">
              <span className="flex flex-wrap gap-1">
                {tools.names.map((name) => {
                  const inferred = tools.inferred.includes(name);
                  return (
                    <span
                      key={name}
                      data-tool={name}
                      data-inferred={inferred || undefined}
                      title={inferred ? `Inferred, not measured. ${whyInferred.get(name) ?? ''}` : undefined}
                      className={`${CHIP} ${inferred ? 'border border-dashed border-outline text-on-surface-variant' : PLAIN}`}
                    >
                      {name}
                    </span>
                  );
                })}
                {tools.removed.map((r) => (
                  <span
                    key={r.name}
                    data-removed={r.name}
                    title={`Denied by ${r.rule} (${r.source})${r.of ? `, one of ${r.of}` : ''}`}
                    className={`${CHIP} ${STRUCK}`}
                  >
                    {r.name}
                  </span>
                ))}
              </span>
              {tools.from === 'measured' && (
                <p data-measured={measured.measuredAt} className="text-body-small text-on-surface-variant">
                  {measured.harness}'s own set. The solid ones as measured on {measured.measuredAt} with {measured.version} (
                  {measured.source}), which found it without {measured.lacks.join(' or ')}. The dashed ones are inferred, not measured: each
                  says why. Not asked again: a later version may give another.
                </p>
              )}
            </Reach>
          )}

          {skills && (
            <Reach label="Skills">
              {skills.why ? (
                <p className="text-body-small text-on-surface-variant">{skills.why}</p>
              ) : skills.names.length ? (
                <span className="flex flex-wrap gap-1">
                  {skills.names.map((name) => (
                    <span key={name} data-skill={name} className={`${CHIP} ${PLAIN}`}>
                      {name}
                    </span>
                  ))}
                </span>
              ) : (
                <p className="text-body-small text-on-surface-variant">The repository has no skill.</p>
              )}
            </Reach>
          )}

          {mcp && (
            <Reach label="MCP tools">
              {mcp.length ? (
                mcp.map((server) => (
                  <div key={server.server} data-server={server.server} className="space-y-1">
                    <p className="font-mono text-body-small">{server.server}</p>
                    {server.tools ? (
                      <span className="flex flex-wrap gap-1">
                        {server.tools.map((tool) => {
                          const refused =
                            tool.denied !== null ||
                            (allowed.dontAsk && !tool.allowed) ||
                            (allowed.askDenier !== null && tool.asks !== null);
                          return (
                            <span
                              key={tool.name}
                              data-mcp-tool={tool.name}
                              data-denied={tool.denied?.rule}
                              data-asks={tool.asks?.rule}
                              data-not-allowed={tool.denied === null && allowed.dontAsk && !tool.allowed ? true : undefined}
                              title={
                                tool.denied
                                  ? `Denied by ${tool.denied.rule} (${tool.denied.source})`
                                  : tool.asks
                                    ? `Asks by ${tool.asks.rule} (${tool.asks.source})${refused ? `, so ${allowed.askDenier} denies it without a prompt` : ''}`
                                    : refused
                                      ? 'No rule allows it, so dontAsk denies it without a prompt'
                                      : `mcp__${server.server}__${tool.name}`
                              }
                              className={`${CHIP} ${tool.denied ? STRUCK : refused ? ASKS : PLAIN}`}
                            >
                              {tool.name}
                            </span>
                          );
                        })}
                      </span>
                    ) : (
                      <p className="text-body-small text-on-surface-variant">{server.why}</p>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-body-small text-on-surface-variant">No server is named for it: its sessions load none.</p>
              )}
            </Reach>
          )}

          <Reach label="Denied">
            {denied.length ? (
              <span className="flex flex-wrap gap-x-3 gap-y-0.5">
                {denied.map(({ rule, source }) => (
                  <span key={`${source}:${rule}`} className="font-mono text-body-small" title={source}>
                    {rule} <span className="text-on-surface-variant">· {source}</span>
                  </span>
                ))}
              </span>
            ) : (
              <p className="text-body-small text-on-surface-variant">Nothing: the settings deny nothing, and neither does the step.</p>
            )}
          </Reach>

          {asked.length > 0 && (
            <Reach label="Asks">
              <span className="flex flex-wrap gap-x-3 gap-y-0.5">
                {asked.map(({ rule, source }) => (
                  <span key={rule} data-ask-rule={rule} className="font-mono text-body-small" title={source}>
                    {rule} <span className="text-on-surface-variant">· {source}</span>
                  </span>
                ))}
              </span>
              <p className="text-body-small text-on-surface-variant">
                What these match asks, whatever an allow or the harness&apos;s own leave says
                {allowed.askDenier ? `, and ${allowed.askDenier} denies it without a prompt` : ''}.
              </p>
            </Reach>
          )}

          <AllowedReach allowed={allowed} readOnly={step.readOnly} commands={readOnly} />
        </>
      )}
    </li>
  );
}
