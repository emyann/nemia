/**
 * A factory's Permissions page: the permission rules (allow, ask, deny) of the settings files of its home and of each volume, each file
 * saying which sessions read it, and below them each step of each workflow the factory runs with what it can reach — its agent, where its
 * session starts and so whose rules it runs under, its fence, the skills it names and its MCP servers. The skills every run is offered
 * come first, since they do not depend on a step. Only a factory's `settings.json` files are read, which is what a run's own folders carry.
 */
import { useQuery } from '@tanstack/react-query';
import { Body, Label } from '@/components/ui/ds';
import { CutFrame, Plate, Reading, ReadingLines } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { factoryPermissionsQuery, type FactoryPermissions } from '@/lib/api/factories';

type Source = FactoryPermissions['sources'][number];
type Step = FactoryPermissions['steps'][number];

/** Where a file is held, in words. */
const originWords = (source: Pick<Source, 'heldIn' | 'volume'>) =>
  source.heldIn === 'home'
    ? "The factory's home"
    : source.heldIn === 'repository'
      ? `Repository ${source.volume ?? ''}`
      : `Shared folder ${source.volume ?? ''}`;

/** Which sessions read a file, in words. */
const readByWords = (readBy: Source['readBy']) =>
  readBy === 'sessions-in-home'
    ? 'Read by every session that starts in the home.'
    : readBy === 'sessions-in-repository'
      ? 'Read by sessions that start in this repository.'
      : 'Read by no session: this folder is only added beside one.';

/** Where a step's session starts, in words. */
const startsWords = (startsIn: Step['startsIn']) =>
  startsIn === 'home' ? "Starts in the factory's home" : "Starts in the run's repository";

/** A list of names, or a dash where there are none. */
const listed = (names: readonly string[]) => (names.length ? names.join(', ') : 'none');

/** One settings file: its origin, who reads it, its error, and its rules. */
function SourceBlock({ source, rules }: { source: Source; rules: FactoryPermissions['rules'] }) {
  return (
    <CutFrame size={16}>
      <section
        data-permission-source={source.volume ?? 'home'}
        data-read-by={source.readBy}
        className="flex flex-col gap-2 p-4"
        aria-label={originWords(source)}
      >
        <Label size="large" component="h3">
          {originWords(source)}
        </Label>
        <Body size="small" colorRole="on-surface-variant" className="[overflow-wrap:anywhere]">
          {source.file}
        </Body>
        <Body size="medium" data-read-by-words>
          {readByWords(source.readBy)}
        </Body>
        {source.error !== null && (
          <Body size="medium" role="alert" data-permission-error className="[overflow-wrap:anywhere]">
            {source.error}
          </Body>
        )}
        {rules.length === 0 ? (
          <Body size="medium" colorRole="on-surface-variant">
            No rules in this file.
          </Body>
        ) : (
          <ul className="flex flex-col gap-1">
            {rules.map((rule) => (
              <li key={`${rule.effect}:${rule.rule}`} data-permission-rule={rule.rule} data-effect={rule.effect} className="flex gap-3">
                <Label size="small" component="span" className="w-12 shrink-0 uppercase">
                  {rule.effect}
                </Label>
                <Body size="medium" component="span" className="[overflow-wrap:anywhere]">
                  {rule.rule}
                </Body>
              </li>
            ))}
          </ul>
        )}
      </section>
    </CutFrame>
  );
}

