import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Body, Button } from 'ui/ds';
import { FileView, PendingSwitch, TrustTag } from '@/components/look';
import { Glyph } from 'ui/parts';
import { Instructions } from './AgentFile';
import { DefinitionTrail, AgentLink, SkillRefused, SkillSourceBadge } from './AgentParts';
import { LibraryUse } from './LibraryUse';
import { SkillForm } from './SkillForm';
import { saveSkill, SkillRefusal, skillQuery, switchPreload, type SkillDetail, type SkillDraft, type SkillSaved } from '@/lib/api/skills';
import { costWords, drawnSkill, preloadWords, reachWords } from '@/lib/skills';
import { skillFileKeys } from '@/lib/fileKeys';
import { invalidateSkills } from '@/lib/agentWrites';
import { FACTORY_WAY } from '@/lib/factories';
import type { PagePlace } from '@/lib/api/workflows';
import { SkillStatsSection } from '@/components/stats/SkillStats';
import type { StatsRange } from '@/lib/stats';

const code = (text: string) => <code className="font-mono text-body-small break-all">{text}</code>;

/** The line naming the skill's own file, in the mono face, over a hairline. */
const SKILL_FILE = 'border-b border-outline-variant pb-2 font-mono text-body-small break-all text-on-surface-variant';

/**
 * One skill: the agents that give it, each linked; what it costs a turn and the switch that loads it every turn; and, when it is yours, its
 * form to edit; for the repository's or a builtin one, which the board does not write, its SKILL.md to read. Save and the switch each write
 * it back against the version it was read at, and each changes every agent that gives it.
 *
 * Outside a factory, a skill of the library says which factories use it, and yours is removed once none does (`LibraryUse`).
 *
 * In a factory's page, given a `range`, the skill's stats for the range come under the header.
 * @param props.from Where the skill is read from.
 * @param props.name The skill's name.
 * @param props.place The factory and the repository it is read in.
 * @param props.range The days its stats cover, from the address.
 * @param props.onRemoved Called once the skill is removed from the library, to leave its page.
 */
export function SkillPage({
  from,
  name,
  place,
  range,
  onRemoved = () => {},
}: {
  from: string;
  name: string;
  place: PagePlace;
  range?: StatsRange;
  onRemoved?: () => Promise<void> | void;
}) {
  const { data: detail } = useSuspenseQuery(skillQuery(from, name, place));
  const { skill } = detail;

  return (
    <article className="space-y-6">
      <DefinitionTrail kind="skill" name={name} place={place} />

      <header className="space-y-2">
        <Named skill={skill} />
        <GivenBy detail={detail} place={place} />
        <UseUnder detail={detail} place={place} onRemoved={onRemoved} />
        <Elsewhere detail={detail} />
      </header>

      <StatsUnder skill={name} place={place} range={range} />
      {skill.error !== null && <Unreadable error={skill.error} />}

      {skill.from === 'user' ? <SkillEdited name={name} place={place} detail={detail} /> : <SkillRead detail={detail} />}
    </article>
  );
}

/**
 * A skill of yours: its file, its form and, between its fields and its instructions, the switch that loads it every turn.
 *
 * The form is drawn from the skill as read, but for a file that moved under unsaved words (`drawnSkill`), and drawn anew under each new
 * version a save or the switch brings. A write of the page is read back at once as the form's own, so its words do not read as unsaved. A
 * write refused as stale reads the skill again: a form with unsaved words keeps them and says the file moved; one without shows the file as
 * it now reads, and says beside the refusal that it has been read again since. Each refusal stands by its press: a save's above Save, the
 * switch's under the switch.
 */
