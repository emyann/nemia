/**
 * A factory's Skills page: one list with a row for each skill the factory uses, once each — its name, where it is stored (and in which
 * volume), who gets it, and which agents and steps name it. Who gets it is a choice of three (every run, the runs in one repository, only
 * where named) written to the factory's skill list; a run started from then on keeps what the list said, and a run in flight keeps what
 * it began with. A skill no run would find reads Missing, with the fix in the board's words. A skill the factory's home turns off in its
 * own settings is shown with its choice held: the home changes by a proposal, not from here.
 *
 * A skill a step or an agent names with its folder (`<folder>:<name>`) is a row by that name, the repository's, with the folder under
 * it; it has no choice, since only what names it gets it.
 *
 * A skill is added from the library by the Add box (`AddSkill`), which asks who gets it, and an added row is removed by its Remove; each
 * found skill is given to the factory's agents and steps, or taken back, in the sheet its *Give to…* opens (`GiveSkill`). A skill of the
 * factory's folders appears by itself, has no Remove, and is set to Only where named instead.
 *
 * It stacks each row when the room is narrow and lays the rows out as a table when it is wide, by the room of its own container. A name
 * is always read whole, on a second line where it must; what names a skill breaks between two names, never inside one.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SkillGets } from 'objects';
import { Fragment, useState } from 'react';
import { Body, Button, Label, Skeleton, Tag } from '@/components/ui/ds';
import { CutFrame, CutPress, CutSelect, Plate, Reading, ReadingLines, TextLink, PendingButton } from '@/components/look';
import { AddSkill } from './AddSkill';
import { GiveSkill } from './GiveSkill';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { BuiltinTag } from '@/components/library/BuiltinTag';
import { TrustTag } from '@/components/library/TrustTag';
import { definitionLink } from '@/lib/factoryAddress';
import { ink } from '@/lib/meaning';
import { factoriesQuery } from '@/lib/api/factories';
import { factorySkillTableQuery, removeSkill, setSkillGets, type FactorySkillRow } from '@/lib/api/skills';
import { skillRemoveOf } from '@/lib/skills';

/** The three choices of who gets a skill, in the order the control lists them. */
const GETS: readonly SkillGets[] = ['every-run', 'one-repository', 'named'];

/** Who gets a skill, in words. */
const getsWords = (gets: SkillGets) => {
  switch (gets) {
    case 'every-run':
      return 'Every run';
    case 'one-repository':
      return 'One repository';
    case 'named':
      return 'Only where named';
  }
};

/** Where a skill is stored, in words, with its volume where a volume holds it. */
const storedWords = (skill: Pick<FactorySkillRow, 'storedIn' | 'volume'>) => {
  const volume = skill.volume ?? 'a volume';
  switch (skill.storedIn) {
    case 'home':
      return 'Home';
    case 'factory':
      return 'Factory';
    case 'repository':
      return `Repository ${volume}`;
    case 'dependency':
      return `Dependencies of ${volume}`;
    case 'shared':
      return `Shared folder ${volume}`;
    case 'library':
      return 'Library';
    case 'builtin':
      return 'Built in';
    case null:
      return 'Nowhere';
  }
};

/**
 * What to do about a missing skill, by why no run finds it: not in the folder it is named with, held nowhere, held by a built-in
 * workflow for its own steps alone, or held but not added here; and by whether something names it or it is only on the list.
 */
const fixWords = (skill: Pick<FactorySkillRow, 'storedIn' | 'namedBy' | 'workflowOnly' | 'folder'>) => {
  const found =
    skill.folder !== null
      ? `Write it in ${skill.folder}`
      : skill.workflowOnly
        ? 'Copy it to the Library'
        : skill.storedIn === null
          ? 'Add it in the Library'
          : 'Add it here';
  if (skill.namedBy.length === 0) return `${found}, or remove it.`;
  return `${found}, or take it off ${skill.namedBy.length === 1 ? skill.namedBy[0] : 'what names it'}.`;
};

/** Whether a repository stores the skill, so the runs that get it are that repository's and none is to be chosen. */
const storedByRepository = (skill: Pick<FactorySkillRow, 'storedIn'>) => skill.storedIn === 'repository' || skill.storedIn === 'dependency';

/** A column's heading, shown where the rows are laid out as a table. */
const HEAD = 'hidden uppercase @3xl:block';

/** The columns of a row, stacked in a narrow room and side by side in a wide one. */
const COLUMNS = 'grid grid-cols-1 gap-x-3 gap-y-2 @3xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_11.25rem_minmax(0,1.3fr)_5.75rem]';

/** What a change asks: the skill, who gets it, and the repository where one is chosen. */
type Change = (name: string, gets: SkillGets, repository?: string) => void;

