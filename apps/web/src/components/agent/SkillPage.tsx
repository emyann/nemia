import { useState } from 'react';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Button, Switch } from '@/components/ui/ds';
import { DefinitionTrail, AgentLink, SkillRefused, SkillSourceBadge } from './AgentParts';
import { SkillForm } from './SkillForm';
import { TrustTag } from '@/components/library/TrustTag';
import { saveSkill, SkillRefusal, skillQuery, switchPreload, type SkillDetail, type SkillDraft, type SkillSaved } from '@/lib/api/skills';
import { costWords, drawnSkill, preloadWords, reachWords } from '@/lib/skills';
import { invalidateSkills } from '@/lib/agentWrites';
import { FACTORY_WAY } from '@/lib/factories';
import type { PagePlace } from '@/lib/api/workflows';
import { SkillStatsSection } from '@/components/stats/SkillStats';
import type { StatsRange } from '@/lib/stats';

const code = (text: string) => <code className="font-mono text-body-small break-all">{text}</code>;

/** The line naming the skill's own file, in the mono face, over a hairline. */
const SKILL_FILE = 'border-b border-outline-variant pb-2 font-mono text-body-small break-all text-on-surface-variant';

/**
 * One skill: the agents that give it, each linked; what it costs a turn and the switch that loads it every turn; and its form — to edit,
 * when it is yours; to read, when it is the repository's or a builtin one, which the board does not write. Save and the switch each write
 * it back against the version it was read at, and each changes every agent that gives it.
 *
 * The form is drawn from the skill as read, but for a file that moved under unsaved words (`drawnSkill`), and drawn anew under each new
 * version a save or the switch brings. A write of the page is read back at once as the form's own, so its words do not read as unsaved. A
 * write refused as stale reads the skill again: a form with unsaved words keeps them and says the file moved; one without shows the file as
 * it now reads, and says beside the refusal that it has been read again since.
 *
 * In a factory's page, given a `range`, the skill's stats for the range come under the header.
 * @param props.from Where the skill is read from.
 * @param props.name The skill's name.
 * @param props.place The factory and the repository it is read in.
 * @param props.range The days its stats cover, from the address.
 */
