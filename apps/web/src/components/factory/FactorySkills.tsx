/**
 * A factory's Skills page: one table with a row for each skill the factory reaches, once each — its name, where it is held (and in which
 * volume), which sessions are offered it, and a switch. A skill turned off here is offered to no session of the factory's runs; a step or
 * an agent that names it still gets it. A skill the factory's home turns off in its own settings is shown off and its switch is held:
 * the home changes by a proposal, not from here. Columns sort on a press of their heading.
 *
 * The switch writes the factory's record (`setSkillOff`, read then put at the version read), so a run started from then on keeps
 * what the record said, and a run in flight keeps what it began with.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Cell, Column, Label, Row, Skeleton, Switch, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CutFrame, FRAMED_BOX, FRAMED_ROW, FRAMED_TABLE, Plate, Reading, ReadingLines, TextLink } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { TrustTag } from '@/components/library/TrustTag';
import { definitionLink } from '@/lib/factoryAddress';
import { ink } from '@/lib/meaning';
import { setSkillOff } from '@/lib/api/factories';
import { factorySkillTableQuery, type FactorySkillRow } from '@/lib/api/skills';

/** How the table is sorted: the column's id and the way. */
type SortDescriptor = { column: string; direction: 'ascending' | 'descending' };

/** A column's heading, in the look's small caps. */
const HEAD = 'uppercase';

/** Where a skill is held, in words, with its volume where a volume holds it. */
const heldWords = (skill: Pick<FactorySkillRow, 'heldIn' | 'volume'>) => {
  const volume = skill.volume ?? 'a volume';
  switch (skill.heldIn) {
    case 'home':
      return "The factory's home";
    case 'factory':
      return "The factory's own";
    case 'repository':
      return `Repository ${volume}`;
    case 'dependency':
      return `Dependencies of ${volume}`;
    case 'shared':
      return `Shared folder ${volume}`;
    case 'library':
      return 'Your library';
    case 'builtin':
      return "Nemia's own";
  }
};

/** Which sessions are offered a skill, in words: every run, the runs in its repository, or only the steps and agents that name it. */
const reachWords = (skill: Pick<FactorySkillRow, 'reach' | 'volume' | 'usedBy'>) => {
  switch (skill.reach) {
    case 'every-run':
      return 'Every run';
    case 'its-repository':
      return skill.volume === null ? 'Runs in its repository' : `Runs in ${skill.volume}`;
    case 'named':
      return skill.usedBy.length > 0 ? `Named by ${skill.usedBy.join(', ')}` : 'Only a step that names it';
  }
};

/** The sort key of `skill` under the column `column`. */
const keyOf = (skill: FactorySkillRow, column: string) =>
  column === 'held'
    ? heldWords(skill)
    : column === 'reach'
      ? reachWords(skill)
      : column === 'on'
        ? skill.off === null
          ? '0'
          : '1'
        : skill.name;

/** `skills` sorted by `sort`, the name breaking a tie. */
const sorted = (skills: readonly FactorySkillRow[], sort: SortDescriptor) =>
  [...skills].sort((a, b) => {
    const column = sort.column;
    const by = keyOf(a, column).localeCompare(keyOf(b, column)) || a.name.localeCompare(b.name);
    return sort.direction === 'descending' ? -by : by;
  });

/** What the switch of a skill says it does: the reading beside it where the home turns the skill off. */
const offNote = (skill: FactorySkillRow) => (skill.off === 'home' ? "Off in the home's settings" : null);

/**
 * One skill's row: its name (linked to its page), where it is held, which sessions are offered it, and its switch,
 * held while a change is out (`pending`) and always where the home turns it off.
 */
function SkillRow({
  skill,
  factory,
  pending,
  onSwitch,
}: {
  skill: FactorySkillRow;
  factory: string;
  pending: boolean;
  onSwitch: (name: string, off: boolean) => void;
}) {
  const note = offNote(skill);
  const bare = skill.name.split('@')[0] ?? skill.name;
  return (
    <Row
      id={skill.name}
      data-factory-skill={skill.name}
      data-skill-reach={skill.reach}
      data-skill-off={skill.off ?? 'on'}
      className={FRAMED_ROW}
    >
      <Cell className="py-2.5">
        <span className="flex min-w-0 flex-col gap-0.5">
          <TextLink {...definitionLink('skill', skill.origin, bare, { factory })} className="block w-fit max-w-full truncate font-medium">
            <Body size="large" component="span">
              {skill.name}
            </Body>
          </TextLink>
          {skill.description !== null && (
            <Body size="small" component="span" colorRole="on-surface-variant" className="truncate">
              {skill.description}
            </Body>
          )}
        </span>
      </Cell>
      <Cell data-skill-held>
        <span className="flex min-w-0 flex-col gap-0.5">
          <Body size="medium" component="span">
            {heldWords(skill)}
          </Body>
          {skill.installed !== null && (
            <Body size="small" component="span" colorRole="on-surface-variant" data-skill-installed className="break-words">
              {`From ${skill.installed.source} at ${skill.installed.commit.slice(0, 7)}${skill.installed.edited ? ' · edited' : ''}`}
            </Body>
          )}
          {skill.installed?.catalog !== undefined && (
            <span data-skill-catalog={skill.installed.catalog.name} className="flex items-center gap-1.5">
              <Body size="small" component="span" colorRole="on-surface-variant">
                {`Catalog ${skill.installed.catalog.name}`}
              </Body>
              <TrustTag trust={skill.installed.catalog.trust} />
            </span>
          )}
        </span>
      </Cell>
      <Cell data-skill-reaches>
        <Body size="medium" component="span">
          {reachWords(skill)}
        </Body>
      </Cell>
      <Cell data-skill-on>
        <span className="flex items-center gap-2">
          <Switch
            aria-label={`Offer ${bare} to sessions`}
            data-skill-switch={skill.name}
            isSelected={skill.off === null}
            isDisabled={pending || skill.off === 'home'}
            onChange={(on) => onSwitch(bare, !on)}
          />
          {note !== null && (
            <Body size="small" component="span" colorRole="on-surface-variant" data-skill-note>
              {note}
            </Body>
          )}
        </span>
      </Cell>
    </Row>
  );
}