/** A change of who gets a skill, as it was asked. */
type Asked = { skill: string; gets: SkillGets; repository?: string };

/** Whether a row has Remove: its skill is held outside the factory's folders, was added, and nobody names it (`skillRemoveOf`). */
const removeOf = (skill: FactorySkillRow) =>
  skillRemoveOf({ storedIn: skill.storedIn, chosen: skill.chosen, named: skill.namedBy.length > 0 });

/**
 * Whether a row has *Give to…*: its skill is found by any agent or step that names it. A missing one is not, nor is a built-in workflow's
 * own, which that workflow's steps alone find whatever its row says.
 */
const givable = (skill: FactorySkillRow) => !skill.missing && !skill.workflowOnly;

/** The name of a skill, linked to its page where it is found, with what it is for and, where it is missing, the tag and the fix. */
function NameCell({ skill, factory }: { skill: FactorySkillRow; factory: string }) {
  const bare = skill.name.split('@')[0] ?? skill.name;
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      {skill.origin === null ? (
        <Body size="large" component="span" className="font-medium break-words">
          {skill.name}
        </Body>
      ) : (
        <TextLink {...definitionLink('skill', skill.origin, bare, { factory })} className="block w-fit max-w-full font-medium break-words">
          <Body size="large" component="span">
            {skill.name}
          </Body>
        </TextLink>
      )}
      {skill.description !== null && (
        <Body size="small" component="span" colorRole="on-surface-variant" className="truncate">
          {skill.description}
        </Body>
      )}
      {skill.missing && (
        <span className="flex min-w-0 flex-col items-start gap-1" data-skill-missing>
          <Tag variant="tonal" color="error">
            Missing
          </Tag>
          <Body size="small" component="span" className={ink.failure}>
            {fixWords(skill)}
          </Body>
        </span>
      )}
    </div>
  );
}

/**
 * Where a skill is stored, the repository's folder it is in where it is named with one, and where it was installed from and what it is
 * pinned to, where it was installed from a source.
 */
function StoredCell({ skill }: { skill: FactorySkillRow }) {
  return (
    <div data-skill-stored className="flex min-w-0 flex-col gap-0.5">
      <Label size="small" component="span" className="uppercase @3xl:hidden">
        Stored in
      </Label>
      <Body size="medium" component="span">
        {skill.storedIn === 'builtin' ? <BuiltinTag kind="skill" name={skill.name.split('@')[0] ?? skill.name} /> : storedWords(skill)}
      </Body>
      {skill.folder !== null && (
        <Body size="small" component="span" colorRole="on-surface-variant" data-skill-folder className="font-mono break-words">
          {skill.folder}
        </Body>
      )}
      {skill.installed !== null && (
        <Body size="small" component="span" colorRole="on-surface-variant" data-skill-installed className="break-words">
          {`From ${skill.installed.source} at ${skill.installed.commit.slice(0, 7)}${skill.installed.edited ? ' · edited' : ''}`}
        </Body>
      )}
      {skill.installed?.catalog !== undefined && (
        <span data-skill-catalog={skill.installed.catalog.name} className="flex flex-wrap items-center gap-1.5">
          <Body size="small" component="span" colorRole="on-surface-variant">
            {`Catalog ${skill.installed.catalog.name}`}
          </Body>
          <TrustTag trust={skill.installed.catalog.trust} />
        </span>
      )}
    </div>
  );
}

/**
 * The agents and steps that name a skill, or that none does. A line breaks between two of them, never inside one: a name longer than the
 * whole column is cut, its whole in its title.
 */
function NamedCell({ skill }: { skill: FactorySkillRow }) {
  return (
    <div data-skill-named className="flex min-w-0 flex-col gap-0.5">
      <Label size="small" component="span" className="uppercase @3xl:hidden">
        Named by
      </Label>
      <Body size="medium" component="span" colorRole={skill.namedBy.length === 0 ? 'on-surface-variant' : undefined}>
        {skill.namedBy.length === 0
          ? 'None'
          : skill.namedBy.map((name, at) => (
              <Fragment key={name}>
                <span data-skill-namer title={name} className="inline-block max-w-full truncate align-bottom">
                  {at < skill.namedBy.length - 1 ? `${name},` : name}
                </span>{' '}
              </Fragment>
            ))}
      </Body>
      {(() => {
        const remove = removeOf(skill);
        return remove.kind === 'kept' && remove.why === 'named';
      })() && (
        <Body size="small" component="span" colorRole="on-surface-variant" data-skill-kept>
          Kept while named.
        </Body>
      )}
    </div>
  );
}