export function SkillPage({ from, name, place, range }: { from: string; name: string; place: PagePlace; range?: StatsRange }) {
  const { data: detail } = useSuspenseQuery(skillQuery(from, name, place));
  const queryClient = useQueryClient();
  const mine = detail.skill.from === 'user';
  const [changed, setChanged] = useState(false);
  const [drawn, setDrawn] = useState(detail);
  const shown = drawnSkill(drawn, detail, changed);
  if (shown !== drawn) setDrawn(shown);
  const moved = shown.version !== detail.version;
  const wroteIt = async (now: SkillSaved) => {
    queryClient.setQueryData(skillQuery(from, name, place).queryKey, now);
    setDrawn(now);
    await invalidateSkills(queryClient);
  };
  const readAgainIfStale = (err: Error) => (err instanceof SkillRefusal && err.status === 409 ? invalidateSkills(queryClient) : undefined);
  const save = useMutation({
    mutationFn: ({ draft, version }: { draft: SkillDraft; version: string }) => saveSkill(name, version, draft),
    onSuccess: wroteIt,
    onError: readAgainIfStale,
  });
  const toggle = useMutation({
    mutationFn: ({ on, version }: { on: boolean; version: string }) => switchPreload(name, version, on),
    onSuccess: wroteIt,
    onError: readAgainIfStale,
  });
  const [error, refusedAt] = save.error ? [save.error, save.variables?.version] : [toggle.error, toggle.variables?.version];
  const readPast = error instanceof SkillRefusal && error.status === 409 && !moved && refusedAt !== detail.version;
  const { skill } = detail;

  return (
    <article className="space-y-6">
      <DefinitionTrail kind="skill" name={name} place={place} />

      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="font-mono text-body-large font-semibold">{skill.name}</h1>
          <span className="text-body-small text-on-surface-variant">a skill</span>
          <SkillSourceBadge from={skill.from} />
        </div>
        {skill.entry && (
          <p className="text-body-medium text-on-surface">
            {skill.entry.name !== skill.name && <span className="font-medium">{skill.entry.name}. </span>}
            {skill.entry.description}
          </p>
        )}
        <GivenBy detail={detail} place={place} />
        <Elsewhere detail={detail} />
      </header>

      <StatsUnder skill={name} place={place} range={range} />
      {skill.error !== null && (
        <div data-skill-error className="space-y-1 border border-failure bg-failure-container px-3 py-2">
          <p className="text-body-medium font-medium text-on-failure-container">Does not read as a skill, so no agent can be given it:</p>
          <p className="font-mono text-body-small whitespace-pre-wrap break-words text-on-failure-container">{skill.error}</p>
        </div>
      )}

      <p className={SKILL_FILE}>{skill.dir}/SKILL.md</p>
      <SkillForm
        key={shown.version}
        detail={shown}
        readOnly={!mine}
        saving={save.isPending || toggle.isPending}
        onChanged={setChanged}
        refusal={
          (error || moved) && (
            <>
              {error && <SkillRefused message={error.message} />}
              {moved ? (
                <Moved
                  file={`skills/${skill.name}/SKILL.md`}
                  onReadAgain={() => {
                    save.reset();
                    toggle.reset();
                    setDrawn(detail);
                  }}
                />
              ) : (
                readPast && (
                  <p data-skill-read-again className="text-body-small text-on-surface-variant">
                    It has been read again since: the page shows it as it now reads.
                  </p>
                )
              )}
            </>
          )
        }
        onSave={(draft) => {
          toggle.reset();
          save.mutate({ draft, version: shown.version });
        }}
        between={(changed) => (
          <Preload
            detail={shown}
            pending={toggle.isPending || save.isPending}
            changed={changed}
            onSwitch={(on) => {
              save.reset();
              toggle.mutate({ on, version: shown.version });
            }}
          />
        )}
      />
    </article>
  );
}

/** The skill's stats for the range, in a box no wider than 40rem: drawn in a factory's page that was given a range, nowhere else. */
function StatsUnder({ skill, place, range }: { skill: string; place: PagePlace; range: StatsRange | undefined }) {
  if (place.factory === undefined || range === undefined) return null;
  return (
    <div className="max-w-[40rem]">
      <SkillStatsSection skill={skill} factory={place.factory} range={range} />
    </div>
  );
}

/**
 * The file changed since the form was drawn — by hand, or from another page — while it holds unsaved words. A save of the form would be
 * refused, so nothing is written over the change; reading it again draws the form from the file as it now reads, and drops the words.
 */
function Moved({ file, onReadAgain }: { file: string; onReadAgain: () => void }) {
  return (
    <div data-skill-moved className="flex flex-wrap items-center gap-3 border border-failure bg-failure-container px-3 py-2">
      <p className="min-w-0 flex-1 text-body-medium text-on-failure-container">
        {file} has changed since this form was drawn, so a save of it would write over that change and is refused. What you typed stays here
        until you read it again, which draws the form from the file as it now reads and drops it: copy out what you want to keep first.
      </p>
      <Button variant="outlined" onPress={onReadAgain}>
        Read it again
      </Button>
    </div>
  );
}

/** The agents that give this very skill, each linked, or that none does. */
function GivenBy({ detail, place }: { detail: SkillDetail; place: PagePlace }) {
  return (
    <p data-skill-users className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-body-small text-on-surface-variant">
      {detail.users.length ? (
        <>
          <span>Given by</span>
          {detail.users.map((user, i) => (
            <span key={`${user.from}:${user.name}`}>
              <AgentLink from={user.from} name={user.name} place={place} className="text-body-small text-on-surface" />
              {user.from === 'repo' && <span className="text-on-surface-variant"> (this repository)</span>}
              {i < detail.users.length - 1 && ','}
            </span>
          ))}
        </>
      ) : (
        <span>No agent gives it yet.</span>
      )}
    </p>
  );
}

