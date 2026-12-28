/**
 * What a thing that blocks says and what gets it out, whatever it is (`Blocker`, objects): its message, then its fixes in the api's order,
 * the first recommended, each with what it needs, its commands and one press that runs them in order. It knows no run, step or check: who
 * draws it gives where it is pressed (`press`), and none for a record. Laid out by the room it has.
 */
import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { ACT_WORDS, actAsked, type Blocker, type RefusalRemedy } from 'objects';
import { CopyId, Moving, MovingGroup } from 'ui/parts';
import { CutFrame, CutPress, CutSelect, CutTextField } from '@/components/look';
import { Body, Button, ModalDialog, Tag, Title } from 'ui/ds';
import { mayKey, mayQuery, type CallMay } from '@/lib/api/roles';
import { CUT_MODAL } from '@/lib/classes';
import { fixStandOf } from '@/lib/fixStand';
import { remakes } from '@/lib/refusal';
import { FIXES } from '@/lib/words';
import { givenKey, type Commands, type Filled, type Given } from './fix';
import { usePress, type BlockedPress } from './usePress';

/** What blocks as this part draws it: a step's `Blocker`, or a refusal, whose fixes may end with the refused call made again. */
export type Blocking = Pick<Blocker, 'message' | 'pressable'> & { readonly remedies: readonly RefusalRemedy[] };

/** A fix of what blocks. */
type Fix = RefusalRemedy;

/** Narrow, everything of a fix takes its whole width; from 28rem its fields and its press stand beside one another. */
const FIX = 'flex min-w-0 flex-col items-stretch gap-3 @md:items-start';