/**
 * The choice of who gets a skill, and the repository's choice under it where the skill is given to one repository and none stores it. Off
 * while another write is out (`pending`) and always where the home turns the skill off. The choice still out, `asked`, waits and shows what
 * was asked. A skill named with its folder has no choice: only what
 * names it gets it, which is said.
 */
function GetsCell({
  skill,
  repositories,
  pending,
  asked,
  onChange,
}: {
  skill: FactorySkillRow;
  repositories: readonly string[];
  pending: boolean;
  asked: Asked | null;
  onChange: Change;
}) {
  const bare = skill.name.split('@')[0] ?? skill.name;
  const gets = asked?.gets ?? skill.gets;
  const needsRepository = gets === 'one-repository' && !storedByRepository(skill);
  const repositoryAsked = asked !== null && skill.gets === 'one-repository' && asked.gets === 'one-repository';
  const held = pending || skill.homeOff;
  return (
    <div data-skill-gets-control className="flex min-w-0 flex-col gap-1">
      <Label size="small" component="span" className="uppercase @3xl:hidden">
        Who gets it
      </Label>
      {skill.folder !== null ? (
        <Body size="medium" component="span">
          {getsWords(skill.gets)}
        </Body>
      ) : (
        <CutSelect
          label={`Who gets ${bare}`}
          isLabelHidden
          choices={GETS.map((one) => ({ id: one, label: getsWords(one) }))}
          value={gets}
          pending={asked !== null && !repositoryAsked}
          isDisabled={held}
          className="w-fit max-w-full"
          onChange={(key) => {
            const picked = GETS.find((one) => one === key);
            if (picked === undefined) return;
            const asks = picked === 'one-repository' && !storedByRepository(skill);
            onChange(skill.name, picked, asks ? (skill.repository ?? repositories[0]) : undefined);
          }}
        />
      )}
      {needsRepository && (
        <div data-skill-repository={skill.name} className="min-w-0">
          <CutSelect
            label={`Repository for ${bare}`}
            isLabelHidden
            choices={repositories.map((one) => ({ id: one, label: one }))}
            value={asked?.repository ?? skill.repository ?? ''}
            pending={repositoryAsked}
            isDisabled={held}
            className="w-fit max-w-full"
            onChange={(key) => onChange(skill.name, 'one-repository', key)}
          />
        </div>
      )}
      {skill.homeOff && (
        <Body size="small" component="span" colorRole="on-surface-variant" data-skill-note>
          Off in home settings
        </Body>
      )}
    </div>
  );
}

/** One skill's row: its name, where it is stored, who gets it, and who names it. */
function SkillRow({
  skill,
  factory,
  repositories,
  pending,
  asked,
  removing,
  onChange,
  onRemove,
  onGive,
}: {
  skill: FactorySkillRow;
  factory: string;
  repositories: readonly string[];
  pending: boolean;
  asked: Asked | null;
  removing: boolean;
  onChange: Change;
  onRemove: (name: string) => void;
  onGive: (name: string) => void;
}) {
  return (
    <li
      data-factory-skill={skill.name}
      data-skill-gets={skill.gets}
      data-skill-state={skill.missing ? 'missing' : 'listed'}
      className={`${COLUMNS} border-t border-outline-variant px-4 py-3 first:border-t-0`}
    >
      <NameCell skill={skill} factory={factory} />
      <StoredCell skill={skill} />
      <GetsCell skill={skill} repositories={repositories} pending={pending} asked={asked} onChange={onChange} />
      <NamedCell skill={skill} />
      <div className="flex min-w-0 flex-wrap items-start gap-2 @3xl:flex-col @3xl:items-end">
        {givable(skill) && (
          <Button
            variant="outlined"
            size="xsmall"
            aria-label={`Give to… ${skill.name}`}
            data-skill-give={skill.name}
            onPress={() => onGive(skill.written)}
          >
            Give to…
          </Button>
        )}
        {removeOf(skill).kind === 'remove' && (
          <PendingButton
            pending={removing}
            variant="outlined"
            size="xsmall"
            aria-label={`Remove ${skill.name}`}
            data-skill-remove={skill.name}
            isDisabled={pending}
            onPress={() => onRemove(skill.name)}
          >
            Remove
          </PendingButton>
        )}
      </div>
    </li>
  );
}

/**
 * The skills of a factory in a cut frame, sorted by name, each row with its choice of who gets it. A factory that uses no skill is told
 * so. While a write is out (`pending`) the one it is of waits, the choice `asked` or the skill `removing`, and the rest are off. Exported
 * for its stories.
 */
