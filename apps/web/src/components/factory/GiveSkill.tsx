/**
 * The Give sheet of a factory's skill: the factory's agents, then the steps of each of its workflows, each with one press — Give, or Take
 * back where its own file names the skill already. One of your library is changed on its own page, which it links, since it reaches every
 * factory that uses it; a repository's and Nemia's own have no press (`skillGiveOf`). A press writes that one file alone, so a refusal
 * stays on its own row; where a proposal still to come makes the change (the caller's save is
 * another's to approve), the row says Proposed and links it, whoever filed it, until it is applied or declined.
 *
 * `GiveSkillList` is the list alone, drawn from its props, for its stories; `GiveSkill` reads the agents and the steps and writes, in the
 * kit's modal side sheet. A narrow row puts its press under its name.
 */
import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Reading, ReadingLines, TextLink, PendingButton } from '@/components/look';
import { Body, SideSheet, Tag, Title } from '@/components/ui/ds';
import { invalidateSkills } from '@/lib/agentWrites';
import { proposalsKey } from '@/lib/api/proposals';
import { definitionLink, workflowLink } from '@/lib/factoryAddress';
import { ink } from '@/lib/meaning';
import { giveSkill, holderKeyOf, proposalFor, skillHoldersQuery, type SkillGiven, type SkillHolderRow } from '@/lib/skillGives';
import { namesSkill, PLACE_LABELS, skillGiveOf } from '@/lib/skills';

/** The sheet stands at the window's right, as the frame's: the kit's 360 pixel floor is lifted so a phone's width holds it. */
const AT_THE_RIGHT = 'ml-auto min-w-0';

/** One press: gives the agent or step the skill, or takes it back. */
type Give = (holder: SkillHolderRow, given: boolean) => Promise<SkillGiven>;

/** The page of a library's agent, or of the workflow of a library's step. */
const pageOf = (holder: SkillHolderRow) =>
  holder.workflow === null
    ? definitionLink('agent', holder.origin, holder.name, {})
    : workflowLink({}, holder.origin, holder.workflow, holder.name);

/** The link to the proposal that waits for this change; where a press here filed it, it takes the focus of that press. */
function Proposed({ factory, proposal, pressed }: { factory: string; proposal: string; pressed: boolean }) {
  const at = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (pressed) at.current?.querySelector('a')?.focus();
  }, [pressed]);
  return (
    <span ref={at} data-give-proposed={proposal}>
      <TextLink to="/factories/$factory/proposals/$name" params={{ factory, name: proposal }}>
        Proposed
      </TextLink>
    </span>
  );
}

/** What can be done of the skill for one agent or step: its press, the link to its page or to the proposal filed, or nothing. */
function HolderOffer({
  holder,
  skill,
  factory,
  press,
}: {
  holder: SkillHolderRow;
  skill: string;
  factory: string;
  press: { data: SkillGiven | undefined; isPending: boolean; mutate: (given: boolean) => void };
}) {
  const named = namesSkill(holder.skills, skill);
  const offer = skillGiveOf({ origin: holder.origin, named });
  const proposal = proposalFor(holder, skill);
  if (proposal !== null) return <Proposed factory={factory} proposal={proposal} pressed={press.data?.kind === 'proposed'} />;
  if (offer === 'none') return null;
  if (offer === 'page')
    return (
      <TextLink {...pageOf(holder)} aria-label={`Open ${holder.name}`}>
        Open
      </TextLink>
    );
  return (
    <PendingButton
      pending={press.isPending}
      variant={named ? 'outlined' : 'tonal'}
      size="xsmall"
      aria-label={named ? `Take back ${skill} from ${holderKeyOf(holder)}` : `Give ${skill} to ${holderKeyOf(holder)}`}
      onPress={() => press.mutate(!named)}
    >
      {named ? 'Take back' : 'Give'}
    </PendingButton>
  );
}