/** One step: where it is, its agent, where it starts and whose rules it runs under, its fence, the skills it names and its servers. */
function StepBlock({ step }: { step: Step }) {
  const names = step.rulesFrom.map((r) => (r.volume === null ? "the home's" : `${r.volume}'s`));
  const rulesFrom =
    step.startsIn === 'workspace' && names.length > 1
      ? `the rules of the repository it works in (${names.join(' or ')})`
      : names.length
        ? `${names.join(', ')} settings rules`
        : 'no settings rules';
  return (
    <CutFrame size={16}>
      <section
        data-permission-step={`${step.workflow}/${step.step}`}
        data-starts-in={step.startsIn}
        className="flex flex-col gap-1 p-4"
        aria-label={`Step ${step.step} of ${step.workflow}`}
      >
        <Label size="large" component="h3">
          {step.workflow} / {step.step}
        </Label>
        <Body size="medium">Agent: {step.agent ?? 'none'}</Body>
        <Body size="medium">
          {startsWords(step.startsIn)}; runs under {rulesFrom}.
        </Body>
        {step.fence.map((line) => (
          <Body key={line.key} size="medium" data-step-fence={line.key} className="[overflow-wrap:anywhere]">
            {line.key}: {line.value}
          </Body>
        ))}
        <Body size="medium" data-step-skills>
          Skills it names: {step.named.length ? step.named.map((n) => `${n.name} (${n.from})`).join(', ') : 'none'}
        </Body>
        <Body size="medium" data-step-mcp>
          MCP servers: {listed(step.mcp)}
        </Body>
      </section>
    </CutFrame>
  );
}

/** The page's body for `permissions`, as the api read it. Exported for its stories. */
export function PermissionsView({ permissions }: { permissions: FactoryPermissions }) {
  const { sources, rules, steps, unloaded, offered } = permissions;
  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Rules" data-permission-rules className="flex flex-col gap-3">
        <Plate count={rules.length} title="Rules" hue="alive" quiet={rules.length === 0} />
        <Body size="medium" colorRole="on-surface-variant">
          The allow, ask and deny rules of the settings files of this factory's home and of each volume, each under where it comes from. A
          session only follows the rules of the folder it starts in.
        </Body>
        {sources.length === 0 ? (
          <Body size="medium" colorRole="on-surface-variant" data-permissions-none>
            No settings file was found in the factory's home or its volumes. Rules go in a settings file's permissions list.
          </Body>
        ) : (
          sources.map((source) => (
            <SourceBlock
              key={`${source.heldIn}:${source.volume ?? ''}`}
              source={source}
              rules={rules.filter((r) => r.heldIn === source.heldIn && r.volume === source.volume)}
            />
          ))
        )}
      </section>
      <section aria-label="Steps" data-permission-steps className="flex flex-col gap-3">
        <Plate count={steps.length} title="Steps" hue="alive" quiet={steps.length === 0} />
        <Body size="medium" colorRole="on-surface-variant" data-offered>
          Offered to every run: {listed(offered.everyRun)}.
          {offered.byRepository.map((one) => ` Offered to runs in ${one.volume}: ${listed(one.names)}.`).join('')}
        </Body>
        {steps.length === 0 && unloaded.length === 0 ? (
          <Body size="medium" colorRole="on-surface-variant" data-steps-none>
            This factory runs no workflow yet.
          </Body>
        ) : (
          steps.map((step) => <StepBlock key={`${step.workflow}/${step.step}`} step={step} />)
        )}
        {unloaded.map((one) => (
          <Body key={one.workflow} size="medium" data-unloaded={one.workflow} className="[overflow-wrap:anywhere]">
            {one.workflow} did not load, so its steps are not listed: {one.message}
          </Body>
        ))}
      </section>
    </div>
  );
}

/** A factory's Permissions page: its rules and its steps' reach, read whole from the api. */
export function FactoryPermissionsPage({ name }: { name: string }) {
  const { data, error } = useQuery(factoryPermissionsQuery(name));
  return (
    <section aria-label="Permissions" data-factory-permissions className="flex flex-col gap-4">
      {data ? (
        <PermissionsView permissions={data} />
      ) : error instanceof Error ? (
        <ReadTrouble what="the permissions" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading the permissions…">
          <CutFrame size={12}>
            <div className="flex flex-col gap-3 p-4">
              <ReadingLines widths={['w-40', 'w-2/3', 'w-1/2']} />
            </div>
          </CutFrame>
        </Reading>
      )}
    </section>
  );
}