/** An argument's key as its field's label says it: `runId` as `Run id`. */
const labelOf = (key: string) => {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The label of a blank: the key its text ahead names (`region=` as `region`), or else its own key in words. */
const blankLabel = (before: string | undefined, key: string) => before?.replace(/[\s=:]+$/, '') ?? labelOf(key);

/** What the caller may do of each command, before and after the roles are read, and the roles that would let them do what they may not. */
function maySaid(
  acts: Commands['acts'],
  press: BlockedPress,
  read: { data?: Readonly<Record<string, CallMay>> | undefined; isError: boolean },
) {
  const each = acts.map((act) => {
    const asked = actAsked(ACT_WORDS, act, press.namespace);
    if (asked === null || read.isError) return { may: 'unread', roles: [] } satisfies CallMay;
    if (read.data === undefined) return { may: 'reading', roles: [] } satisfies CallMay;
    return read.data[mayKey(asked)] ?? ({ may: 'unread', roles: [] } satisfies CallMay);
  });
  const roles = [...new Set(each.flatMap((one) => (one.may === 'no' ? one.roles : [])))];
  return { may: each.map((one) => one.may), needs: roles.length > 0 ? FIXES.needs(roles) : FIXES.noRole };
}

/** What each command of a fix still needs, a choice to make or a field to fill, side by side where there is room. */
function Blanks({ filled, given, onGiven }: { filled: readonly Pick<Filled, 'blanks'>[]; given: Given; onGiven: (next: Given) => void }) {
  const each = filled.flatMap(({ blanks }, at) => blanks.map((blank) => ({ blank, at: givenKey(at, blank.key) })));
  if (each.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 self-stretch @md:flex-row @md:flex-wrap">
      {each.map(({ blank, at }) => {
        const set = (value: string) => onGiven({ ...given, [at]: value });
        return 'choice' in blank ? (
          <CutSelect
            key={at}
            label={blankLabel(blank.before, blank.key)}
            choices={blank.choice.map((one) => ({ id: String(one), label: String(one) }))}
            value={given[at] ?? ''}
            onChange={set}
            placeholder={FIXES.choose}
            className="min-w-0 @md:w-64"
          />
        ) : (
          <CutTextField
            key={at}
            label={blankLabel(blank.before, blank.open)}
            lead={blank.before}
            value={given[at] ?? ''}
            onChange={set}
            className="min-w-0 @md:w-64"
            {...(blank.amount ? { description: FIXES.dollars, inputMode: 'decimal' } : {})}
          />
        );
      })}
    </div>
  );
}

/** The commands of a fix, whole, each to copy: those an earlier press sent ticked, and the one refused with the api's words under it. */
function Lines({
  lines,
  sent = 0,
  refused = null,
}: {
  lines: readonly string[];
  sent?: number;
  refused?: { at: number; words: string } | null;
}) {
  return (
    <ol data-fix-commands className="flex min-w-0 flex-col gap-1.5 self-stretch">
      {lines.map((line, at) => (
        // oxlint-disable-next-line react/no-array-index-key -- a command is its place: its line changes as it is filled
        <li key={at} data-sent={at < sent || undefined} className="min-w-0">
          <div className="flex min-w-0 items-start gap-2">
            {at < sent && <Check role="img" aria-label={FIXES.sent} size={16} className="mt-0.5 shrink-0" />}
            {refused?.at === at && <X aria-hidden size={16} className="mt-0.5 shrink-0 text-failure" />}
            <CopyId id={line} of="command" wrap />
          </div>
          <MovingGroup>
            {refused?.at === at && (
              <Moving key="refused" moved="row" role="alert" data-fix-refused>
                <Body size="small" className="pt-1 break-words whitespace-pre-wrap text-failure">
                  {FIXES.refused}: {refused.words}
                </Body>
              </Moving>
            )}
          </MovingGroup>
        </li>
      ))}
    </ol>
  );
}

/** A fix with no press: a hint with its link, or commands that are a record or are typed, its name a heading at `level`. */
function Said({ fix, note, level }: { fix: Fix; note?: string; level: 'h3' | 'h4' }) {
  return (
    <div className={FIX}>
      <Title size="small" component={level} className="m-0 break-words">
        {fix.name}
      </Title>
      {'hint' in fix ? (
        <Body size="medium" component="div" className="space-y-1">
          <p className="break-words whitespace-pre-wrap">{fix.hint}</p>
          {fix.link !== undefined && (
            <a href={fix.link} target="_blank" rel="noreferrer" className="inline-flex underline underline-offset-2">
              {FIXES.link}
            </a>
          )}
        </Body>
      ) : (
        <Lines lines={[...fix.acts, ...(fix.again === undefined ? [] : [fix.again])].map((one) => one.line)} />
      )}
      {note !== undefined && (
        <Body size="small" colorRole="on-surface-variant">
          {note}
        </Body>
      )}
    </div>
  );
}

/** Asks before a command that cannot be undone is sent: the commands left to run, and the fix's name as the yes. */
function Confirm({
  name,
  lines,
  isOpen,
  onNo,
  onYes,
}: {
  name: string;
  lines: readonly string[];
  isOpen: boolean;
  onNo: () => void;
  onYes: () => void;
}) {
  return (
    <ModalDialog role="alertdialog" isOpen={isOpen} onClose={onNo} title={name} className={CUT_MODAL}>
      {isOpen && (
        <CutFrame size={24} className="w-[480px] max-w-full">
          <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
            <Title size="medium" component="h2" className="m-0 break-words">
              {name}
            </Title>
            <Lines lines={lines} />
            <div className="flex flex-wrap items-center justify-end gap-3">
              <Button variant="text" onPress={onNo}>
                {FIXES.cancel}
              </Button>
              <CutPress wraps onPress={onYes}>
                {name}
              </CutPress>
            </div>
          </div>
        </CutFrame>
      )}
    </ModalDialog>
  );
}

/**
 * What a fix's press is given besides the blocker's own: whether it is the filled one, what the roles say, whether a press is out, and
 * whether it is the one last made.
 */
type PressedProps = {
  fix: Commands;
  press: BlockedPress;
  filledPress: boolean;
  roles: Parameters<typeof maySaid>[2];
  out: boolean;
  last: boolean;
  onOut: (out: boolean) => void;
};

/** A fix that is commands to run, pressed here: what it needs, its commands, and the press. */
function Runs({ fix, press, filledPress, roles, out, last, onOut }: PressedProps) {
  const why = useId();
  const [asking, setAsking] = useState(false);
  const { given, setGiven, commands, again, sent, refused, send, pending, failed } = usePress(fix, press, last, onOut);
  const steps = again === undefined ? commands : [...commands, again];
  const { may, needs } = maySaid(fix.acts, press, roles);
  const stand = fixStandOf({
    hint: false,
    pressable: true,
    typed: !sends(fix, press),
    may,
    out: out || pending,
    filled: commands.every((one) => one.request !== null) && again?.picked !== null,
  });
  if (stand === 'typed') return <Said fix={fix} note={FIXES.terminal} level="h3" />;
  return (
    <form
      className={FIX}
      onSubmit={(event) => {
        event.preventDefault();
        if (stand !== 'ready') return;
        if (commands.slice(sent).some((one) => one.confirmed)) setAsking(true);
        else send();
      }}
    >
      {stand !== 'greyed' && <Blanks filled={steps} given={given} onGiven={setGiven} />}
      <Lines lines={steps.map((one) => one.line)} sent={sent} refused={refused} />
      <CutPress
        type="submit"
        data-fix-press
        wraps
        quiet={!filledPress}
        beside
        pending={pending}
        isDisabled={stand !== 'ready'}
        aria-describedby={stand === 'greyed' ? why : undefined}
        className="max-w-full *:data-cut-shape:w-full *:data-cut-shape:justify-center"
      >
        {fix.name}
      </CutPress>
      {stand === 'greyed' && (
        <Body id={why} size="small" colorRole="on-surface-variant" data-fix-needs className="break-words">
          {needs}
        </Body>
      )}
      {failed && (
        <Body size="small" role="alert" className="break-words text-failure">
          {failed.message}
        </Body>
      )}
      <Confirm
        name={fix.name}
        lines={steps.slice(sent).map((one) => one.line)}
        isOpen={asking}
        onNo={() => setAsking(false)}
        onYes={() => {
          setAsking(false);
          send();
        }}
      />
    </form>
  );
}

/** Whether the board can send all of `fix`: a hint is no command, and one with no call, or that the page cannot make again, is typed. */
const sends = (fix: Fix, press: BlockedPress) =>
  'acts' in fix && fix.acts.every((act) => act.call !== null) && (fix.again === undefined || remakes(press.again, fix.again));

/**
 * What blocks, and what gets out of it: its message, then its fixes in order, the first tagged as recommended. A fix is filled in place
 * and pressed once: its commands, in sight before the press, are sent in order as the requests `objects` derives, with the presser's own
 * rights; the first refused stops them, its words under it, and a second press starts there. A refused call made again comes last, by the
 * page that made it, and is typed where the page cannot. One the caller may not do is greyed, naming
 * the role that can; a hint is read. With no `press`, or once it can no longer be acted on, it is the record of what was offered.
 * @param props.blocker What blocks, as the api serves it.
 * @param props.press Where it is pressed; none for a record.
 */
export function Blocked({ blocker, press }: { blocker: Blocking; press?: BlockedPress | undefined }) {
  const [out, setOut] = useState(false);
  const [last, setLast] = useState<number | null>(null);
  const pressed = blocker.pressable ? press : undefined;
  const waits = out || pressed?.again?.out === true;
  const onOut = (at: number, isOut: boolean) => {
    setOut(isOut);
    if (isOut) setLast(at);
  };
  const asked = pressed
    ? blocker.remedies.flatMap((fix) => ('acts' in fix ? fix.acts.flatMap((act) => actAsked(ACT_WORDS, act, pressed.namespace) ?? []) : []))
    : [];
  const roles = useQuery(mayQuery(asked));
  const lead = pressed?.lead ? blocker.remedies.findIndex((fix) => sends(fix, pressed)) : -1;
  return (
    <div
      role="group"
      data-blocked={pressed ? 'pressed' : 'record'}
      aria-label={pressed ? blocker.message : FIXES.offered}
      className="@container min-w-0 space-y-3"
    >
      {!pressed && (
        <Title size="small" component="h3" className="m-0">
          {FIXES.offered}
        </Title>
      )}
      <Body size="medium" data-blocked-message className="break-words whitespace-pre-wrap">
        {blocker.message}
      </Body>
      {blocker.remedies.length > 0 && (
        <ul className="divide-y divide-outline-variant">
          {blocker.remedies.map((fix, at) => (
            // oxlint-disable-next-line react/no-array-index-key -- a fix is kept by its place, never by its name
            <li key={at} data-fix-of={fix.name} className="min-w-0 space-y-3 py-4 first:pt-0 last:pb-0">
              {at === 0 && pressed?.lead && (
                <Tag variant="tonal" color="neutral">
                  {FIXES.recommended}
                </Tag>
              )}
              {pressed && 'acts' in fix ? (
                <Runs
                  fix={fix}
                  press={pressed}
                  filledPress={at === lead}
                  roles={roles}
                  out={waits}
                  last={at === last}
                  onOut={(isOut) => onOut(at, isOut)}
                />
              ) : (
                <Said fix={fix} level={pressed ? 'h3' : 'h4'} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