/** One agent or step: its name, where it is from unless it is the factory's, whether it has the skill, and its press. */
function HolderRow({ holder, skill, factory, give }: { holder: SkillHolderRow; skill: string; factory: string; give: Give }) {
  const queryClient = useQueryClient();
  const named = namesSkill(holder.skills, skill);
  const press = useMutation({
    scope: { id: `give-${factory}` },
    mutationFn: (given: boolean) => give(holder, given),
    onSuccess: async (done) => {
      await (done.kind === 'proposed'
        ? Promise.all(
            [proposalsKey(factory), skillHoldersQuery(factory).queryKey].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
          )
        : invalidateSkills(queryClient));
    },
  });
  return (
    <li
      data-give-holder={holderKeyOf(holder)}
      data-given={named}
      className="flex min-w-0 flex-col gap-1 border-t border-outline-variant py-2 first:border-t-0"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <Body size="medium" component="span" className="min-w-0 font-mono [overflow-wrap:anywhere]">
            {holder.name}
          </Body>
          {holder.origin !== 'factory' && (
            <Body size="small" component="span" colorRole="on-surface-variant">
              {PLACE_LABELS[holder.origin]}
            </Body>
          )}
          {named && (
            <Tag variant="tonal" color="neutral">
              Given
            </Tag>
          )}
        </div>
        <HolderOffer holder={holder} skill={skill} factory={factory} press={press} />
      </div>
      {press.error !== null && (
        <Body size="small" component="p" role="alert" data-give-refused className={`m-0 [overflow-wrap:anywhere] ${ink.failure}`}>
          Not changed: {press.error.message}
        </Body>
      )}
    </li>
  );
}

/** The factory's own first, then the rest, each by name as it was read. */
const ownFirst = (a: SkillHolderRow, b: SkillHolderRow) => Number(b.origin === 'factory') - Number(a.origin === 'factory');

/** The rows in their groups: the agents, then each workflow's steps, the factory's own first in each. */
const groupsOf = (holders: readonly SkillHolderRow[]) => {
  const sorted = [...holders].sort(ownFirst);
  const heads = [...new Set(sorted.map((holder) => holder.workflow))].sort((a, b) => Number(a !== null) - Number(b !== null));
  return heads.map((workflow) => ({ workflow, rows: sorted.filter((holder) => holder.workflow === workflow) }));
};

/**
 * The agents and the steps of the factory, in groups, each with its press; a line saying so where there are none.
 * @param props.skill The skill's name.
 * @param props.factory The factory's name.
 * @param props.holders The factory's agents and steps.
 * @param props.give What a press does.
 */
export function GiveSkillList({
  skill,
  factory,
  holders,
  give,
}: {
  skill: string;
  factory: string;
  holders: readonly SkillHolderRow[];
  give: Give;
}) {
  if (holders.length === 0)
    return (
      <Body size="medium" component="p" colorRole="on-surface-variant" data-give-none className="m-0">
        No agents or steps
      </Body>
    );
  return (
    <div data-give-skill={skill} className="flex min-w-0 flex-col gap-5">
      <Body size="small" component="p" colorRole="on-surface-variant" className="m-0">
        Changes reach runs started from now on.
      </Body>
      {groupsOf(holders).map(({ workflow, rows }) => (
        <section key={workflow ?? ''} aria-label={workflow ?? 'Agents'} className="flex min-w-0 flex-col gap-1">
          <Title size="small" component="h3" className="m-0 [overflow-wrap:anywhere]">
            {workflow ?? 'Agents'}
          </Title>
          <ul className="m-0 flex min-w-0 list-none flex-col p-0">
            {rows.map((holder) => (
              <HolderRow key={holder.name} holder={holder} skill={skill} factory={factory} give={give} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * The Give sheet of the skill `skill`: reads the factory's agents and steps, and writes each press.
 * @param props.factory The factory's name.
 * @param props.skill The skill's name, as a `skills:` line is to spell it; null while the sheet is shut.
 * @param props.onClose Called to close it.
 */
export function GiveSkill({ factory, skill, onClose }: { factory: string; skill: string | null; onClose: () => void }) {
  const holders = useQuery({ ...skillHoldersQuery(factory), enabled: skill !== null });
  return (
    <SideSheet
      variant="modal"
      title={skill === null ? 'Give a skill' : `Give ${skill}`}
      isOpen={skill !== null}
      onClose={onClose}
      className={AT_THE_RIGHT}
    >
      {skill !== null &&
        (holders.data !== undefined ? (
          <GiveSkillList
            skill={skill}
            factory={factory}
            holders={holders.data}
            give={(holder, given) => giveSkill(factory, skill, holder, given)}
          />
        ) : holders.error instanceof Error ? (
          <ReadTrouble what="the agents and steps" error={holders.error} className="text-on-surface-variant" />
        ) : (
          <Reading label="Reading…">
            <ReadingLines widths={['w-40', 'w-2/3', 'w-48']} className="gap-2" />
          </Reading>
        ))}
    </SideSheet>
  );
}
