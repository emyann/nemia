import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, SideSheet, TextField } from '@/components/ui/ds';
import { copySkill, skillsQuery, type SkillPlace, type SkillRow } from '../../lib/api/skills.ts';
import { type GivenSkill } from '../../lib/api/library.ts';
import { invalidateSkills } from '../../lib/agentWrites';
import { skillList, withoutSkill, withSkill } from '../../lib/agents';
import { costWords, givenRows, lineOf, offerOf, oneLineOf, PLACE_LABELS, withLine } from '../../lib/skills';
import { GivenSkills, SkillSourceBadge } from './AgentParts';
import { Pending, Reading, ReadingLines } from '@/components/look';
import { Skeleton } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * The skills an agent of yours gives, composed from a list: each given one with where it is found and what it costs a turn, and Remove; and
 * Add a skill, a sheet of every skill an agent of yours can be given — your library, then this repository's, in the order a start finds a
 * name — and Nemia's builtin skills, which an agent of yours finds by name, last. Beside a builtin skill Copy writes it into your
 * library, for a person who wants to change it.
 *
 * Adding and removing edit the form's `skills:` line, saved with the layer: the agent, or the step (`layer`). A copy does not wait for
 * Save: it writes your library at once, and the sheet says so.
 *
 * Under a skill added while the sheet is open, it offers one line that names it, "Load the `skill` skill when …", prefilled from the
 * skill's description and editable; Write the line puts it at the end of the layer's instructions (`body`, handed back by `onBody`).
 * Never written unasked: a skill listed is offered to a session by its description. Where the instructions name the skill already, it
 * says so.
 */
export function SkillPicker({
  skills,
  given,
  onSkills,
  onCopied,
  layer,
  body,
  onBody,
}: {
  /** The form's `skills:` line. */
  skills: string;
  /** The skills as the agent was read, each where a start found it: what a row shows until the list is read. */
  given: readonly GivenSkill[];
  onSkills: (line: string) => void;
  /** Called once a copy is written, before anything is read again. */
  onCopied?: () => Promise<void>;
  /** The layer the skills are given in: an agent's, or one step's. It sets the words the picker says. */
  layer: 'agent' | 'step';
  /** The instructions of that layer: the agent's, or the step's own words. */
  body: string;
  /** Called with the instructions once the line is written at their end. */
  onBody: (body: string) => void;
}) {
  const { data: places, error } = useQuery(skillsQuery);
  const [added, setAdded] = useState<readonly string[]>([]);
  const names = skillList(skills);
  const rows = givenRows(names, given, places);
  const [open, setOpen] = useState(false);

  return (
    <div data-skill-picker className="space-y-2">
      <p className="text-body-small font-medium">Skills</p>
      <GivenSkills
        rows={rows}
        none={layer === 'agent' ? 'It gives no skills: its sessions are told its instructions alone.' : 'It adds no skills.'}
        action={(row) => (
          <Button
            variant="outlined"
            size="xsmall"
            aria-label={`Remove ${row.name}`}
            onPress={() => onSkills(withoutSkill(skills, row.name))}
          >
            Remove
          </Button>
        )}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outlined" size="xsmall" onPress={() => setOpen(true)}>
          Add a skill
        </Button>
        <SideSheet
          variant="modal"
          title="Add a skill"
          isOpen={open}
          onClose={() => {
            setOpen(false);
            setAdded([]);
          }}
        >
          {open && (
            <Sheet
              places={places}
              error={error}
              given={names}
              onAdd={(name) => {
                onSkills(withSkill(skills, name));
                setAdded((was) => (was.includes(name) ? was : [...was, name]));
              }}
              onCopied={onCopied}
              added={added}
              layer={layer}
              body={body}
              onBody={onBody}
            />
          )}
        </SideSheet>
        <p className="text-body-small text-on-surface-variant">
          <code className="font-mono">skills:</code> — Claude Code skills, found in your library, then the repository's{' '}
          <code className="font-mono">.claude/skills/</code>, then Nemia's own.{' '}
          {layer === 'agent' ? 'Saved with the agent.' : 'Saved with the workflow.'}
        </p>
      </div>
    </div>
  );
}