/**
 * Where an installed skill came from, the commit it is pinned to, its license, and the command that updates it; nothing for
 * one that was not installed.
 */
function Origin({ detail }: { detail: SkillDetail }) {
  const { installed } = detail;
  if (installed === null) return null;
  const license = installed.license.name ?? installed.license.file;
  return (
    <p data-skill-origin className="text-body-small text-on-surface-variant">
      Installed from {code(installed.source)}, {installed.ref} at {code(installed.commit.slice(0, 7))}, {installed.path}.{' '}
      {license === null ? 'No license was found: check you may use it.' : `License: ${license}.`}{' '}
      {installed.edited && <span data-skill-edited>Edited since it was installed: an update keeps your edit unless told otherwise. </span>}
      Update it from the command line: the CLI's skills update takes this skill's name.
      {installed.catalog !== undefined && (
        <span data-skill-catalog={installed.catalog.name} className="ml-1 inline-flex items-center gap-1.5 align-middle">
          Catalog {code(installed.catalog.name)} <TrustTag trust={installed.catalog.trust} />
        </span>
      )}
    </p>
  );
}

/** Where else it could be, and the command that takes it there: the board writes your library alone, never a checkout. */
function Elsewhere({ detail }: { detail: SkillDetail }) {
  const { from } = detail.skill;
  return (
    <>
      <Origin detail={detail} />
      <p data-copy-hint className="text-body-small text-on-surface-variant">
        {from === 'user' && detail.copyHint && (
          <>
            For this repository's agents to be given it, copy it into the repository by hand — the board writes no checkout — and commit it:{' '}
            {code(detail.copyHint)}.
          </>
        )}
        {from === 'repo' && detail.copyHint && (
          <>
            The repository's skills are read here, not written: they change with the repository, in a commit. To make one of yours from it,{' '}
            {code(detail.copyHint)}.
          </>
        )}
        {from === 'factory' && <span data-way="factory">A factory&apos;s own skills are read here, not written: {FACTORY_WAY}.</span>}
        {from === 'builtin' && (
          <>
            Built into Nemia, and read here. An agent or a step that names it is given it as Nemia has it, unless your library or this
            repository has a skill of the same name. To change it, copy it into your library with Copy, in an agent&apos;s Add a skill.
          </>
        )}
      </p>
    </>
  );
}

/**
 * The switch that loads it every turn (`preload: true`), what a turn carries either way, and whom it changes: every agent that gives it. It
 * writes the file as it is on disk, so it waits while the form holds unsaved words; the repository's and Nemia's are shown, not switched.
 */
function Preload({
  detail,
  pending,
  changed,
  onSwitch,
}: {
  detail: SkillDetail;
  pending: boolean;
  changed: boolean;
  onSwitch: (on: boolean) => void;
}) {
  const { skill } = detail;
  const mine = skill.from === 'user';
  return (
    <fieldset data-preload className="space-y-2 border border-outline-variant px-3 py-3">
      <legend className="px-1 text-label-medium text-on-surface-variant uppercase">Every turn, or when needed</legend>
      <Switch isSelected={skill.preload} onChange={onSwitch} isDisabled={!mine || changed || pending}>
        <span>
          Load it every turn <code className="font-mono text-body-small text-on-surface-variant">(preload: true)</code>
        </span>
      </Switch>
      {skill.cost && (
        <>
          <p data-skill-cost className="text-body-small text-on-surface">
            Now: {costWords(skill.cost)}.
          </p>
          <p className="text-body-small text-on-surface-variant">{preloadWords(skill.cost)}</p>
        </>
      )}
      <p data-skill-reach className="text-body-small text-on-surface-variant">
        {reachWords(detail.users)}
      </p>
      {mine && changed && (
        <p className="text-body-small text-yours">Save or discard the changes below first: the switch writes the file as it is on disk.</p>
      )}
    </fieldset>
  );
}