export function SkillsTable({
  skills,
  factory,
  repositories = [],
  pending = false,
  asked = null,
  removing = null,
  onChange,
  onRemove,
  onGive,
}: {
  skills: readonly FactorySkillRow[];
  factory: string;
  repositories?: readonly string[];
  pending?: boolean;
  asked?: Asked | null;
  removing?: string | null;
  onChange: Change;
  onRemove: (name: string) => void;
  onGive: (name: string) => void;
}) {
  if (skills.length === 0)
    return (
      <Body size="medium" colorRole="on-surface-variant" data-skills-none>
        No skills. A skill is a folder with a SKILL.md.
      </Body>
    );
  const rows = [...skills].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="@container min-w-0">
      <CutFrame size={24}>
        <div data-table-box>
          <div role="presentation" className={`${COLUMNS} border-b border-outline-variant px-4 py-2`}>
            <Label size="small" component="span" className={HEAD}>
              Skill
            </Label>
            <Label size="small" component="span" className={HEAD}>
              Stored in
            </Label>
            <Label size="small" component="span" className={HEAD}>
              Who gets it
            </Label>
            <Label size="small" component="span" className={HEAD}>
              Named by
            </Label>
            <span aria-hidden="true" />
          </div>
          <ul aria-label="Skills" className="flex flex-col">
            {rows.map((skill) => (
              <SkillRow
                key={skill.name}
                skill={skill}
                factory={factory}
                repositories={repositories}
                pending={pending}
                asked={asked?.skill === skill.name ? asked : null}
                removing={removing === skill.name}
                onChange={onChange}
                onRemove={onRemove}
                onGive={onGive}
              />
            ))}
          </ul>
        </div>
      </CutFrame>
    </div>
  );
}

/** The api's refusal of a write, in its own words, after what did not happen. */
function Refused({ not, error }: { not: string; error: unknown }) {
  return (
    <Body size="medium" component="p" role="alert" data-skills-refused className={`[overflow-wrap:anywhere] ${ink.failure}`}>
      {not}: {error instanceof Error ? error.message : String(error)}
    </Body>
  );
}

/**
 * A factory's Skills page: the list of every skill it uses, with the choice of who gets each. A refusal of the write is shown in the
 * api's own words, the list as it was.
 */
export function FactorySkills({ name }: { name: string }) {
  const queryClient = useQueryClient();
  const query = factorySkillTableQuery(name);
  const { data, error } = useQuery(query);
  const factories = useQuery(factoriesQuery);
  const repositories = (factories.data?.find((f) => f.name === name)?.volumes ?? []).flatMap((v) =>
    v.readOnly || v.name === null ? [] : [v.name],
  );
  const change = useMutation({
    mutationFn: ({ skill, gets, repository }: Asked) => setSkillGets(name, skill, gets, repository),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['skills'] }),
  });
  const remove = useMutation({
    mutationFn: (skill: string) => removeSkill(name, skill),
    onSuccess: () =>
      Promise.all([queryClient.invalidateQueries({ queryKey: ['skills'] }), queryClient.invalidateQueries({ queryKey: ['library'] })]),
  });
  const [adding, setAdding] = useState(false);
  const [giving, setGiving] = useState<string | null>(null);
  const skills = data ?? [];
  return (
    <section aria-label="Skills" data-factory-skills className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Plate count={data?.length} title="Skills" hue="alive" quiet={skills.length === 0} />
        <CutPress data-add-skill-open onPress={() => setAdding(true)}>
          Add a skill
        </CutPress>
      </div>
      <AddSkill factory={name} isOpen={adding} onClose={() => setAdding(false)} />
      <GiveSkill factory={name} skill={giving} onClose={() => setGiving(null)} />
      {data ? (
        <SkillsTable
          skills={skills}
          factory={name}
          repositories={repositories}
          pending={change.isPending || remove.isPending}
          asked={change.isPending ? change.variables : null}
          removing={remove.isPending ? remove.variables : null}
          onGive={setGiving}
          onRemove={(skill) => {
            change.reset();
            remove.reset();
            remove.mutate(skill);
          }}
          onChange={(skill, gets, repository) => {
            change.reset();
            remove.reset();
            change.mutate({ skill, gets, ...(repository === undefined ? {} : { repository }) });
          }}
        />
      ) : error instanceof Error ? (
        <ReadTrouble what="the skills" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading skills…">
          <CutFrame size={12}>
            <div className="flex flex-col divide-y divide-outline-variant px-4">
              {[0, 1, 2].map((at) => (
                <div key={at} className="flex items-center gap-3 py-3">
                  <ReadingLines widths={['w-40', 'w-2/3']} className="flex-1" />
                  <Skeleton shape="rectangle" className="h-6 w-20" />
                </div>
              ))}
            </div>
          </CutFrame>
        </Reading>
      )}
      {change.error && <Refused not="Not changed" error={change.error} />}
      {remove.error && <Refused not="Not removed" error={remove.error} />}
    </section>
  );
}