/** The open sheet: what a skill is, then each place of skills, or the trouble reading them. */
function Sheet({
  places,
  error,
  given,
  onAdd,
  onCopied,
  added,
  layer,
  body,
  onBody,
}: {
  places: readonly SkillPlace[] | undefined;
  error: Error | null;
  given: readonly string[];
  onAdd: (name: string) => void;
  onCopied?: () => Promise<void>;
  added: readonly string[];
  layer: 'agent' | 'step';
  body: string;
  onBody: (body: string) => void;
}) {
  return (
    <div className="space-y-5">
      <p className="text-body-small text-on-surface-variant">
        A skill is a folder with a SKILL.md. Named, a session reads its name and description every turn and loads the rest when the work
        calls for it; one whose SKILL.md says <code className="font-mono text-body-small">preload: true</code> is loaded whole every turn.
      </p>
      {error && <ReadTrouble what="the skills" error={error} className="text-body-small" />}
      {!places && !error && (
        <Reading label="Reading the skills…" className="flex flex-col gap-3">
          <Skeleton className="w-32 text-title-small" />
          {[0, 1, 2].map((at) => (
            <ReadingLines key={at} widths={['w-40', 'w-5/6']} className="text-body-small" />
          ))}
        </Reading>
      )}
      {places?.map((place) => (
        <Place
          key={place.from}
          place={place}
          given={given}
          onAdd={onAdd}
          onCopied={onCopied}
          added={added}
          layer={layer}
          body={body}
          onBody={onBody}
        />
      ))}
    </div>
  );
}