/**
 * The table of `skills` in a cut frame, sorted by the column last pressed (the name first), each row with its switch. A factory that
 * reaches no skill is told so. Exported for its stories.
 */
export function SkillsTable({
  skills,
  factory,
  pending = false,
  onSwitch,
}: {
  skills: readonly FactorySkillRow[];
  factory: string;
  pending?: boolean;
  onSwitch: (name: string, off: boolean) => void;
}) {
  const [sort, setSort] = useState<SortDescriptor>({ column: 'skill', direction: 'ascending' });
  if (skills.length === 0)
    return (
      <Body size="medium" colorRole="on-surface-variant" data-skills-none>
        This factory reaches no skill yet: a skill is a folder holding a SKILL.md, in the factory's home, a repository or a shared folder.
      </Body>
    );
  return (
    <CutFrame size={24}>
      <div data-table-box className={FRAMED_BOX}>
        <Table
          aria-label="Skills"
          density="dense"
          sortDescriptor={sort}
          onSortChange={(next) => setSort({ column: String(next.column), direction: next.direction })}
          className={cn('min-w-[640px] table-fixed', FRAMED_TABLE)}
        >
          <TableHeader>
            <Column id="skill" isRowHeader allowsSorting className={HEAD}>
              <Label size="small" component="span">
                Skill
              </Label>
            </Column>
            <Column id="held" allowsSorting className={cn(HEAD, 'w-[140px]')}>
              <Label size="small" component="span">
                Held in
              </Label>
            </Column>
            <Column id="reach" allowsSorting className={cn(HEAD, 'w-[160px]')}>
              <Label size="small" component="span">
                Reaches
              </Label>
            </Column>
            <Column id="on" allowsSorting className={cn(HEAD, 'w-[200px]')}>
              <Label size="small" component="span">
                On
              </Label>
            </Column>
          </TableHeader>
          <TableBody>
            {sorted(skills, sort).map((skill) => (
              <SkillRow key={skill.name} skill={skill} factory={factory} pending={pending} onSwitch={onSwitch} />
            ))}
          </TableBody>
        </Table>
      </div>
    </CutFrame>
  );
}

/**
 * A factory's Skills page: the table of every skill it reaches, with the switch that turns one off for its runs. A refusal of the write
 * is shown in the api's own words, the record as it was.
 */
export function FactorySkills({ name }: { name: string }) {
  const queryClient = useQueryClient();
  const query = factorySkillTableQuery(name);
  const { data, error } = useQuery(query);
  const change = useMutation({
    mutationFn: ({ skill, off }: { skill: string; off: boolean }) => setSkillOff(name, skill, off),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['skills'] }),
  });
  const skills = data ?? [];
  return (
    <section aria-label="Skills" data-factory-skills className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Plate count={skills.length} title="Skills" hue="alive" quiet={skills.length === 0} />
      </div>
      <Body size="medium" colorRole="on-surface-variant" data-skills-told>
        Every skill this factory reaches, once each. A skill turned off is offered to no session of a run started from now on; a step or an
        agent that names it still gets it. Skills of the factory's home and of a shared folder are offered to every run; a repository's, to
        the runs in it.
      </Body>
      {data ? (
        <SkillsTable
          skills={skills}
          factory={name}
          pending={change.isPending}
          onSwitch={(skill, off) => {
            change.reset();
            change.mutate({ skill, off });
          }}
        />
      ) : error instanceof Error ? (
        <ReadTrouble what="the skills" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading the skills…">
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
      {change.error && (
        <Body size="medium" component="p" role="alert" data-skills-refused className={`[overflow-wrap:anywhere] ${ink.failure}`}>
          Not changed: {change.error instanceof Error ? change.error.message : String(change.error)}
        </Body>
      )}
    </section>
  );
}