function SkillEdited({ name, place, detail }: { name: string; place: PagePlace; detail: SkillDetail }) {
  const queryClient = useQueryClient();
  const [changed, setChanged] = useState(false);
  const [drawn, setDrawn] = useState(detail);
  const shown = drawnSkill(drawn, detail, changed);
  if (shown !== drawn) setDrawn(shown);
  const moved = shown.version !== detail.version;
  const wroteIt = async (now: SkillSaved) => {
    queryClient.setQueryData(skillQuery(detail.skill.from, name, place).queryKey, now);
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
  const refusedOf = ({ error, variables }: typeof save | typeof toggle) =>
    error && (
      <>
        <SkillRefused message={error.message} />
        {error instanceof SkillRefusal && error.status === 409 && !moved && variables?.version !== detail.version && <ReadAgain />}
      </>
    );
  return (
    <>
      <p className={SKILL_FILE}>{detail.skill.dir}/SKILL.md</p>
      <SkillForm
        key={shown.version}
        detail={shown}
        saving={save.isPending}
        held={toggle.isPending}
        onChanged={setChanged}
        refusal={
          (save.error || moved) && (
            <>
              {refusedOf(save)}
              {moved && (
                <Moved
                  file={`skills/${name}/SKILL.md`}
                  onReadAgain={() => {
                    save.reset();
                    toggle.reset();
                    setDrawn(detail);
                  }}
                />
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
            asked={toggle.isPending ? toggle.variables.on : null}
            held={save.isPending}
            changed={changed}
            refusal={refusedOf(toggle)}
            onSwitch={(on) => {
              save.reset();
              toggle.mutate({ on, version: shown.version });
            }}
          />
        )}
      />
    </>
  );
}

/**
 * A skill the board does not write, the repository's, a factory's or a builtin one: its SKILL.md in the file reader (`FileView`), the keys
 * it sets, then its instructions, or the file as written; then its Loading, which it shows and does not switch.
 */
function SkillRead({ detail }: { detail: SkillDetail }) {
  const file = `${detail.skill.dir}/SKILL.md`;
  return (
    <>
      <FileView
        glyph={<Glyph name="skills" size={20} />}
        name="SKILL.md"
        kind="skill"
        about={[file]}
        content={
          detail.source === null
            ? { form: 'unread', trouble: <Body size="medium">{file} could not be read.</Body> }
            : { form: 'markdown', source: detail.source, keys: skillFileKeys(detail.draft), read: <Instructions body={detail.body} /> }
        }
      />
      <Preload detail={detail} asked={null} held={false} changed={false} onSwitch={() => {}} />
    </>
  );
}

/** Said once a write refused as stale read the skill again, and the form holds no unsaved words. */
function ReadAgain() {
  return (
    <p data-skill-read-again className="text-body-small text-on-surface-variant">
      Read again; showing the latest.
    </p>
  );
}

/** The skill's name, whose it is, and what its file says it is for. */
function Named({ skill }: { skill: SkillDetail['skill'] }) {
  return (
    <>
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
    </>
  );
}

/** Why the skill's file does not read. */
function Unreadable({ error }: { error: string }) {
  return (
    <div data-skill-error className="space-y-1 border border-failure bg-failure-container px-3 py-2">
      <p className="text-body-medium font-medium text-on-failure-container">Unreadable, so no agent can use it:</p>
      <p className="font-mono text-body-small whitespace-pre-wrap break-words text-on-failure-container">{error}</p>
    </div>
  );
}

/** The factories that use it and its Remove, outside a factory's page and for a skill of the store's library alone. */
function UseUnder({ detail, place, onRemoved }: { detail: SkillDetail; place: PagePlace; onRemoved: () => Promise<void> | void }) {
  const { from, name } = detail.skill;
  if (place.factory !== undefined || (from !== 'user' && from !== 'builtin')) return null;
  return <LibraryUse origin={from} name={name} givers={detail.users.map((user) => user.name)} onRemoved={onRemoved} />;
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
        {file} changed on disk. Copy your edits before reading again.
      </p>
      <Button variant="outlined" onPress={onReadAgain}>
        Read again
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
      <span>
        From {code(installed.source)}, {installed.ref} at {code(installed.commit.slice(0, 7))}, {installed.path}.
      </span>{' '}
      <span>{license === null ? 'No license found.' : `License: ${license}.`}</span>{' '}
      {installed.edited && <span data-skill-edited>Edited since installed; updates keep your edit. </span>}
      <span>Update from the CLI.</span>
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
        {from === 'user' && detail.copyHint && <>To use it in the repository, commit a copy: {code(detail.copyHint)}.</>}
        {from === 'repo' && detail.copyHint && <>Read-only: change it in the repository. To copy it: {code(detail.copyHint)}.</>}
        {from === 'factory' && <span data-way="factory">Read-only: {FACTORY_WAY}.</span>}
        {from === 'builtin' && <>Built in, read-only. Copy it to change it.</>}
      </p>
    </>
  );
}

/**
 * The switch that loads it every turn (`preload: true`), what a turn carries either way, and whom it changes: every agent that gives it.
 * It writes the file as it is on disk, so it waits while the form holds unsaved words; the repository's and Nemia's are shown, not
 * switched. While a press of it is out it shows what was `asked`, and it is off while a save is (`held`). Why its last press was refused,
 * `refusal`, stands right under it.
 */
function Preload({
  detail,
  asked,
  held,
  changed,
  refusal,
  onSwitch,
}: {
  detail: SkillDetail;
  asked: boolean | null;
  held: boolean;
  changed: boolean;
  refusal?: ReactNode;
  onSwitch: (on: boolean) => void;
}) {
  const { skill } = detail;
  const mine = skill.from === 'user';
  return (
    <fieldset data-preload className="space-y-2 border border-outline-variant px-3 py-3">
      <legend className="px-1 text-label-medium text-on-surface-variant uppercase">Loading</legend>
      <PendingSwitch pending={asked !== null} isSelected={asked ?? skill.preload} onChange={onSwitch} isDisabled={!mine || changed || held}>
        Load every turn
      </PendingSwitch>
      {refusal}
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
      {mine && changed && <p className="text-body-small text-yours">Save or discard your changes first.</p>}
    </fieldset>
  );
}