/** One place of skills in the sheet: its name, its folder, and each skill in it with what it offers. */
function Place({
  place,
  given,
  onAdd,
  onCopied,
  added,
  layer,
  body,
  onBody,
}: {
  place: SkillPlace;
  given: readonly string[];
  onAdd: (name: string) => void;
  onCopied?: () => Promise<void>;
  added: readonly string[];
  layer: 'agent' | 'step';
  body: string;
  onBody: (body: string) => void;
}) {
  const queryClient = useQueryClient();
  const copy = useMutation({
    mutationFn: (name: string) => copySkill(name),
    onSuccess: async (added) => {
      await onCopied?.();
      await invalidateSkills(queryClient);
      onAdd(added.skill.name);
    },
  });
  return (
    <section aria-label={PLACE_LABELS[place.from]} data-skill-place={place.from} className="space-y-2 pt-4">
      <header className="space-y-0.5">
        <h3 className="text-label-medium text-on-surface-variant uppercase">{PLACE_LABELS[place.from]}</h3>
        {place.dir !== null && <p className="font-mono text-body-small break-all text-on-surface-variant">{place.dir}</p>}
        {place.from === 'builtin' && (
          <p data-copy-note className="text-body-small text-on-surface-variant">
            An agent of yours finds these by name, last, after your library and this repository. Add gives one by name. Copy writes its
            folder into your library at once — a write of its own, kept there whether or not this agent is saved — so you can change it.
          </p>
        )}
      </header>
      {copy.error && (
        <p
          role="alert"
          data-copy-refused
          className="border border-failure bg-failure-container px-2 py-1 font-mono text-body-small whitespace-pre-wrap break-words text-on-failure-container"
        >
          {copy.error.message}
        </p>
      )}
      {place.skills.length === 0 ? (
        <p className="text-body-small text-on-surface-variant">None here.</p>
      ) : (
        <ul className="divide-y divide-outline-variant border border-outline-variant">
          {place.skills.map((row) => (
            <Offered
              key={row.name}
              row={row}
              given={given}
              copying={copy.isPending && copy.variables === row.name}
              busy={copy.isPending}
              added={added.includes(row.name)}
              layer={layer}
              body={body}
              onBody={onBody}
              onAdd={() => onAdd(row.name)}
              onCopy={() => copy.mutate(row.name)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** A skill in the sheet: what it is, what it costs a turn, and what can be done with it — or why nothing can. */
function Offered({
  row,
  given,
  copying,
  busy,
  added,
  layer,
  body,
  onBody,
  onAdd,
  onCopy,
}: {
  row: SkillRow;
  given: readonly string[];
  copying: boolean;
  busy: boolean;
  added: boolean;
  layer: 'agent' | 'step';
  body: string;
  onBody: (body: string) => void;
  onAdd: () => void;
  onCopy: () => void;
}) {
  const offer = offerOf(row, given);
  return (
    <li data-offered-skill={row.name} className="space-y-2 px-3 py-2">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-body-small font-medium">{row.name}</span>
            {row.entry && row.entry.name !== row.name && <span className="text-body-small text-on-surface-variant">{row.entry.name}</span>}
            {row.usedBy.length > 0 && <span className="text-body-small text-on-surface-variant">given by {row.usedBy.join(', ')}</span>}
          </p>
          {row.entry && <p className="text-body-small text-on-surface-variant">{row.entry.description}</p>}
          {offer.kind === 'refused' && (
            <p data-offer-refused className="font-mono text-body-small whitespace-pre-wrap break-words text-failure">
              {offer.why}
            </p>
          )}
          {row.cost && offer.kind !== 'refused' && <p className="text-body-small text-on-surface-variant">{costWords(row.cost)}</p>}
        </div>
        <div className="shrink-0">
          <div className="flex items-center gap-2">
            {offer.kind === 'add' && (
              <Button variant="outlined" size="xsmall" aria-label={`Add ${row.name}`} onPress={onAdd}>
                Add
              </Button>
            )}
            {offer.kind === 'given' && <span className="text-body-small text-on-surface-variant">given</span>}
            {(offer.kind === 'add' || offer.kind === 'given') && offer.copy && (
              <Button
                icon={copying ? Pending : undefined}
                variant="outlined"
                size="xsmall"
                aria-label={`Copy ${row.name}`}
                onPress={onCopy}
                isDisabled={busy}
              >
                {copying ? 'Copying…' : 'Copy'}
              </Button>
            )}
          </div>
          {offer.kind === 'found' && (
            <span className="flex items-center gap-1.5 text-body-small text-on-surface-variant">
              {offer.where === 'user' ? 'in' : 'given from'} <SkillSourceBadge from={offer.where} />
            </span>
          )}
        </div>
      </div>
      {lineShown(added, offer.kind) && (
        <LineOffer name={row.name} description={row.entry?.description ?? null} layer={layer} body={body} onBody={onBody} />
      )}
    </li>
  );
}

/** Whether the line is offered under a skill: it was added in this sheet, and this form gives it or can. */
const lineShown = (added: boolean, kind: 'add' | 'given' | 'found' | 'refused') => added && (kind === 'add' || kind === 'given');

/**
 * The line that names a skill just added, offered for the layer's instructions: nothing but a note where they name it already; else the
 * line, prefilled and editable, and Write the line, which puts it at their end. Blank, it is not written.
 */
function LineOffer({
  name,
  description,
  layer,
  body,
  onBody,
}: {
  name: string;
  description: string | null;
  layer: 'agent' | 'step';
  body: string;
  onBody: (body: string) => void;
}) {
  const offer = lineOf({ name, description: oneLineOf(description) }, body);
  const [typed, setTyped] = useState<string | null>(null);
  if (offer.kind === 'named') {
    return (
      <p data-line-named className="text-body-small text-on-surface-variant">
        {layer === 'agent' ? 'Its instructions' : "The step's words"} name this skill already.
      </p>
    );
  }
  const line = (typed ?? offer.line).trim();
  return (
    <div data-line-offer className="space-y-2">
      <TextField
        label={layer === 'agent' ? 'Line for its instructions' : "Line for the step's words"}
        value={typed ?? offer.line}
        onChange={setTyped}
        supportingText="Optional: a session is offered the skill by its description, and this line says when to load it."
      />
      <Button
        variant="outlined"
        size="xsmall"
        isDisabled={line.length === 0 || /[\r\n]/.test(line)}
        onPress={() => onBody(withLine(body.trimEnd(), line))}
      >
        Write the line
      </Button>
    </div>
  );
}
