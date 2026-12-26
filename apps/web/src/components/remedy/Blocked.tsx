/**
 * What a thing that blocks says and what gets it out, whatever it is (`Blocker`, objects): its message, then its fixes in the api's order,
 * the first recommended, each with what it needs, its commands and one press that runs them in order. It knows no run, step or check: who
 * draws it gives where it is pressed (`press`), and none for a record. Laid out by the room it has.
 */
import { useId, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { ACT_WORDS, actAsked, type Blocker } from 'objects';
import { CopyId, CutFrame, CutPress, CutSelect, CutTextField, Moving, MovingGroup } from '@/components/look';
import { Body, Button, ModalDialog, Tag, Title } from '@/components/ui/ds';
import { mayKey, mayQuery, type CallMay } from '@/lib/api/roles';
import { CUT_MODAL } from '@/lib/classes';
import { fixStandOf } from '@/lib/fixStand';
import { pressFrom } from '@/lib/pressFrom';
import { FIXES } from '@/lib/words';
import { askOf, filledOf, givenAt, givenKey, runPress, type Commands, type Filled, type Given } from './fix';

/** A fix of what blocks. */
type Fix = Blocker['remedies'][number];

/** Where a blocker is pressed: what the page that draws it knows, and the part does not. */
export type BlockedPress = {
  /** The namespace of what is blocked, which its commands act in. */
  readonly namespace: string;
  /** Whether its first press is the page's one filled action. */
  readonly lead: boolean;
  /** Whether `fix` is still offered, by a read made now: a press of one that is not sends nothing. */
  readonly stands: (fix: Fix) => Promise<boolean>;
  /** Reads again what a press moved. */
  readonly moved: () => Promise<unknown>;
  /** Called once every command of a press went. */
  readonly done: () => void;
};

/** Narrow, everything of a fix takes its whole width; from 28rem its fields and its press stand beside one another. */
const FIX = 'flex min-w-0 flex-col items-stretch gap-3 @md:items-start';

/** An argument's key as its field's label says it: `runId` as `Run id`. */
const labelOf = (key: string) => {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** What the caller may do of each command, before and after the roles are read, and the roles that would let them do what they may not. */
function maySaid(acts: Commands['acts'], press: BlockedPress, read: { data?: Readonly<Record<string, CallMay>> | undefined; isError: boolean }) {
  const each = acts.map((act) => {
    const asked = actAsked(ACT_WORDS, act, press.namespace);
    if (asked === null || read.isError) return { may: 'unread', roles: [] } satisfies CallMay as CallMay;
    if (read.data === undefined) return { may: 'reading', roles: [] } satisfies CallMay as CallMay;
    return read.data[mayKey(asked)] ?? ({ may: 'unread', roles: [] } satisfies CallMay as CallMay);
  });
  const roles = [...new Set(each.flatMap((one) => (one.may === 'no' ? one.roles : [])))];
  return { may: each.map((one) => one.may), needs: roles.length > 0 ? FIXES.needs(roles) : FIXES.noRole };
}

/** What each command of a fix still needs, a choice to make or a field to fill, side by side where there is room. */
function Blanks({ filled, given, onGiven }: { filled: readonly Filled[]; given: Given; onGiven: (next: Given) => void }) {
  const each = filled.flatMap(({ blanks }, at) => blanks.map((blank) => ({ blank, at: givenKey(at, blank.key) })));
  if (each.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 self-stretch @md:flex-row @md:flex-wrap">
      {each.map(({ blank, at }) => {
        const set = (value: string) => onGiven({ ...given, [at]: value });
        return 'choice' in blank ? (
          <CutSelect
            key={at}
            label={labelOf(blank.key)}
            choices={blank.choice.map((one) => ({ id: String(one), label: String(one) }))}
            value={given[at] ?? ''}
            onChange={set}
            placeholder={FIXES.choose}
            className="min-w-0 @md:w-64"
          />
        ) : (
          <CutTextField
            key={at}
            label={labelOf(blank.open)}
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
function Lines({ lines, sent = 0, refused = null }: { lines: readonly string[]; sent?: number; refused?: { at: number; words: string } | null }) {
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

/** A fix with no press: a hint with its link, or commands that are a record or are typed. */
function Said({ fix, note }: { fix: Fix; note?: string }) {
  return (
    <div className={FIX}>
      <Title size="small" component="h4" className="m-0 break-words">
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
        <Lines lines={fix.acts.map((act) => act.line)} />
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
function Confirm({ name, lines, isOpen, onNo, onYes }: { name: string; lines: readonly string[]; isOpen: boolean; onNo: () => void; onYes: () => void }) {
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

/** What a fix's press is given besides the blocker's own: whether it is the filled one, what the roles say, and whether a press is out. */
type PressedProps = {
  fix: Commands;
  press: BlockedPress;
  filledPress: boolean;
  roles: Parameters<typeof maySaid>[2];
  out: boolean;
  onOut: (out: boolean) => void;
};

/** A fix that is commands to run, pressed here: what it needs, its commands, and the press. */
function Runs({ fix, press, filledPress, roles, out, onOut }: PressedProps) {
  const why = useId();
  const [given, setGiven] = useState<Given>(() => givenAt(fix.acts));
  const [taken, setTaken] = useState<readonly string[]>([]);
  const [asking, setAsking] = useState(false);
  const commands = filledOf(fix.acts, given, press.namespace);
  const run = useMutation({
    onMutate: () => onOut(true),
    mutationFn: async () => {
      const pressed = await runPress(commands, taken, () => press.stands(fix), setTaken);
      if (pressed.end === 'refused') void press.moved();
      if (pressed.end !== 'done') return pressed;
      await press.moved();
      setTaken([]);
      press.done();
      return pressed;
    },
    onSettled: () => onOut(false),
  });
  const { may, needs } = maySaid(fix.acts, press, roles);
  const stand = fixStandOf({
    hint: false,
    pressable: true,
    typed: fix.acts.some((act) => act.call === null),
    may,
    out: out || run.isPending,
    filled: commands.every((one) => one.request !== null),
  });
  if (stand === 'typed') return <Said fix={fix} note={FIXES.terminal} />;
  const asks = commands.map(askOf);
  const sent = pressFrom(asks, taken);
  const refusal = run.data?.end === 'refused' && asks[sent] === run.data.ask ? { at: sent, words: run.data.error.message } : null;
  const send = () => {
    setAsking(false);
    run.mutate();
  };
  return (
    <form
      aria-label={fix.name}
      className={FIX}
      onSubmit={(event) => {
        event.preventDefault();
        if (stand !== 'ready') return;
        if (commands.slice(sent).some((one) => one.confirmed)) setAsking(true);
        else send();
      }}
    >
      {stand !== 'greyed' && <Blanks filled={commands} given={given} onGiven={setGiven} />}
      <Lines lines={commands.map((one) => one.line)} sent={sent} refused={refusal} />
      <CutPress
        type="submit"
        data-fix-press
        wraps
        quiet={!filledPress}
        beside
        pending={run.isPending}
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
      {run.isError && (
        <Body size="small" role="alert" className="break-words text-failure">
          {run.error.message}
        </Body>
      )}
      <Confirm name={fix.name} lines={commands.slice(sent).map((one) => one.line)} isOpen={asking} onNo={() => setAsking(false)} onYes={send} />
    </form>
  );
}

/** Whether the board can send every command of `fix`: a hint is no command, and one with no call is typed. */
const sends = (fix: Fix): fix is Commands => 'acts' in fix && fix.acts.every((act) => act.call !== null);

/**
 * What blocks, and what gets out of it: its message, then its fixes in order, the first tagged as recommended. A fix is filled in place
 * and pressed once: its commands, in sight before the press, are sent in order as the requests `objects` derives, with the presser's own
 * rights; the first refused stops them, its words under it, and a second press starts there. One the caller may not do is greyed, naming
 * the role that can; a hint is read. With no `press`, or once it can no longer be acted on, it is the record of what was offered.
 * @param props.blocker What blocks, as the api serves it.
 * @param props.press Where it is pressed; none for a record.
 */
export function Blocked({ blocker, press }: { blocker: Blocker; press?: BlockedPress | undefined }) {
  const [out, setOut] = useState(false);
  const pressed = blocker.pressable ? press : undefined;
  const asked = pressed
    ? blocker.remedies.flatMap((fix) => ('acts' in fix ? fix.acts.flatMap((act) => actAsked(ACT_WORDS, act, pressed.namespace) ?? []) : []))
    : [];
  const roles = useQuery(mayQuery(asked));
  const lead = pressed?.lead ? blocker.remedies.findIndex(sends) : -1;
  return (
    <section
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
              {at === 0 && pressed && (
                <Tag variant="tonal" color="neutral">
                  {FIXES.recommended}
                </Tag>
              )}
              {pressed && 'acts' in fix ? (
                <Runs fix={fix} press={pressed} filledPress={at === lead} roles={roles} out={out} onOut={setOut} />
              ) : (
                <Said fix={fix} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
